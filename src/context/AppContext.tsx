import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { StaffRole, TableItem, ProductItem, StaffUser } from '../types';
import { api } from '../lib/api';
import { playChime } from '../lib/sound';

export interface CartItem {
  product: ProductItem;
  quantity: number;
  selectedToppings: { id: string; name: string; price: number }[];
  notes?: string;
}

interface AppContextType {
  currentRole: StaffRole;
  setCurrentRole: (role: StaffRole) => void;
  requestRoleSwitch: (role: StaffRole) => void;
  currentStaff: StaffUser | null;
  firebaseIdToken: string | null;
  loginStaff: (pin: string, targetRole?: StaffRole) => Promise<boolean>;
  loginStaffWithGoogle: (targetRole?: StaffRole) => Promise<boolean>;
  logoutStaff: () => void;

  // Table
  currentTable: TableItem | null;
  setCurrentTable: (table: TableItem | null) => void;
  allTables: TableItem[];
  refreshTables: () => Promise<void>;

  // Cart
  cart: CartItem[];
  addToCart: (product: ProductItem, quantity: number, toppings?: { id: string; name: string; price: number }[], notes?: string) => void;
  updateCartQuantity: (index: number, quantity: number) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => void;
  cartTotal: number;

  // Active customer order
  activeCustomerOrder: {
    id: string;
    orderNumber: string;
    customerName?: string;
    total: number;
    tableName: string;
    tableNumber: string;
    createdAt: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
  } | null;
  setActiveCustomerOrder: (order: any) => void;

  // Live counters
  pendingPaymentCount: number;
  kitchenQueueCount: number;

  // Modals & Tools
  isTestModalOpen: boolean;
  setIsTestModalOpen: (open: boolean) => void;
  isTableQrModalOpen: boolean;
  setIsTableQrModalOpen: (open: boolean) => void;
  tableForQrView: TableItem | null;
  setTableForQrView: (table: TableItem | null) => void;

  // Staff Login Modal state
  isStaffLoginModalOpen: boolean;
  setIsStaffLoginModalOpen: (open: boolean) => void;
  pendingTargetRole: StaffRole;
  setPendingTargetRole: (role: StaffRole) => void;
}

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentRole, setCurrentRole] = useState<StaffRole>('customer');

  // Firebase ID token held strictly in memory (never in localStorage)
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | null>(null);

  // Staff user profile
  const [currentStaff, setCurrentStaff] = useState<StaffUser | null>(() => {
    try {
      const saved = localStorage.getItem('pts69_staff_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [allTables, setAllTables] = useState<TableItem[]>([]);
  const [currentTable, setCurrentTable] = useState<TableItem | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [activeCustomerOrder, setActiveCustomerOrder] = useState<any>(null);
  const [pendingPaymentCount, setPendingPaymentCount] = useState<number>(0);
  const [kitchenQueueCount, setKitchenQueueCount] = useState<number>(0);

  const [isTestModalOpen, setIsTestModalOpen] = useState(false);
  const [isTableQrModalOpen, setIsTableQrModalOpen] = useState(false);
  const [tableForQrView, setTableForQrView] = useState<TableItem | null>(null);

  // Staff Login Gate state
  const [isStaffLoginModalOpen, setIsStaffLoginModalOpen] = useState(false);
  const [pendingTargetRole, setPendingTargetRole] = useState<StaffRole>('cashier');

  // Load tables initially
  const refreshTables = useCallback(async () => {
    try {
      const tables = await api.getTables();
      setAllTables(tables);
      if (!currentTable && tables.length > 0) {
        const firstActive = tables.find(t => t.isActive) || tables[0];
        setCurrentTable(firstActive);
      }
    } catch (err) {
      console.error('Failed to load tables:', err);
    }
  }, [currentTable]);

  useEffect(() => {
    refreshTables();
  }, [refreshTables]);

  // Read URL params for table token: /menu?table=<token> or ?table=<token>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tableToken = params.get('table');
    if (tableToken) {
      api.validateTableQr(tableToken).then(res => {
        if (res.valid && res.table) {
          setCurrentTable(res.table);
          setCurrentRole('customer');
        }
      }).catch(err => {
        console.error('QR validate error:', err);
      });
    }
  }, []);

  // Poll for counts (only when staff is logged in) and customer order status updates
  useEffect(() => {
    if (!currentStaff) {
      setPendingPaymentCount(0);
      setKitchenQueueCount(0);
    }

    let lastKitchenCount = 0;
    const interval = setInterval(async () => {
      try {
        if (currentStaff) {
          const overview = await api.getAdminOverview();
          if (overview) {
            setPendingPaymentCount(overview.pendingPaymentCount);
            setKitchenQueueCount(overview.cookingCount + ((overview as any).readyCount || 0));

            if (overview.cookingCount > lastKitchenCount && currentRole === 'kitchen') {
              playChime('order');
            }
            lastKitchenCount = overview.cookingCount;
          }
        } else {
          setPendingPaymentCount(0);
          setKitchenQueueCount(0);
        }

        if (activeCustomerOrder?.id) {
          const fresh = await api.getOrder(activeCustomerOrder.id);
          if (
            fresh &&
            (fresh.paymentStatus !== activeCustomerOrder.paymentStatus ||
              fresh.fulfillmentStatus !== activeCustomerOrder.fulfillmentStatus)
          ) {
            setActiveCustomerOrder((prev: any) => ({
              ...prev,
              paymentStatus: fresh.paymentStatus,
              fulfillmentStatus: fresh.fulfillmentStatus
            }));
          }
        }
      } catch {
        // quiet poll
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [currentRole, currentStaff, activeCustomerOrder]);

  // Role gate: verify if staff is logged in before accessing staff views
  const requestRoleSwitch = (targetRole: StaffRole) => {
    if (targetRole === 'customer') {
      setCurrentRole('customer');
      return;
    }

    if (currentStaff) {
      const userRole = currentStaff.role;
      const isAuthorized =
        userRole === 'admin' ||
        userRole === 'owner' ||
        userRole === targetRole;

      if (isAuthorized) {
        setCurrentRole(targetRole);
        return;
      }
    }

    setPendingTargetRole(targetRole);
    setIsStaffLoginModalOpen(true);
  };

  const loginStaff = async (pin: string, targetRole?: StaffRole): Promise<boolean> => {
    try {
      const res = await api.staffLogin(pin);
      if (res.success && res.staff) {
        setCurrentStaff(res.staff);
        try {
          localStorage.setItem('pts69_staff_session', JSON.stringify(res.staff));
        } catch {}

        const userRole = res.staff.role;
        const requested = targetRole || (userRole === 'admin' ? 'admin' : userRole);

        const isAuthorized =
          userRole === 'admin' ||
          userRole === 'owner' ||
          userRole === requested;

        if (isAuthorized) {
          setCurrentRole(requested);
        } else {
          setCurrentRole(userRole === 'cashier' ? 'cashier' : userRole === 'kitchen' ? 'kitchen' : 'customer');
        }

        api.getAdminOverview().then(overview => {
          if (overview) {
            setPendingPaymentCount(overview.pendingPaymentCount);
            setKitchenQueueCount(overview.cookingCount + ((overview as any).readyCount || 0));
          }
        }).catch(() => {});

        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const loginStaffWithGoogle = async (targetRole: StaffRole = 'admin'): Promise<boolean> => {
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const token = await credential.user.getIdToken();
      setFirebaseIdToken(token);

      const response = await fetch(`${API_BASE_URL}/api/auth/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ requestedRole: targetRole })
      });

      if (!response.ok) {
        throw new Error('Gagal menyinkronkan sesi autentikasi ke database.');
      }

      const data = await response.json();
      if (data.success && data.staff) {
        setCurrentStaff(data.staff);
        try {
          localStorage.setItem('pts69_staff_session', JSON.stringify(data.staff));
        } catch {}
        setCurrentRole(targetRole === 'customer' ? 'admin' : targetRole);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Google Sign-In error:', error);
      throw error;
    }
  };

  const logoutStaff = () => {
    setCurrentStaff(null);
    setFirebaseIdToken(null);
    setPendingPaymentCount(0);
    setKitchenQueueCount(0);
    signOut(auth).catch(() => {});
    try {
      localStorage.removeItem('pts69_staff_session');
    } catch {}
    setCurrentRole('customer');
  };

  // Cart operations
  const addToCart = (
    product: ProductItem,
    quantity: number,
    toppings: { id: string; name: string; price: number }[] = [],
    notes?: string
  ) => {
    setCart(prev => {
      const existingIndex = prev.findIndex(item => {
        if (item.product.id !== product.id) return false;
        if (item.notes !== notes) return false;
        const currentTopIds = item.selectedToppings.map(t => t.id).sort().join(',');
        const newTopIds = toppings.map(t => t.id).sort().join(',');
        return currentTopIds === newTopIds;
      });

      if (existingIndex > -1) {
        const next = [...prev];
        next[existingIndex].quantity += quantity;
        return next;
      }

      return [...prev, { product, quantity, selectedToppings: toppings, notes }];
    });
  };

  const updateCartQuantity = (index: number, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(index);
      return;
    }
    setCart(prev => {
      const next = [...prev];
      if (next[index]) {
        next[index].quantity = quantity;
      }
      return next;
    });
  };

  const removeFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const clearCart = () => setCart([]);

  const cartTotal = cart.reduce((acc, item) => {
    const toppingsPrice = item.selectedToppings.reduce((sum, t) => sum + t.price, 0);
    return acc + (item.product.price + toppingsPrice) * item.quantity;
  }, 0);

  return (
    <AppContext.Provider
      value={{
        currentRole,
        setCurrentRole,
        requestRoleSwitch,
        currentStaff,
        firebaseIdToken,
        loginStaff,
        loginStaffWithGoogle,
        logoutStaff,
        currentTable,
        setCurrentTable,
        allTables,
        refreshTables,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        cartTotal,
        activeCustomerOrder,
        setActiveCustomerOrder,
        pendingPaymentCount,
        kitchenQueueCount,
        isTestModalOpen,
        setIsTestModalOpen,
        isTableQrModalOpen,
        setIsTableQrModalOpen,
        tableForQrView,
        setTableForQrView,
        isStaffLoginModalOpen,
        setIsStaffLoginModalOpen,
        pendingTargetRole,
        setPendingTargetRole
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
