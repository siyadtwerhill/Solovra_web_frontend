import IconRail from "../../components/IconRail";
import { usePermissions } from "../../hooks/usePermissions";
import { useAuth } from "../../contexts/AuthContext";
import { useFeatures } from "../../hooks/useFeatures";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Users,
  UserCog,
  Truck,
  Receipt,
  CreditCard,
  BarChart3,
  Sparkles,
  Settings,
  Layers3,
  LayoutTemplate,
  Clock,
  CalendarDays,
  Landmark,
} from "lucide-react";

// Icon-only rail: every top-level item needs its own icon.
// "Product Types" used Sparkles, which is also Pilot's icon, so it now uses LayoutTemplate.
const RAW_NAV_SECTIONS = [
  {
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard, to: "/v1" }],
  },
  {
    items: [
      {
        id: "sales", label: "Sales", icon: ShoppingCart, permission: "sales.",
        children: [
          { label: "Overview", to: "/v1/sales", permission: "sales.view" },
          { label: "Orders", to: "/v1/sales/orders", permission: "sales.view" },
          { label: "Receipts", to: "/v1/sales/receipts", permission: "sales.receipts.view" },
          { label: "Returns", to: "/v1/sales/returns", permission: "returns.view", feature: "returns" },
          { label: "POS", to: "/v1/sales/pos", permission: "sales.pos.view" },
          { label: "Sales Flows", to: "/v1/settings/sales-flows", permission: "sales.view", ownerOnly: true },
        ],
      },
      {
        id: "cash_registers", label: "Cash Registers", icon: CreditCard, permission: "cash_registers.", feature: "cash_register",
        children: [
          { label: "All Registers", to: "/v1/cash-registers", permission: "cash_registers.view" },
          { label: "Audit Log", to: "/v1/cash-registers/audit-log", permission: "cash_registers.audit" },
        ],
      },
      {
        id: "products", label: "Products", icon: Package, permission: "products.",
        children: [
          { label: "All Products", to: "/v1/products", permission: "products.view" },
          { label: "Add Product", to: "/v1/products/create", permission: "products.create" },
          { label: "Categories", to: "/v1/products/categories", permission: "products.view" },
          { label: "Brands", to: "/v1/products/brands", permission: "products.brands.view" },
          { label: "Units", to: "/v1/inventory/units", permission: "products.units.view" },
          { label: "Labels", to: "/v1/inventory/labels", permission: "products.view" },
        ],
      },
      {
        id: "bundles", label: "Bundles", icon: Layers3, permission: "products.",
        children: [
          { label: "All Bundles", to: "/v1/bundles", permission: "products.bundles.view" },
          { label: "Create Bundle", to: "/v1/bundles/create", permission: "products.bundles.create" },
        ],
      },
      {
        id: "inventory", label: "Inventory", icon: Boxes, permission: "inventory.",
        children: [
          { label: "Warehouses", to: "/v1/inventory/warehouses", permission: "inventory.warehouses.view", requiresLogistics: true },
          { label: "Stock Transfers", to: "/v1/inventory/transfers", anyPermissions: ["inventory.transfers.view", "inventory.transfers.create"], requiresLogistics: true },
          { label: "Stock Counts", to: "/v1/inventory/stocktakes", permission: "inventory.stocktakes.view" },
          { label: "Stock History", to: "/v1/inventory/stock-history", permission: "inventory.activity.view" },
        ],
      },
      {
        id: "blueprints", label: "Product Types", icon: LayoutTemplate, permission: "products.",
        children: [
          { label: "All Types", to: "/v1/blueprints", permission: "products.view" },
          { label: "Create Type", to: "/v1/blueprints/create", permission: "products.create" },
        ],
      },
      {
        id: "customers", label: "Customers", icon: Users, permission: "customers.",
        children: [
          { label: "All Customers", to: "/v1/customers", permission: "customers.view" },
          { label: "Customer Groups", to: "/v1/customers/groups", permission: "customers.view" },
          { label: "Ledger Audit", to: "/v1/customers/ledger-audit", permission: "customers.audit" },
        ],
      },
      {
        id: "suppliers", label: "Suppliers", icon: Truck, permission: "suppliers.",
        children: [
          { label: "All Suppliers", to: "/v1/suppliers", permission: "suppliers.view", requiresLogistics: true },
          { label: "Purchases", to: "/v1/suppliers/purchases", permission: ["inventory.purchases.view", "inventory.warehouses.view", "branches.view", "products.view", "products.variants.view", "suppliers.view"], requiresLogistics: true },
        ],
      },
      {
        id: "employees", label: "Employees", icon: UserCog, permission: "employees.",
        children: [
          { label: "All Employees", to: "/v1/employees", permission: "employees.view" },
          { label: "Branches", to: "/v1/employees/branches", permission: "branches.view" },
        ],
      },
      {
        id: "attendance", label: "Attendance", icon: Clock, permission: "attendance.",
        children: [
          { label: "Overview", to: "/v1/attendance", permission: "attendance.team.view" },
          { label: "Daily", to: "/v1/attendance/daily", permission: "attendance.team.view" },
          { label: "Shift rota", to: "/v1/attendance/shifts", permission: "attendance.shift.view" },
          { label: "Shift templates", to: "/v1/attendance/shift-templates", permission: "attendance.shift.view" },
          { label: "QR display", to: "/v1/attendance/qr-display", permission: "attendance.qr.display" },
          { label: "QR settings", to: "/v1/attendance/qr-settings", permission: "attendance.qr.manage" },
          { label: "Audit log", to: "/v1/attendance/audit", permission: "attendance.audit.view" },
        ],
      },
      {
        id: "leave", label: "Leave", icon: CalendarDays, permission: "attendance.leave.",
        children: [
          { label: "Leave overview", to: "/v1/attendance/leave", permission: "attendance.leave.view" },
          { label: "Leave types", to: "/v1/attendance/leave/types", permission: "attendance.leave.types" },
        ],
      },
      {
        id: "expenses", label: "Expenses", icon: Receipt, permission: "expenses.",
        children: [
          { label: "All Expenses", to: "/v1/expenses", permission: "expenses.view" },
          { label: "Recurring", to: "/v1/expenses/recurring", permission: "expenses.view" },
          { label: "Budgets", to: "/v1/expenses/budgets", permission: "expenses.view" },
          { label: "Reimbursements", to: "/v1/expenses/reimbursements", permission: "expenses.view" },
        ],
      },
      {
        id: "banking", label: "Bank Accounts", icon: Landmark, permission: "bank_accounts.view",
        children: [
          { label: "Accounts", to: "/v1/expenses/bank-accounts", permission: "bank_accounts.view" },
          { label: "Audit log", to: "/v1/expenses/bank-audit", ownerOnly: true },
        ],
      },
      {
        id: "reports", label: "Reports", icon: BarChart3, permission: "reports.",
        children: [
          { label: "Sales", to: "/v1/reports/sales", permission: "reports.sales.view" },
          { label: "Products", to: "/v1/reports/products", permission: "reports.products.view" },
          { label: "Inventory", to: "/v1/reports/inventory", permission: "reports.inventory.view" },
          { label: "Purchasing", to: "/v1/reports/purchasing", permission: "reports.purchasing.view" },
          { label: "Customers", to: "/v1/reports/customers", permission: "reports.customers.view" },
          { label: "Finance", to: "/v1/reports/finance", permission: "reports.finance.view" },
          { label: "Attendance", to: "/v1/reports/attendance", permission: "attendance.report.view" },
        ],
      },
    ],
  },
  {
    isHighlighted: true,
    items: [
      {
        id: "pilot", label: "Pilot", icon: Sparkles, permission: "pilot.",
        children: [
          { label: "Insights", to: "/v1/pilot/insights", permission: "pilot.insights" },
          { label: "Recommendations", to: "/v1/pilot/recommendations", permission: "pilot.recommendations" },
          { label: "Ask Pilot", to: "/v1/pilot/ask", permission: "pilot.ask" },
        ],
      },
    ],
  },
  {
    items: [
      {
        id: "settings", label: "Settings", icon: Settings, ownerOnly: true,
        children: [
          { label: "General", to: "/v1/settings" },
          { label: "Shop Profile", to: "/v1/profile" },
          { label: "Roles & Permissions", to: "/v1/employees/roles", permission: "employees.roles.view" },
          { label: "Subscription & Billing", to: "/v1/subscription" },
          { label: "Features", to: "/v1/settings/features" },
        ],
      },
    ],
  },
];

function filterNav(sections, { can, isUnrestricted, isOwner, logisticsEnabled, features }) {
  const allowed = (item) => (item.requiresLogistics !== true || logisticsEnabled)
    && (!item.ownerOnly || isOwner)
    && (!item.feature || features[item.feature] === true)
    && (!item.permission || isUnrestricted || (Array.isArray(item.permission) ? item.permission.every(can) : can(item.permission)))
    && (!item.anyPermissions || isUnrestricted || item.anyPermissions.some(can));
  return sections
    .map((section) => {
      const items = section.items
        .filter((item) => {
          if (item.ownerOnly) return isOwner;
          // Parent-level feature gate: hide the whole group if the feature is off
          if (item.feature && features[item.feature] !== true) return false;
          if (item.children) {
            return isUnrestricted || item.children.some(allowed);
          }
          return allowed(item);
        })
        .map((item) => {
          if (!item.children) return item;
          return { ...item, children: item.children.filter(allowed) };
        })
        .filter((item) => !item.children || item.children.length > 0);

      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}

export default function ShopAdminSidebar({ shopName = "Shop", userName = "User", userProfile, onLogout }) {
  const { can, isUnrestricted } = usePermissions();
  const { user } = useAuth();
  const { features } = useFeatures();
  const isOwner = isUnrestricted;
  const navSections = filterNav(RAW_NAV_SECTIONS, {
    can,
    isUnrestricted,
    isOwner,
    logisticsEnabled: user?.inventory_logistics_enabled === true,
    features,
  });

  return (
    <IconRail
      brandLabel="Solvera Retail"
      subLabel={shopName}
      navSections={navSections}
      userName={userName}
      userProfile={userProfile}
      profilePath="/v1/profile"
      onLogout={onLogout}
    />
  );
}
