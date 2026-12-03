import IconRail from "../../components/IconRail";
import { usePermissions } from "../../hooks/usePermissions";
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
  BarChart3,
  CreditCard,
  Clock,
  CalendarDays,
} from "lucide-react";

// Icon-only rail: Employees now uses UserCog so it no longer shares
// the Users icon with Customers.

// Staff-focused navigation - only shows operational items relevant to staff
const RAW_NAV_SECTIONS = [
  {
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard, to: "/v1" }],
  },
  {
    items: [
      {
        id: "sales", label: "Sales", icon: ShoppingCart,
        children: [
          { label: "POS", to: "/v1/sales/pos", permissions: ["sales.pos.view", "products.view"] },
          { label: "Orders", to: "/v1/sales/orders", permission: "sales.view" },
          { label: "Receipts", to: "/v1/sales/receipts", permission: "sales.receipts.view" },
          { label: "Returns", to: "/v1/sales/returns", permission: "returns.view", feature: "returns" },
          { label: "Overview", to: "/v1/sales", permission: "sales.view" },
        ],
      },
      {
        id: "cash_registers", label: "Cash Registers", icon: CreditCard, feature: "cash_register",
        children: [
          { label: "My Register", to: "/v1/cash-registers", permission: "cash_registers.view" },
          { label: "Audit Log", to: "/v1/cash-registers/audit-log", permission: "cash_registers.audit" },
        ],
      },
      {
        id: "products", label: "Products", icon: Package,
        children: [
          { label: "All Products", to: "/v1/products", permission: "products.view" },
          { label: "Categories", to: "/v1/products/categories", permission: "products.view" },
          { label: "Brands", to: "/v1/products/brands", permission: "products.brands.view" },
          { label: "Units", to: "/v1/inventory/units", permission: "products.units.view" },
          { label: "Labels", to: "/v1/inventory/labels", permission: "products.view" },
        ],
      },
      {
        id: "employees", label: "Employees", icon: UserCog,
        children: [
          { label: "Team", to: "/v1/employees", permission: "employees.view" },
        ],
      },
      {
        id: "attendance", label: "Attendance", icon: Clock,
        children: [
          { label: "My clock in / out", to: "/v1/employees/attendance" },
          { label: "Overview", to: "/v1/attendance", anyPermissions: ["attendance.team.view", "attendance.view"] },
          { label: "Daily", to: "/v1/attendance/daily", anyPermissions: ["attendance.team.view", "attendance.view"] },
          { label: "QR display", to: "/v1/attendance/qr-display", permission: "attendance.qr.display" },
          { label: "QR settings & revoke", to: "/v1/attendance/qr-settings", anyPermissions: ["attendance.qr.manage", "attendance.qr.revoke"] },
          { label: "Shifts", to: "/v1/attendance/shifts", permission: "attendance.shift.view" },
          { label: "Shift templates", to: "/v1/attendance/shift-templates", permission: "attendance.shift.view" },
          { label: "Audit log", to: "/v1/attendance/audit", permission: "attendance.audit.view" },
        ],
      },
      {
        id: "leave", label: "Leave", icon: CalendarDays,
        children: [
          { label: "My leave", to: "/v1/attendance/leave/my", permission: "attendance.leave.request" },
          { label: "Leave overview", to: "/v1/attendance/leave", permission: "attendance.leave.view" },
          { label: "Leave types", to: "/v1/attendance/leave/types", permission: "attendance.leave.types" },
        ],
      },
      {
        id: "inventory", label: "Inventory", icon: Boxes,
        children: [
          { label: "Warehouses", to: "/v1/inventory/warehouses", permission: "inventory.warehouses.view", requiresLogistics: true },
          { label: "Stock Transfers", to: "/v1/inventory/transfers", anyPermissions: ["inventory.transfers.view", "inventory.transfers.create"], requiresLogistics: true },
          { label: "Stock Counts", to: "/v1/inventory/stocktakes", permission: "inventory.stocktakes.view" },
          { label: "Stock History", to: "/v1/inventory/stock-history", permission: "inventory.activity.view" },
        ],
      },
      {
        id: "suppliers", label: "Suppliers", icon: Truck,
        children: [
          { label: "All Suppliers", to: "/v1/suppliers", permission: "suppliers.view" },
          { label: "Purchases", to: "/v1/suppliers/purchases", permissions: ["inventory.purchases.view", "inventory.warehouses.view", "branches.view", "products.view", "products.variants.view", "suppliers.view"], requiresLogistics: true },
        ],
      },
      {
        id: "customers", label: "Customers", icon: Users,
        children: [
          { label: "All Customers", to: "/v1/customers", permission: "customers.view" },
        ],
      },
      {
        id: "reports", label: "Reports", icon: BarChart3,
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
      { id: "expenses", label: "Expenses", icon: Receipt, to: "/v1/expenses", permission: "expenses.view" },
    ],
  },
];

const BRANCH_HEAD_NAV_SECTIONS = [
  {
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard, to: "/v1" }],
  },
  {
    items: [
      {
        id: "sales", label: "Sales", icon: ShoppingCart,
        children: [
          { label: "POS", to: "/v1/sales/pos", permissions: ["sales.pos.view", "products.view"] },
          { label: "Orders", to: "/v1/sales/orders", permission: "sales.view" },
          { label: "Receipts", to: "/v1/sales/receipts", permission: "sales.receipts.view" },
          { label: "Returns", to: "/v1/sales/returns", permission: "returns.view", feature: "returns" },
          { label: "Overview", to: "/v1/sales", permission: "sales.view" },
        ],
      },
      {
        id: "cash_registers", label: "Cash Registers", icon: CreditCard, feature: "cash_register",
        children: [
          { label: "My Register", to: "/v1/cash-registers", permission: "cash_registers.view" },
          { label: "Audit Log", to: "/v1/cash-registers/audit-log", permission: "cash_registers.audit" },
        ],
      },
      {
        id: "products", label: "Products", icon: Package,
        children: [
          { label: "Shared catalog", to: "/v1/products", permission: "products.view" },
          { label: "Categories", to: "/v1/products/categories", permission: "products.view" },
          { label: "Brands", to: "/v1/products/brands", permission: "products.brands.view" },
          { label: "Units", to: "/v1/inventory/units", permission: "products.units.view" },
          { label: "Labels", to: "/v1/inventory/labels", permission: "products.view" },
        ],
      },
      {
        id: "employees", label: "Employees", icon: UserCog,
        children: [
          { label: "Branch team", to: "/v1/employees", permission: "employees.view" },
        ],
      },
      {
        id: "attendance", label: "Attendance", icon: Clock,
        children: [
          { label: "My clock in / out", to: "/v1/employees/attendance" },
          { label: "Overview", to: "/v1/attendance", anyPermissions: ["attendance.team.view", "attendance.view"] },
          { label: "Daily", to: "/v1/attendance/daily", anyPermissions: ["attendance.team.view", "attendance.view"] },
          { label: "Shift rota", to: "/v1/attendance/shifts", permission: "attendance.shift.view" },
          { label: "Shift templates", to: "/v1/attendance/shift-templates", permission: "attendance.shift.view" },
          { label: "QR display", to: "/v1/attendance/qr-display", permission: "attendance.qr.display" },
          { label: "QR settings & revoke", to: "/v1/attendance/qr-settings", anyPermissions: ["attendance.qr.manage", "attendance.qr.revoke"] },
          { label: "Audit log", to: "/v1/attendance/audit", permission: "attendance.audit.view" },
        ],
      },
      {
        id: "leave", label: "Leave", icon: CalendarDays,
        children: [
          { label: "My leave", to: "/v1/attendance/leave/my", permission: "attendance.leave.request" },
          { label: "Leave overview", to: "/v1/attendance/leave", permission: "attendance.leave.view" },
          { label: "Leave types", to: "/v1/attendance/leave/types", permission: "attendance.leave.types" },
        ],
      },
      {
        id: "inventory", label: "Inventory", icon: Boxes,
        children: [
          { label: "Warehouses", to: "/v1/inventory/warehouses", permission: "inventory.warehouses.view", requiresLogistics: true },
          { label: "Stock Transfers", to: "/v1/inventory/transfers", anyPermissions: ["inventory.transfers.view", "inventory.transfers.create"], requiresLogistics: true },
          { label: "Stock Counts", to: "/v1/inventory/stocktakes", permission: "inventory.stocktakes.view" },
          { label: "Stock History", to: "/v1/inventory/stock-history", permission: "inventory.activity.view" },
        ],
      },
      {
        id: "customers", label: "Customers", icon: Users,
        children: [
          { label: "All Customers", to: "/v1/customers", permission: "customers.view" },
        ],
      },
      {
        id: "reports", label: "Reports", icon: BarChart3,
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
];

function filterNav(sections, { can, isUnrestricted, logisticsEnabled, features }) {
  const itemAllowed = (item) => {
    const required = item.permissions ?? (item.permission ? [item.permission] : []);
    const anyRequired = item.anyPermissions ?? [];
    return (item.requiresLogistics !== true || logisticsEnabled)
      && (!item.feature || features[item.feature] === true)
      && (required.length === 0 || isUnrestricted || required.every(can))
      && (anyRequired.length === 0 || isUnrestricted || anyRequired.some(can));
  };

  return sections
    .map((section) => {
      const items = section.items
        .filter((item) => {
          // Parent-level feature gate: hide the whole group if the feature is off
          if (item.feature && features[item.feature] !== true) return false;
          if (item.children) {
            return isUnrestricted || item.children.some(itemAllowed);
          }
          return itemAllowed(item);
        })
        .map((item) => {
          if (!item.children) return item;
          return { ...item, children: item.children.filter(itemAllowed) };
        })
        .filter((item) => !item.children || item.children.length > 0);

      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}

export default function StaffSidebar({ userName = "Staff", userProfile, onLogout }) {
  const { can, isUnrestricted, isBranchHead, user } = usePermissions();
  const { features } = useFeatures();

  const branchName = user?.branch?.name || user?.staff?.branch?.name;
  const shopName = `${branchName || "Branch unassigned"} · ${isBranchHead ? "Branch Head" : "Staff"}`;

  const navSections = filterNav(
    isBranchHead ? BRANCH_HEAD_NAV_SECTIONS : RAW_NAV_SECTIONS,
    { can, isUnrestricted, logisticsEnabled: user?.inventory_logistics_enabled === true, features },
  );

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
