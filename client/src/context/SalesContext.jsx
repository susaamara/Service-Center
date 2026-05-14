import React, { createContext, useContext, useReducer } from 'react';
import { post } from '../utils/api';
import { isDeferredPaymentMethod } from '../utils/paymentMethods';
import { useAuth } from './AuthContext';

// Initial state
const initialState = {
  mode: 'DUMMY', // 'LIVE' (Screen A) or 'DUMMY' (Screen B) — default Screen B
  liveCart: [],
  dummyCart: [],
  liveDiscount: 0,
  dummyDiscount: 0,
  currentUserId: null,
  selectedWarehouseId: null, // Default warehouse for sales; CASHIER cannot change
};

// Action types
const actionTypes = {
  ADD_ITEM: 'ADD_ITEM',
  REMOVE_ITEM: 'REMOVE_ITEM',
  UPDATE_QUANTITY: 'UPDATE_QUANTITY',
  UPDATE_PRICE: 'UPDATE_PRICE',
  UPDATE_DISCOUNT: 'UPDATE_DISCOUNT',
  UPDATE_GLOBAL_DISCOUNT: 'UPDATE_GLOBAL_DISCOUNT',
  CLEAR_CART: 'CLEAR_CART',
  SET_CURRENT_USER: 'SET_CURRENT_USER',
  COMPLETE_SALE: 'COMPLETE_SALE',
  SET_MODE: 'SET_MODE',
  SET_WAREHOUSE: 'SET_WAREHOUSE',
};

// Reducer function - use single cart for both LIVE and DUMMY so Screen A → Screen B shows same transaction
const salesReducer = (state, action) => {
  const currentCartKey = 'liveCart';
  const currentDiscountKey = 'liveDiscount';
  const currentCart = state[currentCartKey];

  switch (action.type) {
    case actionTypes.SET_MODE:
      return {
        ...state,
        mode: action.payload.mode
      };

    case actionTypes.SET_WAREHOUSE:
      return {
        ...state,
        selectedWarehouseId: action.payload.warehouseId
      };

    case actionTypes.ADD_ITEM: {
      // Use suggested selling price (batch/GRN) when present, else product price/sellingPrice
      const price = Number(action.payload.price ?? action.payload.suggestedSellingPrice ?? action.payload.sellingPrice ?? 0);
      // Match by (id, price) so same product at different prices = separate lines
      const existingItemIndex = currentCart.findIndex(item => item.id === action.payload.id && Number(item.price) === price);

      let updatedCartAdd;
      if (existingItemIndex >= 0) {
        updatedCartAdd = [...currentCart];
        const existing = updatedCartAdd[existingItemIndex];
        const addQty = action.payload.quantity || 1;
        const oldQty = Number(existing.quantity || 1);
        const newQty = oldQty + addQty;
        const discountPerUnit = Number(existing.discountPerUnit ?? (existing.discount || 0) / (existing.quantity || 1));
        updatedCartAdd[existingItemIndex] = {
          ...existing,
          quantity: newQty,
          discount: Number(discountPerUnit.toFixed(4)),
          discountPerUnit: Number(discountPerUnit.toFixed(4))
        };
      } else {
        const qty = Number(action.payload.quantity || 1);
        let discountPerUnit;
        let lineDiscount;
        // Product add (has discountPercentage/discountFixedPrice): discount is per-unit
        if (action.payload.discountPercentage != null && Number(action.payload.discountPercentage) > 0) {
          discountPerUnit = (price * Number(action.payload.discountPercentage)) / 100;
          lineDiscount = Number((discountPerUnit * qty).toFixed(2));
        } else if (action.payload.discountFixedPrice != null && Number(action.payload.discountFixedPrice) > 0) {
          discountPerUnit = Number(action.payload.discountFixedPrice);
          lineDiscount = Number((discountPerUnit * qty).toFixed(2));
        } else if (action.payload.isManualEntry) {
          if (action.payload.discountType === 'percentage') {
            const totalDiscount = Number(action.payload.discount || 0);
            discountPerUnit = qty > 0 ? Number((totalDiscount / qty).toFixed(4)) : 0;
          } else {
            discountPerUnit = Number(action.payload.discount || 0);
          }
          lineDiscount = Number((discountPerUnit * qty).toFixed(2));
        } else {
          // Product add (e.g. barcode) with only payload.discount: treat as per-unit so total = discount × qty
          discountPerUnit = Number(action.payload.discount || 0);
          lineDiscount = Number((discountPerUnit * qty).toFixed(2));
        }
        updatedCartAdd = [
          ...currentCart,
          {
            ...action.payload,
            price: price,
            quantity: qty,
            discount: Number(discountPerUnit.toFixed(4)),
            discountPerUnit: Number(discountPerUnit.toFixed(4))
          }
        ];
      }
      return { ...state, [currentCartKey]: updatedCartAdd };
    }

    case actionTypes.REMOVE_ITEM: {
      const { id, price: linePrice } = action.payload;
      const idx = currentCart.findIndex(item =>
        item.id === id && (linePrice == null || linePrice === '' || Number(item.price) === Number(linePrice))
      );
      if (idx < 0) return state;
      const removed = [...currentCart];
      removed.splice(idx, 1);
      return { ...state, [currentCartKey]: removed };
    }

    case actionTypes.UPDATE_QUANTITY: {
      const { id, quantity, price: linePrice } = action.payload;
      const priceMatch = (itemPrice, payloadPrice) =>
        payloadPrice == null || payloadPrice === '' || Math.abs(Number(itemPrice) - Number(payloadPrice)) < 0.01;
      const match = (item) =>
        String(item.id) === String(id) && priceMatch(item.price, linePrice);
      let updated = false;
      return {
        ...state,
        [currentCartKey]: currentCart.map(item => {
          if (!match(item)) return item;
          if (linePrice == null || linePrice === '') {
            if (updated) return item;
            updated = true;
          }
          const newQty = Number(quantity);
          const discountPerUnit = Number(item.discountPerUnit ?? item.discount ?? 0);
          return { ...item, quantity: newQty, discount: Number(discountPerUnit.toFixed(4)), discountPerUnit: Number(discountPerUnit.toFixed(4)) };
        })
      };
    }

    case actionTypes.UPDATE_PRICE: {
      const { id, price: newPrice, currentPrice, patch } = action.payload;
      const match = (item) => item.id === id && (currentPrice == null || currentPrice === '' || Number(item.price) === Number(currentPrice));
      let updated = false;
      return {
        ...state,
        [currentCartKey]: currentCart.map(item => {
          if (!match(item)) return item;
          if (currentPrice == null || currentPrice === '') {
            if (updated) return item;
            updated = true;
          }
          return { ...item, ...(patch && typeof patch === 'object' ? patch : {}), price: Number(newPrice) };
        })
      };
    }

    case actionTypes.UPDATE_DISCOUNT: {
      const { id, discount, price: linePrice } = action.payload;
      const match = (item) => String(item.id) === String(id) && (linePrice == null || linePrice === '' || Number(item.price) === Number(linePrice));
      let updated = false;
      return {
        ...state,
        [currentCartKey]: currentCart.map(item => {
          if (!match(item)) return item;
          if (linePrice == null || linePrice === '') {
            if (updated) return item;
            updated = true;
          }
          const qty = Number(item.quantity || 1);
          const discountPerUnit = qty > 0 ? Number((Number(discount) / qty).toFixed(4)) : 0;
          return { ...item, discount: discountPerUnit, discountPerUnit };
        })
      };
    }

    case actionTypes.UPDATE_GLOBAL_DISCOUNT:
      return {
        ...state,
        [currentDiscountKey]: action.payload.discount
      };

    case actionTypes.CLEAR_CART:
      return {
        ...state,
        [currentCartKey]: [],
        [currentDiscountKey]: 0
      };

    case actionTypes.SET_CURRENT_USER:
      return {
        ...state,
        currentUserId: action.payload.userId
      };

    case actionTypes.COMPLETE_SALE:
      // Clear the cart and discount of the current mode
      return {
        ...state,
        [currentCartKey]: [],
        [currentDiscountKey]: 0
      };

    default:
      return state;
  }
};

// Create context
const SalesContext = createContext();

// Provider component
export const SalesProvider = ({ children }) => {
  const [state, dispatch] = useReducer(salesReducer, initialState);
  const { currentUser } = useAuth();

  // Single cart for both modes so current transaction is visible on both Screen A and Screen B
  const currentCart = state.liveCart;
  const totalBillDiscount = Number(state.liveDiscount || 0);

  // Same as subtotal: item.discount is per-unit (like item.price); line total = discount × quantity
  const getDiscountPerUnit = (item) => Number(item.discount ?? item.discountPerUnit ?? 0);

  const isServiceItem = (item) => {
    const categoryName = (item?.categoryName ?? item?.category?.name ?? '').toString().trim().toLowerCase();
    return categoryName === 'service' || categoryName === 'services';
  };

  const getEffectiveQty = (item) => (isServiceItem(item) ? 1 : Number(item.quantity || 1));

  const subtotal = currentCart.reduce((sum, item) => sum + (Number(item.price || 0) * getEffectiveQty(item)), 0);
  const totalLineDiscounts = currentCart.reduce((sum, item) => {
    const qty = getEffectiveQty(item);
    const perUnit = getDiscountPerUnit(item);
    return sum + (perUnit * qty);
  }, 0);
  const totalDiscount = Number((totalLineDiscounts + totalBillDiscount).toFixed(2));

  const tax = 0; // No tax applied
  const netTotal = subtotal - totalDiscount; // Total without tax

  const getLineDiscount = (item) => {
    const qty = getEffectiveQty(item);
    const perUnit = getDiscountPerUnit(item);
    return Number((perUnit * qty).toFixed(2));
  };

  // Action creators
  const addProduct = (product, quantity = 1) => {
    dispatch({ type: actionTypes.ADD_ITEM, payload: { ...product, quantity } });
  };

  const removeItem = (productId, linePrice) => {
    dispatch({ type: actionTypes.REMOVE_ITEM, payload: { id: productId, price: linePrice } });
  };

  const updateItemQuantity = (productId, quantity, linePrice) => {
    if (quantity > 0) {
      dispatch({ type: actionTypes.UPDATE_QUANTITY, payload: { id: productId, quantity, price: linePrice } });
    } else {
      removeItem(productId, linePrice);
    }
  };

  const updateItemPrice = (productId, newPrice, currentPrice, patch) => {
    dispatch({ type: actionTypes.UPDATE_PRICE, payload: { id: productId, price: newPrice, currentPrice, patch } });
  };

  const updateItemDiscount = (productId, discount, linePrice) => {
    dispatch({ type: actionTypes.UPDATE_DISCOUNT, payload: { id: productId, discount, price: linePrice } });
  };

  const updateGlobalDiscount = (discount) => {
    dispatch({ type: actionTypes.UPDATE_GLOBAL_DISCOUNT, payload: { discount } });
  };

  const clearCart = () => {
    dispatch({ type: actionTypes.CLEAR_CART });
  };

  const setCurrentUser = (userId) => {
    dispatch({ type: actionTypes.SET_CURRENT_USER, payload: { userId } });
  };

  const setMode = (mode) => {
    if (mode === 'LIVE' || mode === 'DUMMY') {
      dispatch({ type: actionTypes.SET_MODE, payload: { mode } });
    }
  };

  const setSelectedWarehouse = (warehouseId) => {
    dispatch({ type: actionTypes.SET_WAREHOUSE, payload: { warehouseId } });
  };

  // Transaction type from cart: all system products → LIVE; any dummy or mixed → DUMMY
  const isSystemProduct = (item) => {
    if (item.isManualEntry) return false;
    const id = item.id ?? item.productId;
    if (typeof id === 'string' && String(id).startsWith('DUM-')) return false;
    if (typeof id === 'number' && Number.isInteger(id)) return true;
    if (typeof id === 'string' && /^\d+$/.test(String(id))) return true;
    return false;
  };

  const completeSale = async (paymentMethod = 'cash', extraData = {}) => {
    if (currentCart.length === 0) {
      alert('Cannot complete sale: Cart is empty');
      return null;
    }

    try {
      // Derive sale type from cart: all system → LIVE; some or all dummy → DUMMY
      const hasDummy = currentCart.some(item => !isSystemProduct(item));
      const saleType = hasDummy ? 'DUMMY' : 'LIVE';

      // Prepare sale data with strict number casting
      const saleData = {
        userId: currentUser?.id || state.currentUserId || 1,
        items: currentCart.map(item => {
          const unitPrice = Number(item.price || 0);
          const rawQty = Math.max(0, parseInt(item.quantity, 10) || 0);
          const quantity = isServiceItem(item) ? 1 : rawQty;
          const productId = typeof item.id === 'number' ? item.id : parseInt(item.id, 10);
          const isManual = item.isManualEntry || (typeof item.id === 'string' && String(item.id).startsWith('DUM-'));
          const desc = item.description != null ? String(item.description).trim() : '';
          return {
            productId: Number.isInteger(productId) ? productId : item.id,
            quantity,
            unitPrice,
            totalPrice: Number((quantity * unitPrice).toFixed(2)),
            discountAmount: Number(getLineDiscount(item)),
            name: item.name,
            ...(isManual && { isManualEntry: true }),
            ...(desc && { description: desc })
          };
        }),
        discountAmount: totalDiscount, // Includes both item discounts and global discount
        subtotal: subtotal,
        netTotal: netTotal,
        taxAmount: 0,
        paymentMethod,
        status: isDeferredPaymentMethod(paymentMethod) ? 'pending' : 'completed',
        type: extraData.type || 'sale',
        originalSaleId: extraData.originalSaleId || null,
        notes: saleType === 'DUMMY' ? (extraData.notes ? `${extraData.notes} | dummy_sales` : 'dummy_sales') : (extraData.notes || null),
        mode: saleType,
        customerName: extraData.customerName && String(extraData.customerName).trim() ? String(extraData.customerName).trim() : null,
        customerPhone: extraData.customerPhone && String(extraData.customerPhone).trim() ? String(extraData.customerPhone).trim() : null,
        customerEmail: extraData.customerEmail && String(extraData.customerEmail).trim() ? String(extraData.customerEmail).trim() : null,
        customerAddress: extraData.customerAddress && String(extraData.customerAddress).trim() ? String(extraData.customerAddress).trim() : null,
        customerNotes: extraData.customerNotes && String(extraData.customerNotes).trim() ? String(extraData.customerNotes).trim() : null,
        tenderedAmount: extraData.tenderedAmount || null,
        change: extraData.change || null
      };

      // Returns must always go to /sales so Inventory is updated (stock add back). Dummy endpoint does not update stock.
      const isReturn = (extraData.type || '').toString().toLowerCase() === 'return';
      let result;
      if (saleType === 'DUMMY' && !isReturn) {
        // Cart has dummy/mixed products: send to dummy endpoint (no inventory update)
        const cashierName = currentUser
          ? `${(currentUser.firstName || '').trim()} ${(currentUser.lastName || '').trim()}`.trim() || currentUser.username
          : null;
        const dummyPayload = {
          transactionId: `DUMMY-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          ...saleData,
          cashier: cashierName
        };
        result = await post('/dummy-transactions', dummyPayload);
      } else {
        // All system products (or return): use /sales so Inventory is updated (decrement on sale, increment on return)
        result = await post('/sales', saleData);
      }

      if (result && (!result.error && result.success !== false)) {
        console.log(`${saleType} Sale completed successfully:`, result);
        dispatch({ type: actionTypes.COMPLETE_SALE });

        // Return the sale data for receipt printing, ensuring items are included
        // Merge saleData first so result.data (DB record) takes precedence for IDs/dates, but keep items from saleData if missing in result
        return { ...saleData, ...result.data, mode: saleType };
      } else {
        const errorMessage = result?.message || 'Server Error';
        console.error('Error completing sale:', errorMessage);
        alert('Error completing sale: ' + errorMessage);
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
    selectedWarehouseId: state.selectedWarehouseId,
    setSelectedWarehouse,
    cart: currentCart, // Expose the active cart as 'cart' for compatibility
    globalDiscount: totalBillDiscount,
    total: subtotal,
    discount: totalDiscount,
    tax: tax,
    netTotal: netTotal,
    getLineDiscount,
    addProduct,
    removeItem,
    updateItemQuantity,
    updateItemPrice,
    updateItemDiscount,
    updateGlobalDiscount,
    clearCart,
    setCurrentUser,
    completeSale,
    setMode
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