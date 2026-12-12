import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout/Layout';

// Pages
import Login from './pages/Auth/Login';
import Dashboard from './pages/Dashboard/Dashboard';
const Customers = lazy(() => import('./pages/Customers/Customers'));
const Employees = lazy(() => import('./pages/Employees/Employees'));
const DesignOrders = lazy(() => import('./pages/DesignOrders/DesignOrders'));
const OrderEntry = lazy(() => import('./pages/OrderEntry/OrderEntry'));
const CustomerOrderPage = lazy(() => import('./pages/Customer/CustomerOrderPage'));
const CustomerOrderList = lazy(() => import('./pages/Customer/CustomerOrderList'));
const DesignCanvas = lazy(() => import('./pages/DesignCanvas/DesignCanvas'));
const Salary = lazy(() => import('./pages/Salary/Salary'));
const PrintView = lazy(() => import('./pages/Print/PrintView'));
const AuditLog = lazy(() => import('./pages/AuditLog/AuditLog'));
const GarmentTemplates = lazy(() => import('./pages/GarmentTemplates/GarmentTemplates'));
const Inventory = lazy(() => import('./pages/Inventory/Inventory'));
const Purchases = lazy(() => import('./pages/Purchases/Purchases'));
const Services = lazy(() => import('./pages/Services/Services'));
const Payments = lazy(() => import('./pages/Payments/Payments'));
const BillingSystem = lazy(() => import('./pages/Billing/BillingSystem'));
const PublicBillView = lazy(() => import('./pages/Billing/PublicBillView'));
const PaymentRecords = lazy(() => import('./pages/Billing/PaymentRecords'));
const BillHistory = lazy(() => import('./pages/Billing/BillHistory'));
const Materials = lazy(() => import('./pages/Materials/Materials'));
const TailorsPayment = lazy(() => import('./pages/TailorsPayment/TailorsPayment'));
const TailorDetail = lazy(() => import('./pages/TailorsPayment/TailorDetail'));
const PanelAccess = lazy(() => import('./pages/PanelAccess/PanelAccess'));

function ProtectedRoute({ children, adminOnly = false, permission = null }) {
  const { user, loading, isAdmin, hasPermission } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-brand flex items-center justify-center mx-auto animate-pulse">
            <span className="text-gray-900 text-xl">✂</span>
          </div>
          <p className="text-gray-600 text-sm">Loading Timelines…</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && !isAdmin) return <Navigate to="/" replace />;
  if (permission && !isAdmin && !hasPermission(permission)) return <Navigate to="/" replace />;
  return children;
}

function PageLoading() {
  return <p role="status" className="py-12 text-center text-sm text-gray-500">Loading page...</p>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/bill/view/:id" element={<Suspense fallback={<PageLoading />}><PublicBillView /></Suspense>} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Layout>
              <Suspense fallback={<PageLoading />}>
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/customers" element={<ProtectedRoute permission="customers"><Customers /></ProtectedRoute>} />
                  <Route path="/employees" element={<ProtectedRoute permission="employees"><Employees /></ProtectedRoute>} />
                  <Route path="/employee-details" element={<ProtectedRoute permission="employees"><Employees /></ProtectedRoute>} />
                  <Route path="/customer"        element={<ProtectedRoute permission="orders"><CustomerOrderPage /></ProtectedRoute>} />
                  <Route path="/customer/list"   element={<ProtectedRoute permission="orders"><CustomerOrderList /></ProtectedRoute>} />
                  <Route path="/billing"         element={<ProtectedRoute permission="billing"><BillingSystem /></ProtectedRoute>} />
                  <Route path="/payment-records" element={<ProtectedRoute permission="paymentRecords"><PaymentRecords /></ProtectedRoute>} />
                  <Route path="/bill-history"    element={<ProtectedRoute permission="billHistory"><BillHistory /></ProtectedRoute>} />
                  <Route path="/materials"        element={<ProtectedRoute permission="materials"><Materials /></ProtectedRoute>} />
                  <Route path="/tailors-payment"      element={<ProtectedRoute permission="tailorsPayment"><TailorsPayment /></ProtectedRoute>} />
                  <Route path="/tailors-payment/:staffId" element={<ProtectedRoute permission="tailorsPayment"><TailorDetail /></ProtectedRoute>} />
                  <Route path="/customer/:id"    element={<CustomerOrderPage />} />
                  <Route path="/panel-access"    element={<ProtectedRoute adminOnly><PanelAccess /></ProtectedRoute>} />
                  <Route path="/orders" element={<DesignOrders />} />
                  <Route path="/orders/new" element={
                    <ProtectedRoute adminOnly><OrderEntry /></ProtectedRoute>
                  } />
                  <Route path="/orders/:id/edit" element={
                    <ProtectedRoute adminOnly><OrderEntry /></ProtectedRoute>
                  } />
                  <Route path="/canvas" element={<DesignCanvas />} />
                  <Route path="/print" element={<PrintView />} />
                  <Route path="/salary" element={
                    <ProtectedRoute adminOnly><Salary /></ProtectedRoute>
                  } />
                  <Route path="/audit" element={
                    <ProtectedRoute adminOnly><AuditLog /></ProtectedRoute>
                  } />
                  <Route path="/garments" element={
                    <ProtectedRoute adminOnly><GarmentTemplates /></ProtectedRoute>
                  } />
                  <Route path="/inventory" element={
                    <ProtectedRoute adminOnly><Inventory /></ProtectedRoute>
                  } />
                  <Route path="/purchases" element={
                    <ProtectedRoute adminOnly><Purchases /></ProtectedRoute>
                  } />
                  <Route path="/services" element={
                    <ProtectedRoute adminOnly><Services /></ProtectedRoute>
                  } />
                  <Route path="/payments" element={
                    <ProtectedRoute adminOnly><Payments /></ProtectedRoute>
                  } />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </Layout>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#1a1228',
              color: '#f1f5f9',
              border: '1px solid #2e2240',
              borderRadius: '12px',
              fontSize: '14px',
            },
            success: { iconTheme: { primary: '#34d399', secondary: '#0f0a1a' } },
            error: { iconTheme: { primary: '#f43f5e', secondary: '#0f0a1a' } },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  );
}
