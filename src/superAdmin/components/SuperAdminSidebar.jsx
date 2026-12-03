import IconRail from "../../components/IconRail";
import {
  LayoutDashboard,
  Store,
  Users,
  CreditCard,
  BarChart3,
  LifeBuoy,
  Settings,
  ScrollText,
} from "lucide-react";

const NAV_SECTIONS = [
  {
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard, to: "/admin/dashboard" }],
  },
  {
    items: [
      { id: "shops", label: "Shops", icon: Store, to: "/admin/shops" },
      { id: "users", label: "Users", icon: Users, to: "/admin/users" },
      {
        id: "subscriptions",
        label: "Subscriptions",
        icon: CreditCard,
        children: [
          { label: "All Subscriptions", to: "/admin/subscriptions" },
          { label: "Payments Queue", to: "/admin/payments" },
          { label: "Plans", to: "/admin/plans" },
          { label: "Modules", to: "/admin/modules" },
        ],
      },
      {
        id: "platform-analytics",
        label: "Platform Analytics",
        icon: BarChart3,
        children: [
          { label: "Revenue", to: "/admin/analytics/revenue" },
          { label: "Shops Growth", to: "/admin/analytics/shops-growth" },
          { label: "User Growth", to: "/admin/analytics/user-growth" },
          { label: "Usage Analytics", to: "/admin/analytics/usage" },
        ],
      },
      {
        id: "support",
        label: "Support",
        icon: LifeBuoy,
        children: [
          { label: "Tickets", to: "/admin/support/tickets" },
          { label: "Announcements", to: "/admin/support/announcements" },
        ],
      },
    ],
  },
  {
    items: [
      {
        id: "system-settings",
        label: "System Settings",
        icon: Settings,
        children: [
          { label: "General", to: "/admin/settings/general" },
          { label: "Roles & Permissions", to: "/admin/settings/roles-permissions" },
          { label: "Notifications", to: "/admin/settings/notifications" },
          { label: "System Configuration", to: "/admin/settings/system-configuration" },
        ],
      },
      { id: "activity-logs", label: "Activity Logs", icon: ScrollText, to: "/admin/activity-logs" },
    ],
  },
];

export default function SuperAdminSidebar({ userName = "Admin", userProfile, onLogout }) {
  return (
    <IconRail
      brandLabel="Solvera Retail"
      subLabel="Platform Admin"
      navSections={NAV_SECTIONS}
      userName={userName}
      userProfile={userProfile}
      onLogout={onLogout}
    />
  );
}