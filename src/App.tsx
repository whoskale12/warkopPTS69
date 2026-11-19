import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { CustomerView } from './components/customer/CustomerView';
import { CashierDashboard } from './components/cashier/CashierDashboard';
import { ProductionDashboard } from './components/kitchen/ProductionDashboard';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { TableQrModal } from './components/common/TableQrModal';
import { StaffLoginModal } from './components/auth/StaffLoginModal';

function AppContent() {
  const { currentRole, isStaffLoginModalOpen, setIsStaffLoginModalOpen, pendingTargetRole } = useApp();

  return (
    <div className="min-h-screen bg-[#F8F5EE] flex flex-col font-sans selection:bg-[#E52530] selection:text-white">
      <Header />

      <main className="flex-1">
        {currentRole === 'customer' && <CustomerView />}
        {currentRole === 'cashier' && <CashierDashboard />}
        {currentRole === 'kitchen' && <ProductionDashboard />}
        {currentRole === 'admin' && <AdminDashboard />}
        {currentRole === 'owner' && <AdminDashboard />}
      </main>

      <Footer />

      {/* Global Modals */}
      <TableQrModal />
      <StaffLoginModal
        isOpen={isStaffLoginModalOpen}
        onClose={() => setIsStaffLoginModalOpen(false)}
        targetRole={pendingTargetRole}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
