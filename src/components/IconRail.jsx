import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, ChevronsLeft, ChevronsRight, LogOut } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import brandMark from "../assets/solvera-mark.png";

// Shared sidebar for every role (shop owner, staff, superadmin).
// Each role passes its own navSections (data). Two modes, switched with the
// button at the bottom and remembered in this browser:
//   - collapsed: 60px icon rail; groups open a flyout beside the rail
//   - expanded: 248px sidebar with labels; groups open inline
//
// Styling comes from index.css: .glass, .rail, .rail-item, .flyout.

const STORAGE_KEY = "sp-sidebar";

function initialExpanded() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return saved === "expanded";
  } catch {
    /* storage unavailable, fall through to the default */
  }
  // First visit: expanded on wide screens, collapsed on tablets.
  return typeof window !== "undefined" && window.innerWidth >= 1280;
}

function accountDashboardPath(path, accountCode) {
  return accountCode && path.startsWith("/v1") ? `/${accountCode}${path}` : path;
}

function stripAccountCode(pathname, accountCode) {
  return accountCode && pathname.startsWith(`/${accountCode}/v1`)
    ? pathname.slice(String(accountCode).length + 1)
    : pathname;
}

const pathMatches = (path, to) => path === to || path.startsWith(`${to}/`);

/* ---------- Style helpers ---------- */

// Parent / top-level row (expanded mode). state: "idle" | "open" | "active"
const rowClass = (state) =>
  `group relative flex h-11 w-full items-center gap-3 rounded-2xl px-2 text-[13.5px] transition-colors ${
    state === "active"
      ? "bg-softlime font-bold text-charcoal before:absolute before:-left-1.5 before:top-1/2 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-olive"
      : state === "open"
        ? "bg-softlime/60 font-semibold text-charcoal"
        : "font-semibold text-charcoal/70 hover:bg-charcoal/5 hover:text-charcoal"
  }`;

// Icon sits in a small rounded tile that fills with the brand color when active.
function IconTile({ icon: Icon, state }) {
  const tone =
    state === "active"
      ? "bg-olive text-ivory shadow-sm"
      : state === "open"
        ? "bg-olive/15 text-olive"
        : "bg-charcoal/[0.05] text-charcoal/60 group-hover:bg-olive/15 group-hover:text-olive";
  return (
    <span className={`grid h-8 w-8 flex-none place-items-center rounded-xl transition-colors ${tone}`}>
      <Icon size={17} strokeWidth={1.75} />
    </span>
  );
}

// Child link under a parent (expanded mode): dot marker on the tree line.
const childClass = (isActive) =>
  `relative block truncate rounded-xl px-3 py-2 text-[13px] transition-colors before:absolute before:-left-[19.5px] before:top-1/2 before:h-1.5 before:w-1.5 before:-translate-y-1/2 before:rounded-full before:transition-all ${
    isActive
      ? "bg-softlime font-bold text-olive-dark before:bg-olive before:ring-4 before:ring-olive/20"
      : "font-medium text-charcoal/60 before:bg-charcoal/25 hover:bg-charcoal/5 hover:text-charcoal hover:before:bg-olive"
  }`;

// Child link inside the collapsed-mode flyout.
const flyChildClass = (isActive) =>
  `relative block truncate rounded-xl py-2 pl-8 pr-3 text-[13px] transition-colors before:absolute before:left-3.5 before:top-1/2 before:h-1.5 before:w-1.5 before:-translate-y-1/2 before:rounded-full ${
    isActive
      ? "bg-softlime font-bold text-olive-dark before:bg-olive before:ring-4 before:ring-olive/20"
      : "font-medium text-charcoal/65 before:bg-charcoal/25 hover:bg-charcoal/5 hover:text-charcoal hover:before:bg-olive"
  }`;

export default function IconRail({
  brandLabel = "Solvera Retail",
  subLabel,
  logo = brandMark, // pass another image to override; pass null for a monogram circle
  navSections,
  userName = "User",
  userProfile,
  profilePath, // e.g. "/v1/profile"; omit for roles without a profile page
  onLogout,
}) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const accountCode = user?.account_code;
  const currentPath = stripAccountCode(pathname, accountCode);

  const [expanded, setExpanded] = useState(initialExpanded);
  const [openGroup, setOpenGroup] = useState(null); // expanded mode: null = follow route, false = none, id = that group
  const [menu, setMenu] = useState(null); // { id, top, left } | null (flyouts and account menu)
  const asideRef = useRef(null);
  const flyRef = useRef(null);
  const triggerRef = useRef(null);
  const isOpen = menu !== null;

  const close = useCallback(() => setMenu(null), []);

  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    close();
    try {
      localStorage.setItem(STORAGE_KEY, next ? "expanded" : "collapsed");
    } catch {
      /* storage unavailable, preference lasts for this session only */
    }
  };

  // Close the flyout whenever the route changes.
  useEffect(() => {
    close();
  }, [pathname, close]);

  // Close on outside press, Escape, or resize.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      if (flyRef.current?.contains(event.target) || asideRef.current?.contains(event.target)) return;
      close();
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      close();
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", close);
    };
  }, [isOpen, close]);

  // Keep the flyout inside the viewport once its real height is known.
  useLayoutEffect(() => {
    const el = flyRef.current;
    if (!menu || !el) return;
    const maxTop = window.innerHeight - el.offsetHeight - 12;
    el.style.top = `${Math.max(12, Math.min(menu.top, maxTop))}px`;
  }, [menu]);

  const toggleMenu = (id) => (event) => {
    if (menu?.id === id) {
      close();
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    triggerRef.current = event.currentTarget;
    setMenu({ id, top: rect.top - 6, left: rect.right + 14 });
  };

  const allItems = navSections.flatMap((section) => section.items);
  const openItem = menu && menu.id !== "user" ? allItems.find((item) => item.id === menu.id) : null;
  const OpenIcon = openItem?.icon;

  const activeParentId = allItems
    .flatMap((item) => (item.children ?? [])
      .filter((child) => pathMatches(currentPath, child.to))
      .map((child) => ({ id: item.id, pathLength: child.to.length })))
    .sort((a, b) => b.pathLength - a.pathLength)[0]?.id;
  const currentOpenGroup = openGroup === null ? activeParentId : openGroup || null;

  const initial = (userName || "U").charAt(0).toUpperCase();

  const avatar = (
    <span className={`grid flex-none place-items-center overflow-hidden rounded-full ${expanded ? "h-10 w-10" : "h-12 w-12"}`}>
      {userProfile?.profile_photo ? (
        <img src={userProfile.profile_photo} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center bg-softlime text-base font-bold text-olive">{initial}</span>
      )}
    </span>
  );

  return (
    <>
      <aside
        ref={asideRef}
        aria-label={`${brandLabel} navigation`}
        className={`flex flex-none flex-col gap-3 transition-[width] duration-200 motion-reduce:transition-none ${
          expanded ? "w-[248px]" : "w-[60px]"
        }`}
      >
        {/* Brand */}
        <div
          title={brandLabel}
          className={`glass flex h-[60px] flex-none items-center rounded-full ${
            expanded ? "w-full gap-3 p-2 pr-4" : "w-[60px] justify-center"
          }`}
        >
          {logo ? (
            <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-white shadow-sm">
              <img src={logo} alt={brandLabel} className="h-7 w-7 object-contain" />
            </span>
          ) : (
            <>
              <span
                aria-hidden="true"
                className="grid h-11 w-11 flex-none place-items-center rounded-full bg-olive text-lg font-bold text-ivory"
              >
                {brandLabel.charAt(0)}
              </span>
              <span className="sr-only">{brandLabel}</span>
            </>
          )}
          {expanded && <span className="min-w-0 truncate text-sm font-bold text-charcoal">{subLabel || brandLabel}</span>}
        </div>

        {/* Navigation */}
        <nav
          onScroll={close}
          className={`rail min-h-0 w-full flex-1 ${expanded ? "rounded-[28px] p-2" : ""}`}
        >
          {navSections.map((section, index) => (
            <div key={index} className="flex flex-col gap-1">
              {index > 0 && <div className="mx-3 my-1 h-px flex-none bg-charcoal/10" />}
              <div
                className={
                  section.isHighlighted
                    ? expanded
                      ? "flex flex-col gap-1 rounded-[22px] bg-softlime/80 p-1"
                      : "flex flex-col items-center gap-1 rounded-full bg-softlime/80 py-px"
                    : "flex flex-col gap-1"
                }
              >
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const hasChildren = Boolean(item.children);
                  const parentActive = hasChildren && item.id === activeParentId;

                  /* ---------- Expanded: labels, inline groups ---------- */
                  if (expanded) {
                    if (!hasChildren) {
                      return (
                        <NavLink
                          key={item.id}
                          to={accountDashboardPath(item.to, accountCode)}
                          end
                          className={({ isActive }) => rowClass(isActive ? "active" : "idle")}
                        >
                          {({ isActive }) => (
                            <>
                              <IconTile icon={Icon} state={isActive ? "active" : "idle"} />
                              <span className="truncate">{item.label}</span>
                            </>
                          )}
                        </NavLink>
                      );
                    }

                    const groupOpen = currentOpenGroup === item.id;
                    const state = parentActive ? "active" : groupOpen ? "open" : "idle";
                    return (
                      <div key={item.id}>
                        <button
                          type="button"
                          onClick={() => setOpenGroup(groupOpen ? false : item.id)}
                          aria-expanded={groupOpen}
                          className={rowClass(state)}
                        >
                          <IconTile icon={Icon} state={state} />
                          <span className="flex-1 truncate text-left">{item.label}</span>
                          <ChevronDown
                            size={15}
                            className={`mr-1 flex-none text-charcoal/40 transition-transform duration-200 ${
                              groupOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {/* Animated open/close: the grid row animates between 0fr and 1fr */}
                        <div
                          className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${
                            groupOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                          }`}
                        >
                          <div className="overflow-hidden" aria-hidden={!groupOpen}>
                            <ul className="ml-[23px] flex flex-col gap-0.5 border-l border-charcoal/10 py-1 pl-4">
                              {item.children.map((child) => (
                                <li key={child.to}>
                                  <NavLink
                                    to={accountDashboardPath(child.to, accountCode)}
                                    end
                                    tabIndex={groupOpen ? 0 : -1}
                                    className={({ isActive }) => childClass(isActive)}
                                  >
                                    {child.label}
                                  </NavLink>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  /* ---------- Collapsed: icons, flyout groups ---------- */
                  if (!hasChildren) {
                    return (
                      <NavLink
                        key={item.id}
                        to={accountDashboardPath(item.to, accountCode)}
                        end
                        title={item.label}
                        aria-label={item.label}
                        className="rail-item"
                      >
                        <Icon size={20} strokeWidth={1.75} />
                      </NavLink>
                    );
                  }

                  const open = menu?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={toggleMenu(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      aria-haspopup="true"
                      aria-expanded={open}
                      className={`rail-item ${parentActive ? "is-active" : open ? "bg-softlime text-charcoal" : ""}`}
                    >
                      <Icon size={20} strokeWidth={1.75} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Collapse toggle + account */}
        <div
          className={`glass flex flex-none flex-col gap-1 ${expanded ? "rounded-[28px] p-2" : "rounded-full p-[5px]"}`}
        >
          {expanded ? (
            <button
              type="button"
              onClick={toggleExpanded}
              aria-label="Collapse sidebar"
              className={`${rowClass("idle")} h-10`}
            >
              <IconTile icon={ChevronsLeft} state="idle" />
              <span>Collapse</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleExpanded}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="rail-item"
            >
              <ChevronsRight size={20} strokeWidth={1.75} />
            </button>
          )}

          <button
            type="button"
            onClick={toggleMenu("user")}
            title={userName}
            aria-label="Account menu"
            aria-haspopup="true"
            aria-expanded={menu?.id === "user"}
            className={
              expanded
                ? "flex w-full items-center gap-3 rounded-2xl p-1 pr-3 text-left transition-colors hover:bg-charcoal/5"
                : "grid h-12 w-12 place-items-center rounded-full transition hover:opacity-90"
            }
          >
            {avatar}
            {expanded && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-charcoal">{userName}</span>
                {userProfile?.email && (
                  <span className="block truncate text-xs text-charcoal/50">{userProfile.email}</span>
                )}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* Flyout: fixed so the rail's scroll area never clips it */}
      {menu && (
        <div
          ref={flyRef}
          aria-label={openItem?.label ?? "Account"}
          className="flyout fixed z-50"
          style={{ top: menu.top, left: menu.left }}
        >
          {openItem ? (
            <>
              <div className="flex items-center gap-2.5 px-2 pb-2 pt-1">
                <span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-olive/15 text-olive">
                  <OpenIcon size={17} strokeWidth={1.75} />
                </span>
                <p className="truncate text-sm font-bold text-charcoal">{openItem.label}</p>
              </div>
              <div className="mb-1.5 h-px bg-charcoal/10" />
              <div className="flex flex-col gap-0.5">
                {openItem.children.map((child) => (
                  <NavLink
                    key={child.to}
                    to={accountDashboardPath(child.to, accountCode)}
                    end
                    onClick={close}
                    className={({ isActive }) => flyChildClass(isActive)}
                  >
                    {child.label}
                  </NavLink>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="px-3 pb-2 pt-1">
                <p className="truncate text-sm font-bold text-charcoal">{userName}</p>
                {userProfile?.email && <p className="truncate text-xs text-charcoal/50">{userProfile.email}</p>}
                {subLabel && <p className="mt-1 truncate text-xs text-charcoal/50">{subLabel}</p>}
              </div>
              <div className="my-1 h-px bg-charcoal/10" />
              {profilePath && (
                <NavLink
                  to={accountDashboardPath(profilePath, accountCode)}
                  end
                  onClick={close}
                  className={({ isActive }) => `flyout-item ${isActive ? "is-active" : ""}`}
                >
                  My profile
                </NavLink>
              )}
              <button
                type="button"
                onClick={() => {
                  close();
                  onLogout?.();
                }}
                className="flyout-item flex items-center gap-2 hover:bg-coral/10 hover:text-coral"
              >
                <LogOut size={16} strokeWidth={1.75} />
                Log out
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
