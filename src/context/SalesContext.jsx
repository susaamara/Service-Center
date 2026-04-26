import React, { createContext, useContext, useReducer } from 'react';

// Initial state
const initialState = {
  cart: [],
  currentUserId: null,
};

// Action types
const actionTypes = {
  ADD_ITEM: 'ADD_ITEM',
  REMOVE_ITEM: 'REMOVE_ITEM',
  UPDATE_QUANTITY: 'UPDATE_QUANTITY',
  UPDATE_PRICE: 'UPDATE_PRICE',
  UPDATE_DISCOUNT: 'UPDATE_DISCOUNT',
  CLEAR_CART: 'CLEAR_CART',
  SET_CURRENT_USER: 'SET_CURRENT_USER',
  COMPLETE_SALE: 'COMPLETE_SALE',
};

// Reducer function
const salesReducer = (state, action) => {
  console.log('Reducer called with action:', action.type, 'payload:', action.payload);
  
  switch (action.type) {
    case actionTypes.ADD_ITEM:
      console.log('Processing ADD_ITEM action with payload:', action.payload);
      // Check if item already exists in cart
      const existingItemIndex = state.cart.findIndex(item => item.id === action.payload.id);
      
      if (existingItemIndex >= 0) {
        const updatedCart = [...state.cart];
        updatedCart[existingItemIndex] = {
          ...updatedCart[existingItemIndex],
          quantity: updatedCart[existingItemIndex].quantity + 1
        };
        console.log('Updated existing item, new cart:', updatedCart);
        return { ...state, cart: updatedCart };
      } else {
        const newItem = {
          ...action.payload,
          quantity: 1,
          discount: 0
        };
        const newCart = [
          ...state.cart,
          newItem
        ];
        console.log('Added new item to cart, new cart:', newCart);
        return {
          ...state,
          cart: newCart
        };
      }

    case actionTypes.REMOVE_ITEM:
      console.log('Processing REMOVE_ITEM action with payload:', action.payload);
      const filteredCart = state.cart.filter(item => item.id !== action.payload.id);
      console.log('Removed item, new cart:', filteredCart);
      return {
        ...state,
        cart: filteredCart
      };

    case actionTypes.UPDATE_QUANTITY:
      console.log('Processing UPDATE_QUANTITY action with payload:', action.payload);
      const updatedCartQty = state.cart.map(item =>
        item.id === action.payload.id
          ? { ...item, quantity: action.payload.quantity }
          : item
      );
      console.log('Updated quantity, new cart:', updatedCartQty);
      return {
        ...state,
        cart: updatedCartQty
      };

    case actionTypes.UPDATE_PRICE:
      console.log('Processing UPDATE_PRICE action with payload:', action.payload);
      const updatedCartPrice = state.cart.map(item =>
        item.id === action.payload.id
          ? { ...item, price: action.payload.price }
          : item
      );
      console.log('Updated price, new cart:', updatedCartPrice);
      return {
        ...state,
        cart: updatedCartPrice
      };

    case actionTypes.UPDATE_DISCOUNT:
      console.log('Processing UPDATE_DISCOUNT action with payload:', action.payload);
      const updatedCartDiscount = state.cart.map(item =>
        item.id === action.payload.id
          ? { ...item, discount: action.payload.discount }
          : item
      );
      console.log('Updated discount, new cart:', updatedCartDiscount);
      return {
        ...state,
        cart: updatedCartDiscount
      };

    case actionTypes.CLEAR_CART:
      console.log('Processing CLEAR_CART action');
      return {
        ...state,
        cart: []
      };

    case actionTypes.SET_CURRENT_USER:
      console.log('Processing SET_CURRENT_USER action with payload:', action.payload);
      return {
        ...state,
        currentUserId: action.payload.userId
      };

    case actionTypes.COMPLETE_SALE:
      // In a real app, this would send the sale to the backend
      // For now, just clear the cart
      console.log('Processing COMPLETE_SALE action');
      return {
        ...state,
        cart: []
      };

    default:
      console.log('Unknown action type:', action.type);
      return state;
  }
};

// Create context
const SalesContext = createContext();

// Provider component
export const SalesProvider = ({ children }) => {
  const [state, dispatch] = useReducer(salesReducer, initialState);

  // Calculate totals
  const isServiceItem = (item) => {
    const categoryName = (item?.categoryName ?? item?.category?.name ?? '').toString().trim().toLowerCase();
    return categoryName === 'service' || categoryName === 'services';
  };

  const getEffectiveQty = (item) => (isServiceItem(item) ? 1 : Number(item.quantity || 1));

  const subtotal = state.cart.reduce((sum, item) => sum + (Number(item.price || 0) * getEffectiveQty(item)), 0);
  const totalDiscount = state.cart.reduce((sum, item) => sum + (item.discount || 0), 0);
  const taxRate = 0.08; // 8% tax rate - in a real app this would be configurable
  const tax = (subtotal - totalDiscount) * taxRate;
  const netTotal = subtotal - totalDiscount + tax;

  // Action creators
  const addProduct = (product) => {
    console.log('addProduct called with:', product);
    dispatch({ type: actionTypes.ADD_ITEM, payload: product });
  };

  const removeItem = (productId) => {
    console.log('removeItem called with:', productId);
    dispatch({ type: actionTypes.REMOVE_ITEM, payload: { id: productId } });
  };

  const updateItemQuantity = (productId, quantity) => {
    console.log('updateItemQuantity called with:', productId, quantity);
    if (quantity > 0) {
      dispatch({ type: actionTypes.UPDATE_QUANTITY, payload: { id: productId, quantity } });
    } else {
      removeItem(productId); // Remove item if quantity becomes 0 or less
    }
  };

  const updateItemPrice = (productId, price) => {
    console.log('updateItemPrice called with:', productId, price);
    dispatch({ type: actionTypes.UPDATE_PRICE, payload: { id: productId, price } });
  };

  const updateItemDiscount = (productId, discount) => {
    console.log('updateItemDiscount called with:', productId, discount);
    dispatch({ type: actionTypes.UPDATE_DISCOUNT, payload: { id: productId, discount } });
  };

  const clearCart = () => {
    console.log('clearCart called');
    dispatch({ type: actionTypes.CLEAR_CART });
  };

  const setCurrentUser = (userId) => {
    console.log('setCurrentUser called with:', userId);
    dispatch({ type: actionTypes.SET_CURRENT_USER, payload: { userId } });
  };

  const completeSale = async () => {
    if (state.cart.length === 0) {
      alert('Cannot complete sale: Cart is empty');
      return;
    }

    try {
      // Prepare sale data
      const saleData = {
        userId: state.currentUserId || 1, // Default to user ID 1 for demo
        items: state.cart.map(item => ({
          productId: item.id,
          quantity: getEffectiveQty(item),
          unitPrice: item.price,
          totalPrice: getEffectiveQty(item) * item.price,
          discountAmount: item.discount || 0
        })),
        paymentMethod: 'cash',
        status: 'completed'
      };

      // Send sale to backend
      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(saleData)
      });

      if (response.ok) {
        const result = await response.json();
        console.log('Sale completed successfully:', result);
        dispatch({ type: actionTypes.COMPLETE_SALE });
        
        // Return the result so the SalesScreen component can handle receipt printing
        return result;
      } else {
        const error = await response.json();
        console.error('Error completing sale:', error);
        alert('Error completing sale: ' + error.message);
        return null;
      }
    } catch (error) {
      console.error('Network error completing sale:', error);
      alert('Network error completing sale: ' + error.message);
      return null;
    }
  };

  const contextValue = {
    ...state,
    cart: state.cart,
    total: subtotal,
    discount: totalDiscount,
    tax: tax,
    netTotal: netTotal,
    addProduct,
    removeItem,
    updateItemQuantity,
    updateItemPrice,
    updateItemDiscount,
    clearCart,
    setCurrentUser,
    completeSale
  };

  return (
    <SalesContext.Provider value={contextValue}>
      {children}
    </SalesContext.Provider>
  );
};

// Custom hook to use the sales context
export const useSalesState = () => {
  const context = useContext(SalesContext);
  if (!context) {
    throw new Error('useSalesState must be used within a SalesProvider');
  }
  return context;
};