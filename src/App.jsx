import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useParams } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";

import ShopAdminSidebar from "./shopAdmin/components/ShopAdminSidebar";
import StaffSidebar from "./staff/components/StaffSidebar";
import SuperAdminSidebar from "./superAdmin/components/SuperAdminSidebar";
import Header from "./components/Header";
import ModulesPage from "./superAdmin/pages/Modules";
import PlansPage from "./superAdmin/pages/Plans";
import SubscriptionsPage from "./superAdmin/pages/Subscriptions";
import PaymentsQueuePage from "./superAdmin/pages/Paymentsqueue";
import ShopsPage from "./superAdmin/pages/Shops";
import UsersPage from "./superAdmin/pages/Users";
import SubscriptionPage from "./shopAdmin/pages/Subscriptions";
import EmployeesPage from "./shopAdmin/pages/EmployeesPage";
import RolesPermissionsPage from "./shopAdmin/pages/RolesPermissionsPage";
import BranchesPage from "./shopAdmin/pages/BranchesPage";
import ProfilePage from "./shopAdmin/pages/ProfilePage";
import ProductsPage from "./shopAdmin/pages/Products";
import ProductsDetailPage from "./shopAdmin/pages/ProductsDetail";
import AddProductPage from "./shopAdmin/pages/AddProductPage";
import BlueprintWizard from "./shopAdmin/pages/BlueprintWizard";
import BlueprintListPage from "./shopAdmin/pages/BlueprintListPage";
import BlueprintDetailPage from "./shopAdmin/pages/BlueprintDetailPage";
import ScannerPage from "./shopAdmin/pages/Scanner";
import UnitsPage from "./shopAdmin/pages/Units";
import BrandsPage from "./shopAdmin/pages/Brands";
import CategoriesPage from "./shopAdmin/pages/Categories";
import ProductLabelPage from "./shopAdmin/pages/ProductLabelPage";
import ProductVariantsPage from "./shopAdmin/pages/ProductVariantsPage";
import ProductBundlesPage from "./shopAdmin/pages/ProductBundlesPage";
import PosPage from "./shopAdmin/pages/PosPage";
import ActivityHistoryPage from "./shopAdmin/pages/ActivityHistoryPage";
import BundlesListPage from "./shopAdmin/pages/BundlesListPage";
import CreateBundlePage from "./shopAdmin/pages/CreateBundlePage";
import LabelsPage from "./shopAdmin/pages/LabelsPage";
import SalesOverviewPage from "./shopAdmin/pages/SalesOverviewPage";
import OrdersPage from "./shopAdmin/pages/OrdersPage";
import ReceiptsPage from "./shopAdmin/pages/ReceiptsPage";
import ReturnsPage from "./shopAdmin/pages/ReturnsPage";
import CreateReturnPage from "./shopAdmin/pages/CreateReturnPage";
import CashRegistersPage from "./shopAdmin/pages/CashRegistersPage";
import CashAuditLogPage from "./shopAdmin/pages/CashAuditLogPage";
import ExpensesPage from "./shopAdmin/pages/ExpensesPage";
import RecurringExpensesPage from "./shopAdmin/pages/RecurringExpensesPage";
import ExpenseBudgetsPage from "./shopAdmin/pages/ExpenseBudgetsPage";
import OwnerReimbursementsPage from "./shopAdmin/pages/OwnerReimbursementsPage";
import BankAccountsPage from "./shopAdmin/pages/BankAccountsPage";
import BankAuditLogPage from "./shopAdmin/pages/BankAuditLogPage";
import SalesFlowsPage from "./shopAdmin/pages/SalesFlowsPage";
import CustomerLedgerAuditPage from "./shopAdmin/pages/CustomerLedgerAuditPage";
import SettingsFeaturesPage from "./shopAdmin/pages/SettingsFeaturesPage";
import SettingsPage from "./shopAdmin/pages/SettingsPage";
import CustomersPage from "./shopAdmin/pages/CustomersPage";
import LogisticsPage from "./shopAdmin/pages/LogisticsPage";
import StocktakesPage from "./shopAdmin/pages/StocktakesPage";
import StocksHistoryPage from "./shopAdmin/pages/StocksHistoryPage";
import ProtectedRoute, { PublicRoute } from "./components/ProtectedRoute";
import { useAuth } from "./contexts/AuthContext";
import { usePermissions } from "./hooks/usePermissions";
import { NotFoundPage, ForbiddenPage } from "./components/ErrorPage";
import { ErrorBoundary } from "./components/ErrorBoundary";
import AttendanceClockCard from "./features/attendance/AttendanceClockCard";
import AttendanceScanPage from "./features/attendance/AttendanceScanPage";
import QrAttendanceDisplayPage from "./features/attendance/pages/QrAttendanceDisplayPage";
import QrAttendanceSettingsPage from "./features/attendance/pages/QrAttendanceSettingsPage";
import AttendanceOverviewPage from "./features/attendance/pages/AttendanceOverviewPage";
import DailyAttendancePage from "./features/attendance/pages/DailyAttendancePage";
import ShiftTemplatesPage from "./features/attendance/pages/ShiftTemplatesPage";
import ShiftRotaPage from "./features/attendance/pages/ShiftRotaPage";
import MyLeavePage from "./features/attendance/pages/MyLeavePage";
import LeaveOverviewPage from "./features/attendance/pages/LeaveOverviewPage";
import LeaveTypesPage from "./features/attendance/pages/LeaveTypesPage";
import AttendanceAuditPage from "./features/attendance/pages/AttendanceAuditPage";
import ReportsPage from "./shopAdmin/pages/ReportsPage";
import DashboardPage from "./shopAdmin/pages/DashboardPage";

// Placeholder for any page that hasn't been built yet. Once a real page
// exists (e.g. shopAdmin/pages/Dashboard.jsx), give it its own <Route>
// above the catch-all "*" route so it takes priority over this.
function Placeholder({ title }) {
  return (
    <div className="rounded-card border border-dashed border-charcoal/15 bg-ivory p-10 text-center">
      <p className="font-display text-lg font-semibold text-charcoal">{title}</p>
      <p className="mt-1 text-sm text-charcoal/50">This page hasn't been built yet.</p>
    </div>
  );
}

function LegacyDashboardRedirect() {
  const { user, role, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (role === "superadmin") return <Navigate to="/admin" replace />;
  if (!user.account_code) return <Navigate to="/login" replace />;

  // Convert old /dashboard paths to /v1
  const oldPath = location.pathname;
  const newPath = oldPath.replace(/^\/dashboard/, '/v1');
  return <Navigate to={`/${user.account_code}${newPath}${location.search}${location.hash}`} replace />;
}

function BranchHeadRestrictedPage({ children }) {
  const { user } = useAuth();
  return user?.is_branch_head ? <ForbiddenPage homeTo="/v1" /> : children;
}

function staffPermissionsForPath(path) {
  if (path === "/v1" || path === "/v1/profile") return null;

  // The POS page searches the shared product catalog; both permissions are
  // needed for the screen to load without an API-level 403.
  if (path === "/v1/sales/pos") return ["sales.pos.view", "products.view"];
  if (path === "/v1/sales/receipts" || /^\/v1\/sales\/receipts\/\d+$/.test(path)) return "sales.receipts.view";
  if (path === "/v1/sales" || path === "/v1/sales/orders") return "sales.view";
  if (path === "/v1/sales/returns" || /^\/v1\/sales\/returns\/\d+$/.test(path)) return "returns.view";
  if (/^\/v1\/sales\/returns\/create\/\d+$/.test(path)) return ["returns.create", "sales.view"];
  if (path === "/v1/cash-registers/audit-log") return "cash_registers.audit";
  if (path === "/v1/cash-registers" || /^\/v1\/cash-registers\/\d+$/.test(path)) return "cash_registers.view";
  if (path === "/v1/employees") return "employees.view";
  if (path === "/v1/employees/roles") return "employees.roles.view";
  if (path === "/v1/employees/branches") return "branches.view";
  if (path === "/v1/employees/attendance") return null;
  if (path === "/v1/attendance" || path === "/v1/attendance/daily") return "attendance.team.view";
  if (path === "/v1/attendance/shifts" || path === "/v1/attendance/shift-templates") return "attendance.shift.view";
  if (path === "/v1/attendance/qr-display") return "attendance.qr.display";
  if (path === "/v1/attendance/qr-settings") return "attendance.qr.manage";
  if (path === "/v1/attendance/leave/my") return "attendance.leave.request";
  if (path === "/v1/attendance/leave") return "attendance.leave.view";
  if (path === "/v1/attendance/leave/types") return "attendance.leave.types";
  if (path === "/v1/attendance/audit") return "attendance.audit.view";
  if (path === "/v1/attendance/reports") return "attendance.report.view";
  if (path === "/v1/customers" || path === "/v1/customers/groups") return "customers.view";
  if (path === "/v1/customers/ledger-audit") return "customers.audit";
  if (path === "/v1/inventory/warehouses") return "inventory.warehouses.view";
  if (path === "/v1/inventory/transfers") return "inventory.transfers.view";
  if (path === "/v1/inventory/stocktakes") return "inventory.stocktakes.view";
  if (path === "/v1/inventory/stock-history") return "inventory.activity.view";
  if (path === "/v1/suppliers") return "suppliers.view";
  if (path === "/v1/suppliers/purchases") return ["inventory.purchases.view", "inventory.warehouses.view", "branches.view", "products.view", "products.variants.view", "suppliers.view"];
  if (path === "/v1/expenses") return "expenses.view";
  if (path === "/v1/expenses/recurring") return "expenses.view";
  if (path === "/v1/expenses/budgets") return "expenses.view";
  if (path === "/v1/expenses/reimbursements") return "expenses.view";
  if (path === "/v1/expenses/bank-accounts") return "bank_accounts.view";
  if (path === "/v1/reports") return null;
  const reportFamilyPermission = {
    sales: "reports.sales.view", products: "reports.products.view", inventory: "reports.inventory.view",
    purchasing: "reports.purchasing.view", customers: "reports.customers.view", finance: "reports.finance.view",
    attendance: "attendance.report.view",
  };
  if (path.startsWith("/v1/reports/")) {
    const family = path.split("/")[3];
    return reportFamilyPermission[family] ?? undefined;
  }

  if (path === "/v1/products/create") return ["products.create", "products.view"];
  if (path === "/v1/bundles/create") return ["products.bundles.create", "products.view"];
  if (path === "/v1/bundles") return "products.bundles.view";
  if (path === "/v1/blueprints" || /^\/v1\/blueprints\/\d+$/.test(path)) return "products.view";

  if (path === "/v1/inventory/units") return "products.units.view";
  if (path === "/v1/inventory/scanner" || path === "/v1/inventory/labels" || path === "/v1/activity") {
    return "products.view";
  }

  if (/^\/v1\/products\/\d+\/edit$/.test(path)) return ["products.edit", "products.view"];
  if (/^\/v1\/products\/\d+\/variants$/.test(path)) return ["products.variants.view", "products.view"];
  if (/^\/v1\/products\/\d+\/bundles$/.test(path)) return ["products.bundles.view", "products.view"];
  if (/^\/v1\/products\/\d+\/label$/.test(path)) return "products.view";
  if (path === "/v1/products" || path === "/v1/products/categories") {
    return "products.view";
  }
  if (path === "/v1/products/brands") return "products.brands.view";
  if (/^\/v1\/products\/\d+$/.test(path)) return "products.view";

  // Staff must not gain access to a newly added route until its permission
  // requirement is explicitly mapped here.
  return undefined;
}

function StaffPermissionRouteGuard() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { accountCode } = useParams();
  const { pathname } = useLocation();
  const dashboardPath = accountCode ? pathname.slice(String(accountCode).length + 1) : pathname;

  // Shop owners and superadmins use their own layouts and permission model.
  if (user?.role !== "staff") return <Outlet />;

  if (dashboardPath === "/v1/inventory/transfers") {
    return can("inventory.transfers.view") || can("inventory.transfers.create")
      ? <Outlet />
      : <ForbiddenPage homeTo="/v1" />;
  }
  if (dashboardPath === "/v1/attendance/qr-settings") {
    return can("attendance.qr.manage") || can("attendance.qr.revoke")
      ? <Outlet />
      : <ForbiddenPage homeTo="/v1" />;
  }
  if (["/v1/attendance", "/v1/attendance/daily"].includes(dashboardPath)) {
    return can("attendance.team.view") || can("attendance.view")
      ? <Outlet />
      : <ForbiddenPage homeTo="/v1" />;
  }

  const permissions = staffPermissionsForPath(dashboardPath);
  if (permissions === null) return <Outlet />;
  const required = Array.isArray(permissions) ? permissions : [permissions];
  return required.length > 0 && required.every(can) ? <Outlet /> : <ForbiddenPage homeTo="/v1" />;
}

function AppShell({ sidebar, header, children }) {
  return (
    <div className="app-bg flex h-screen gap-2 overflow-hidden p-2 sm:gap-3 sm:p-3 lg:gap-4 lg:p-4">
      {sidebar}
      <div className="flex min-w-0 flex-1 flex-col gap-2 overflow-hidden sm:gap-3 lg:gap-4">
        {header}
        <main className="relative min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}

function ShopAdminLayout() {
  const { user, logout } = useAuth();
  const handleLogout = async () => { await logout(); };
  const shopName = user?.shop_owner?.shop_name || "Shop";

  return (
    <AppShell
      sidebar={
        <ShopAdminSidebar
          shopName={shopName}
          userName={user?.name || user?.username || "User"}
          userProfile={user}
          onLogout={handleLogout}
        />
      }
      header={
        <Header
          searchPlaceholder="Search products, orders, or anything…"
          user={{ name: user?.name || user?.username || "User", role: "Shop Owner" }}
          notifications={[]}
          onLogout={handleLogout}
        />
      }
    >
      <Outlet />
    </AppShell>
  );
}

function StaffLayout() {
  const { user, logout } = useAuth();
  const accountLabel = user?.is_branch_head ? "Branch Head" : "Staff";
  const handleLogout = async () => { await logout(); };

  return (
    <AppShell
      sidebar={
        <StaffSidebar
          userName={user?.name || user?.username || "Staff"}
          userProfile={user}
          onLogout={handleLogout}
        />
      }
      header={
        <Header
          searchPlaceholder="Search products, orders, or anything…"
          user={{ name: user?.name || user?.username || accountLabel, role: accountLabel }}
          notifications={[]}
          onLogout={handleLogout}
        />
      }
    >
      <StaffPermissionRouteGuard />
    </AppShell>
  );
}

function SuperAdminLayout() {
  const { user, logout } = useAuth();
  const handleLogout = async () => { await logout(); };

  return (
    <AppShell
      sidebar={
        <SuperAdminSidebar
          userName={user?.name || user?.username || "Admin"}
          userProfile={user}
          onLogout={handleLogout}
        />
      }
      header={
        <Header
          searchPlaceholder="Search shops, users…"
          user={{ name: user?.name || user?.username || "Admin", role: "Platform Admin" }}
          notifications={[]}
          onLogout={handleLogout}
        />
      }
    >
      <Outlet />
    </AppShell>
  );
}

function RoleBasedLayout() {
  const { role } = useAuth();

  if (role === "shop_owner") {
    return <ShopAdminLayout />;
  }

  if (role === "superadmin") {
    return <SuperAdminLayout />;
  }

  return <StaffLayout />;
}

function StaffAttendancePage() {
  const { user } = useAuth();
  return user?.role === "staff" || user?.is_branch_head
    ? <AttendanceClockCard />
    : <ForbiddenPage homeTo="/v1" />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
        {/* Auth pages — no sidebar/header */}
        <Route path="/login" element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        } />
        <Route path="/register" element={
          <PublicRoute>
            <Register />
          </PublicRoute>
        } />
        <Route path="/attendance/scan/:token" element={
          <ProtectedRoute><AttendanceScanPage /></ProtectedRoute>
        } />

        {/* Default route */}
        <Route path="/" element={<Navigate to="/login" replace />} />

        {/* Protected routes - dynamically choose layout based on role */}
        <Route path="/:accountCode/v1" element={
          <ProtectedRoute>
            <RoleBasedLayout />
          </ProtectedRoute>
        }>
          <Route index element={<DashboardPage />} />
          {/* Staff accessible routes */}
          <Route path="sales" element={<SalesOverviewPage />} />
          <Route path="sales/pos" element={<PosPage />} />
          <Route path="sales/orders" element={<OrdersPage />} />
          <Route path="sales/receipts" element={<ReceiptsPage />} />
          <Route path="sales/receipts/:id" element={<ReceiptsPage />} />
          <Route path="sales/returns" element={<ReturnsPage />} />
          <Route path="sales/returns/create/:saleId" element={<CreateReturnPage />} />
          <Route path="sales/returns/:id" element={<ReturnsPage />} />
          <Route path="cash-registers/audit-log" element={<CashAuditLogPage />} />
          <Route path="cash-registers" element={<CashRegistersPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/create" element={<AddProductPage />} />
          <Route path="products/:id" element={<ProductsDetailPage />} />
          <Route path="products/:id/edit" element={<AddProductPage />} />
          <Route path="products/categories" element={<CategoriesPage />} />
          <Route path="products/brands" element={<BrandsPage />} />
          <Route path="products/:id/label" element={<ProductLabelPage />} />
          <Route path="products/:id/variants" element={<ProductVariantsPage />} />
          <Route path="blueprints" element={<BlueprintListPage />} />
          <Route path="blueprints/create" element={<BlueprintWizard key="create" />} />
          <Route path="blueprints/:id" element={<BlueprintDetailPage />} />
          <Route path="blueprints/:id/edit" element={<BlueprintWizard key="edit" />} />
          <Route path="inventory/units" element={<UnitsPage />} />
          <Route path="inventory/warehouses" element={<LogisticsPage />} />
          <Route path="inventory/transfers" element={<LogisticsPage />} />
          <Route path="inventory/stocktakes" element={<StocktakesPage />} />
          <Route path="inventory/stock-history" element={<StocksHistoryPage />} />
          <Route path="inventory/scanner" element={<ScannerPage />} />
          <Route path="inventory/labels" element={<LabelsPage />} />
          <Route path="activity" element={<ActivityHistoryPage />} />
          <Route path="bundles" element={<BundlesListPage />} />
          <Route path="bundles/create" element={<CreateBundlePage />} />
          <Route path="products/:id/bundles" element={<ProductBundlesPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="customers/groups" element={<Placeholder title="Customer Groups" />} />
          <Route path="customers/ledger-audit" element={<CustomerLedgerAuditPage />} />
          <Route path="suppliers" element={<LogisticsPage />} />
          <Route path="suppliers/purchases" element={<LogisticsPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="expenses/recurring" element={<RecurringExpensesPage />} />
          <Route path="expenses/budgets" element={<ExpenseBudgetsPage />} />
          <Route path="expenses/reimbursements" element={<OwnerReimbursementsPage />} />
          <Route path="expenses/bank-accounts" element={<BankAccountsPage />} />
          <Route path="expenses/bank-audit" element={<BankAuditLogPage />} />
          <Route path="settings/sales-flows" element={<BranchHeadRestrictedPage><SalesFlowsPage /></BranchHeadRestrictedPage>} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="reports/:family" element={<ReportsPage />} />
          <Route path="reports/:family/:slug" element={<ReportsPage />} />
          {/* Staff routes below are guarded by their effective permissions. */}
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="employees/roles" element={<BranchHeadRestrictedPage><RolesPermissionsPage /></BranchHeadRestrictedPage>} />
          <Route path="employees/branches" element={<BranchHeadRestrictedPage><BranchesPage /></BranchHeadRestrictedPage>} />
          <Route path="employees/attendance" element={<StaffAttendancePage />} />
          <Route path="attendance" element={<AttendanceOverviewPage />} />
          <Route path="attendance/daily" element={<DailyAttendancePage />} />
          <Route path="attendance/shifts" element={<ShiftRotaPage />} />
          <Route path="attendance/shift-templates" element={<ShiftTemplatesPage />} />
          <Route path="attendance/qr-display" element={<QrAttendanceDisplayPage />} />
          <Route path="attendance/qr-settings" element={<QrAttendanceSettingsPage />} />
          <Route path="attendance/audit" element={<AttendanceAuditPage />} />
          <Route path="attendance/reports" element={<ReportsPage />} />
          <Route path="attendance/leave" element={<LeaveOverviewPage />} />
          <Route path="attendance/leave/my" element={<MyLeavePage />} />
          <Route path="attendance/leave/types" element={<LeaveTypesPage />} />
          {/* Profile Route */}
          <Route path="profile" element={<ProfilePage />} />
          {/* Subscription & Billing */}
          <Route path="subscription" element={<BranchHeadRestrictedPage><SubscriptionPage /></BranchHeadRestrictedPage>} />
          {/* Settings (Shop Owner only) */}
          <Route path="settings" element={<BranchHeadRestrictedPage><SettingsPage /></BranchHeadRestrictedPage>} />
          <Route path="settings/shop-profile" element={<BranchHeadRestrictedPage><ProfilePage /></BranchHeadRestrictedPage>} />
          <Route path="settings/features" element={<BranchHeadRestrictedPage><SettingsFeaturesPage /></BranchHeadRestrictedPage>} />
          <Route path="settings/users-permissions" element={<BranchHeadRestrictedPage><RolesPermissionsPage /></BranchHeadRestrictedPage>} />
          {/* Pilot routes */}
          <Route path="pilot/insights" element={<Placeholder title="Pilot Insights" />} />
          <Route path="pilot/recommendations" element={<Placeholder title="Recommendations" />} />
          <Route path="pilot/ask" element={<Placeholder title="Ask Pilot" />} />
          <Route path="forbidden" element={<ForbiddenPage homeTo="/v1" />} />
          <Route path="*" element={<NotFoundPage homeTo="/v1" />} />
        </Route>

        {/* Keep old saved links working while canonical URLs include the account ID. */}
        <Route path="/dashboard" element={<LegacyDashboardRedirect />} />
        <Route path="/dashboard/*" element={<LegacyDashboardRedirect />} />

        {/* SuperAdmin — platform-level, /admin/* */}
        <Route path="/admin" element={
          <ProtectedRoute requiredRole="superadmin">
            <SuperAdminLayout />
          </ProtectedRoute>
        }>
          <Route index element={<Placeholder title="SuperAdmin Dashboard" />} />
          {/* Replace with real pages as they're built, e.g.: */}
          {/* <Route path="dashboard" element={<SuperAdminDashboard />} /> */}
          {/* <Route path="users" element={<Users />} /> */}
          <Route path="dashboard" element={<Placeholder title="SuperAdmin Dashboard" />} />
          <Route path="shops" element={<ShopsPage />} />
          <Route path="shops/suspended" element={<Navigate to="/admin/shops?status=suspended" replace />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="users/shop-admins" element={<Navigate to="/admin/users?type=shop_owner" replace />} />
          <Route path="users/system" element={<Navigate to="/admin/users?type=staff" replace />} />
          <Route path="modules" element={<ModulesPage />} />
          <Route path="plans" element={<PlansPage />} />
          <Route path="subscriptions" element={<SubscriptionsPage />} />
          <Route path="payments" element={<PaymentsQueuePage />} />
          <Route path="forbidden" element={<ForbiddenPage homeTo="/admin" />} />
          <Route path="*" element={<NotFoundPage homeTo="/admin" />} />
        </Route>

        {/* Global catch-all - 404 for non-protected routes */}
        <Route path="*" element={<NotFoundPage homeTo="/login" />} />
      </Routes>
    </BrowserRouter>
    </ErrorBoundary>
  );
}
