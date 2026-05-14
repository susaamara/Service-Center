import React, { createContext, useContext, useState, useEffect } from 'react';
import { post } from '../utils/api';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const isAuthenticated = !!currentUser;

  // Check if user is logged in on initial load (session timeout disabled)
  useEffect(() => {
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');

    if (token && user) {
      setCurrentUser(JSON.parse(user));
    }
    setLoading(false);
  }, []);

  const login = async (username, password) => {
    try {
      const data = await post('/users/login', { username, password });

      if (data.success) {
        const { token, user } = data;

        // Store token and user in localStorage
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));

        setCurrentUser(user);
        return { success: true, user };
      } else {
        return { success: false, message: data.message || 'Login failed' };
      }
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, message: 'Network error occurred' };
    }
  };

  const logout = async () => {
    try {
      await post('/users/logout', {});

      // Clear localStorage
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      setCurrentUser(null);
    } catch (error) {
      console.error('Logout error:', error);
      // Even if API call fails, still clear local storage
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setCurrentUser(null);
    }
  };

  // Role helpers: ADMIN, MANAGER, CASHIER (case-insensitive)
  const userRole = (currentUser?.role || 'ADMIN').toString().toUpperCase();
  const isSuperAdminRole = userRole === 'SUPERADMIN';
  const isAdmin = userRole === 'ADMIN' || isSuperAdminRole;
  const isManager = userRole === 'MANAGER';
  const isCashier = userRole === 'CASHIER';
  // Super Admin: dedicated role OR explicit privilege flag (for backward compatibility).
  const isSuperAdmin = isSuperAdminRole || currentUser?.privileges?.superAdmin === true;
  const canChangeWarehouse = isAdmin || isManager;
  const canAccessWarehouseMgmt = isAdmin || isManager;
  const canAccessStockTransfer = isAdmin || isManager;
  const canAccessSettings = isAdmin;
  const canAccessAdmin = isAdmin;
  // Delete: admin/manager always; cashier only if privilege canDelete is set
  const canDelete = isAdmin || isManager || currentUser?.privileges?.canDelete === true;

  // Product Pro: access can be granted per user (privileges) and/or by role.
  // Global enable/disable is handled by settings.enabledProductProFeatures.
  const canAccessDummyProducts = isAdmin || isManager || currentUser?.privileges?.productPro?.dummyProducts === true;
  const canAccessBulkAddProducts = isAdmin || isManager || currentUser?.privileges?.productPro?.bulkAdd === true;

  const value = {
    currentUser,
    login,
    logout,
    isAuthenticated,
    userRole,
    isAdmin,
    isManager,
    isCashier,
    isSuperAdmin,
    canChangeWarehouse,
    canAccessWarehouseMgmt,
    canAccessStockTransfer,
    canAccessSettings,
    canAccessAdmin,
    canDelete,
    canAccessDummyProducts,
    canAccessBulkAddProducts,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};