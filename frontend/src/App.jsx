import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, homeFor } from './auth.jsx';
import { Loading } from './ui.jsx';
import StaffLayout from './layouts/StaffLayout.jsx';
import CustomerLayout from './layouts/CustomerLayout.jsx';
import Landing from './pages/public/Landing.jsx';
import Login from './pages/public/Login.jsx';
import Register from './pages/public/Register.jsx';
import AuthCallback from './pages/public/AuthCallback.jsx';
import Operations from './pages/owner/Dashboard.jsx';
import MainDashboard from './pages/books/MainDashboard.jsx';
import Report from './pages/books/Reports.jsx';
import GeneralLedger from './pages/books/GeneralLedger.jsx';
import Journal from './pages/books/Journal.jsx';
import Debts from './pages/books/Debts.jsx';
import Inventory from './pages/books/Inventory.jsx';
import Payroll from './pages/books/Payroll.jsx';
import Payslip from './pages/books/Payslip.jsx';
import Assets from './pages/books/Assets.jsx';
import Revenue from './pages/books/Revenue.jsx';
import Clients from './pages/books/Clients.jsx';
import Invoice from './pages/books/Invoice.jsx';
import Setup from './pages/books/Setup.jsx';
import Finance from './pages/owner/Finance.jsx';
import Users from './pages/owner/Users.jsx';
import AuditLog from './pages/owner/AuditLog.jsx';
import Board from './pages/staff/Board.jsx';
import OrderNew from './pages/staff/OrderNew.jsx';
import OrderDetail from './pages/staff/OrderDetail.jsx';
import Stock from './pages/staff/Stock.jsx';
import Customers from './pages/staff/Customers.jsx';
import Products from './pages/staff/Products.jsx';
import MyOrders from './pages/customer/MyOrders.jsx';
import RequestOrder from './pages/customer/RequestOrder.jsx';
import Bills from './pages/customer/Bills.jsx';
import Profile from './pages/customer/Profile.jsx';

// Penjaga rute di sisi klien hanya untuk kenyamanan UX. Otorisasi SEBENARNYA selalu dicek ulang di server.
function Guard({ roles, perm, children }) {
  const { user, ready, can } = useAuth();
  const loc = useLocation();
  if (!ready) return <div className="page-center"><Loading /></div>;
  if (!user) return <Navigate to={`/masuk?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  if (perm && !can(perm)) return <NoAccess />;
  return children;
}

function NoAccess() {
  return (
    <div className="page">
      <h1 className="display">Tidak ada akses</h1>
      <p className="muted">Bagian ini tidak termasuk tugas Anda. Hubungi pemilik usaha bila perlu akses.</p>
    </div>
  );
}

function StaffHome() {
  const { user, can } = useAuth();
  if (user.role === 'owner') return <MainDashboard />;
  if (can('orders:read')) return <Navigate to="/kelola/produksi" replace />;
  if (can('stock:read')) return <Navigate to="/kelola/stok" replace />;
  if (can('customers:read')) return <Navigate to="/kelola/pelanggan" replace />;
  return <NoAccess />;
}

// Halaman pembukuan sesuai menu di file Excel mitra. Semuanya hanya untuk pemilik.
const BOOK_PAGES = {
  'laba-rugi': <Report key="lr" kind="laba-rugi" />, neraca: <Report key="nc" kind="neraca" />, 'arus-kas': <Report key="ak" kind="arus-kas" />, 'buku-besar': <GeneralLedger />, jurnal: <Journal />,
  piutang: <Debts key="pu" kind="piutang" />, hutang: <Debts key="hu" kind="hutang" />, persediaan: <Inventory />, gaji: <Payroll />, 'slip-gaji': <Payslip />, aset: <Assets />, pendapatan: <Revenue />,
  klien: <Clients />, invoice: <Invoice />, setup: <Setup />, operasional: <Operations />,
};

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/masuk" element={<Login />} />
      <Route path="/daftar" element={<Register />} />
      <Route path="/auth/callback" element={<AuthCallback />} />

      <Route path="/kelola" element={<Guard roles={['owner', 'admin']}><StaffLayout /></Guard>}>
        <Route index element={<StaffHome />} />
        {Object.entries(BOOK_PAGES).map(([path, page]) => <Route key={path} path={path} element={<Guard roles={['owner']}>{page}</Guard>} />)}
        <Route path="keuangan" element={<Guard roles={['owner']}><Finance /></Guard>} />
        <Route path="pengguna" element={<Guard roles={['owner']}><Users /></Guard>} />
        <Route path="audit" element={<Guard roles={['owner']}><AuditLog /></Guard>} />
        <Route path="produksi" element={<Guard perm="orders:read"><Board /></Guard>} />
        <Route path="pesanan/baru" element={<Guard perm="orders:write"><OrderNew /></Guard>} />
        <Route path="pesanan/:id" element={<Guard perm="orders:read"><OrderDetail /></Guard>} />
        <Route path="stok" element={<Guard perm="stock:read"><Stock /></Guard>} />
        <Route path="pelanggan" element={<Guard perm="customers:read"><Customers /></Guard>} />
        <Route path="produk" element={<Products />} />
      </Route>

      <Route path="/akun" element={<Guard roles={['customer']}><CustomerLayout /></Guard>}>
        <Route index element={<MyOrders />} />
        <Route path="ajukan" element={<RequestOrder />} />
        <Route path="tagihan" element={<Bills />} />
        <Route path="profil" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
