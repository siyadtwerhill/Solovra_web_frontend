import { useCallback, useEffect, useRef, useState } from "react";
import { Search, Bell, Sun, Moon, X } from "lucide-react";
import { useTheme } from "../hooks/useTheme";

// Closes a dropdown on an outside press (mouse or touch) or Escape.
// `onDismiss` must be stable (useCallback) so the listeners aren't re-added every render.
function useDismiss(ref, onDismiss, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    function onPointerDown(e) {
      if (ref.current && !ref.current.contains(e.target)) onDismiss(false);
    }
    function onKeyDown(e) {
      if (e.key === "Escape") onDismiss(true); // true = came from the keyboard
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [ref, onDismiss, active]);
}

const ICON_BUTTON =
  "relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-charcoal/10 text-charcoal/60 transition-colors hover:bg-softlime hover:text-charcoal";

const isMac = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || "");
const SHORTCUT_LABEL = isMac ? "⌘K" : "Ctrl K";

function ThemeToggle() {
  const { isDark, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={ICON_BUTTON}
    >
      {isDark ? <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} /> : <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />}
    </button>
  );
}

function NotificationsMenu({ notifications, onMarkAllRead }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const dismiss = useCallback((fromKeyboard) => {
    setOpen(false);
    if (fromKeyboard) buttonRef.current?.focus(); // hand focus back after Esc
  }, []);
  useDismiss(ref, dismiss, open);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="relative" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="notifications-panel"
        className={ICON_BUTTON}
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
        {unreadCount > 0 && (
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full bg-coral px-1 text-center text-[10px] font-bold leading-4 text-ivory">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div id="notifications-panel" className="glass absolute right-0 z-20 mt-3 w-80 max-w-[calc(100vw-2rem)] rounded-3xl py-2">
          <div className="flex items-center justify-between gap-3 px-4 py-1.5">
            <span className="text-sm font-bold text-charcoal">Notifications</span>
            {unreadCount > 0 && (
              onMarkAllRead ? (
                <button type="button" className="text-xs font-semibold text-olive-dark hover:underline" onClick={() => onMarkAllRead()}>
                  Mark all as read
                </button>
              ) : (
                <span className="text-xs text-charcoal/50">{unreadCount} unread</span>
              )
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-charcoal/50">You're all caught up.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto px-1.5">
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => { n.onClick?.(); setOpen(false); }}
                    className="flex w-full items-start gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-softlime"
                  >
                    <span aria-hidden="true" className={`mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-olive"}`} />
                    <span className="min-w-0">
                      <span className={`block text-sm ${n.read ? "text-charcoal/60" : "font-semibold text-charcoal"}`}>
                        {!n.read && <span className="sr-only">Unread: </span>}{n.message}
                      </span>
                      {n.time && <span className="mt-0.5 block text-xs text-charcoal/45">{n.time}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Shared header for the shop owner, staff and superadmin layouts.
 * Role-specific content comes in through props:
 *
 *   <Header searchPlaceholder="Search products, orders…" user={{ name, role }} notifications={...} />
 *   <Header searchPlaceholder="Search shops, users…" actions={<ImpersonateShopButton />} user={...} />
 *
 * Optional extras (all backwards compatible):
 *   onSearch(term)        called when the user presses Enter in the search box
 *   searchValue / onSearchChange  make the search box controlled
 *   onMarkAllRead()       adds a "Mark all as read" action to the notifications menu
 *   notifications[].time  small timestamp text under each message
 *
 * Ctrl/⌘ + K focuses the search box from anywhere. (Pages keep "/" for their own search.)
 * The account menu (profile, log out) lives on the sidebar's avatar button,
 * so this header only shows the user's role. `onLogout` is still accepted
 * by the layouts but is not needed here.
 */
export default function Header({
  title,
  searchPlaceholder = "Search…",
  showSearch = true,
  actions,
  user,
  notifications = [],
  onSearch,
  searchValue,
  onSearchChange,
  onMarkAllRead,
}) {
  const [innerValue, setInnerValue] = useState("");
  const [focused, setFocused] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const inputRef = useRef(null);
  const mobileInputRef = useRef(null);
  const controlled = searchValue !== undefined;
  const value = controlled ? searchValue : innerValue;

  const setValue = (next) => {
    if (!controlled) setInnerValue(next);
    onSearchChange?.(next);
  };

  // Ctrl/⌘ + K: focus search (opens the mobile overlay on small screens).
  useEffect(() => {
    if (!showSearch) return undefined;
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (window.matchMedia("(min-width: 768px)").matches) inputRef.current?.focus();
        else setMobileOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showSearch]);

  useEffect(() => {
    if (mobileOpen) mobileInputRef.current?.focus();
  }, [mobileOpen]);

  function submit(e) {
    e.preventDefault();
    const term = value.trim();
    if (term) onSearch?.(term);
  }

  function onSearchKeyDown(e) {
    if (e.key === "Escape") {
      if (value) setValue("");
      else { e.currentTarget.blur(); setMobileOpen(false); }
    }
  }

  const searchField = (ref, extraClass = "") => (
    <form role="search" onSubmit={submit} className={`relative min-w-0 ${extraClass}`}>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/40" />
      <input
        ref={ref}
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onSearchKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        enterKeyHint="search"
        className="w-full rounded-full border border-transparent bg-softlime py-2.5 pl-10 pr-16 text-sm text-charcoal placeholder:text-charcoal/40 transition focus:border-olive focus:bg-ivory focus:outline-none focus:ring-2 focus:ring-olive/20"
      />
      <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
        {value ? (
          <button type="button" aria-label="Clear search" className="text-charcoal/40 hover:text-charcoal" onClick={() => { setValue(""); ref.current?.focus(); }}>
            <X size={16} />
          </button>
        ) : (
          !focused && <kbd className="hidden rounded-md border border-charcoal/15 px-1.5 py-0.5 text-[10px] font-semibold text-charcoal/45 md:inline">{SHORTCUT_LABEL}</kbd>
        )}
      </div>
    </form>
  );

  return (
    // relative + z-30 keeps the notification dropdown above page content
    <header className="pill-bar relative z-30 h-[60px] flex-shrink-0 gap-3 pl-5 pr-3">
      {/* Wordmark */}
      <div className="hidden flex-shrink-0 flex-col leading-none sm:flex" aria-label="Solvera Retail">
        <span className="font-display text-[19px] font-bold tracking-tight text-charcoal">Solvera</span>
        <span className="mt-0.5 text-[9px] font-semibold tracking-[0.32em] text-olive-dark">RETAIL</span>
      </div>

      {/* A <p>, not an <h1>: every page already renders its own h1. */}
      {title && (
        <p className="font-display flex-shrink-0 truncate border-l border-charcoal/10 pl-3 text-base font-bold text-charcoal">
          {title}
        </p>
      )}

      {/* Desktop / tablet search */}
      {showSearch && searchField(inputRef, "ml-1 hidden max-w-md flex-1 md:block")}

      <div className="ml-auto flex items-center gap-2">
        {showSearch && (
          <button type="button" aria-label="Search" className={`${ICON_BUTTON} md:hidden`} onClick={() => setMobileOpen(true)}>
            <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        )}
        {actions}
        <ThemeToggle />
        <NotificationsMenu notifications={notifications} onMarkAllRead={onMarkAllRead} />
        {user?.role && (
          <span className="badge-active ml-1 hidden whitespace-nowrap md:inline-block" title={user.name ? `${user.name} · ${user.role}` : undefined}>
            {user.role}
          </span>
        )}
      </div>

      {/* Mobile search overlay */}
      {showSearch && mobileOpen && (
        <div className="absolute inset-0 z-10 flex items-center gap-2 rounded-full bg-ivory px-3 md:hidden">
          {searchField(mobileInputRef, "flex-1")}
          <button type="button" aria-label="Close search" className={ICON_BUTTON} onClick={() => setMobileOpen(false)}>
            <X className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>
      )}
    </header>
  );
}