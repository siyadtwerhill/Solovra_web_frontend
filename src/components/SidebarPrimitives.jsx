import { useState } from "react";
import { NavLink } from "react-router-dom";
import { ChevronDown } from "lucide-react";

// Shared building blocks for any role's sidebar. A sidebar is just
// NAV_SECTIONS (data) + these two renderers — see ShopAdminSidebar.jsx
// and SuperAdminSidebar.jsx for how the data differs per role while the
// rendering and interaction stay identical.

export function NavGroup({ item, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const Icon = item.icon;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 rounded-field px-3 py-2.5 text-sm font-medium text-charcoal/70 transition-colors hover:bg-warmcream hover:text-charcoal"
        aria-expanded={open}
      >
        <Icon className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.75} />
        <span className="flex-1 text-left">{item.label}</span>
        <ChevronDown
          className={`h-4 w-4 flex-shrink-0 text-charcoal/40 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="mt-1 space-y-0.5 border-l border-charcoal/10 pl-[calc(0.75rem+18px+0.75rem-1px)]">
          {item.children.map((child) => (
            <NavLink
              key={child.to}
              to={child.to}
              className={({ isActive }) =>
                `block rounded-field px-3 py-2 text-sm transition-colors ${
                  isActive ? "font-medium text-olive" : "text-charcoal/60 hover:text-charcoal"
                }`
              }
            >
              {child.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  );
}

export function NavLeaf({ item }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-field px-3 py-2.5 text-sm font-medium transition-colors ${
          isActive ? "bg-softlime/40 text-charcoal" : "text-charcoal/70 hover:bg-warmcream hover:text-charcoal"
        }`
      }
    >
      <Icon className="h-[18px] w-[18px] flex-shrink-0" strokeWidth={1.75} />
      <span>{item.label}</span>
    </NavLink>
  );
}

// Shared sidebar shell: logo lockup + scrollable nav + profile/logout
// footer. Both role sidebars render this with their own NAV_SECTIONS.
export function SidebarShell({ logo, brandLabel, subLabel, navSections, userName, userProfile, onLogout }) {
  return (
    <aside className="flex h-screen w-64 flex-shrink-0 flex-col border-r border-charcoal/10 bg-ivory">
      <div className="flex items-center gap-1 px-5 py-5">
        <img src={logo} alt="" className="h-12 w-[60px] object-contain" />
        <div className="leading-tight">
          <span className="font-display block text-base font-semibold tracking-tight text-charcoal">
            {brandLabel}
          </span>
          {subLabel && <span className="block text-xs text-charcoal/50">{subLabel}</span>}
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 scrollbar-hide">
        {navSections.map((section, i) => (
          <div
            key={i}
            className={
              section.isHighlighted
                ? "space-y-1 rounded-card border border-softlime/50 bg-softlime/10 p-2"
                : "space-y-1"
            }
          >
            {section.items.map((item) =>
              item.children ? <NavGroup key={item.id} item={item} /> : <NavLeaf key={item.id} item={item} />
            )}
          </div>
        ))}
      </nav>

      <div className="border-t border-charcoal/10 px-3 py-3">
        <div className="flex items-center gap-3 rounded-field px-2 py-2">
          {userProfile?.profile_photo ? (
            <img 
              src={userProfile.profile_photo} 
              alt={userName} 
              className="h-8 w-8 flex-shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-olive/15 text-sm font-semibold text-olive">
              {userName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <span className="block truncate text-sm font-medium text-charcoal">{userName}</span>
            {userProfile?.email && (
              <span className="block truncate text-xs text-charcoal/50">{userProfile.email}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="mt-1 flex w-full items-center gap-3 rounded-field px-3 py-2.5 text-sm font-medium text-charcoal/60 transition-colors hover:bg-coral/10 hover:text-coral"
        >
          {/* LogOut icon passed by consumer would add a second import path;
              inlined here to keep this shell icon-library agnostic except
              for NavGroup/NavLeaf which already depend on lucide-react. */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          Log out
        </button>
      </div>
    </aside>
  );
}