import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import useInventoryBranch from "../hooks/useInventoryBranch";

/* ---------- helpers ---------- */
const TIME_ZONE = "Asia/Yangon";

/** Handles Laravel ISO strings and raw "Y-m-d H:i:s" (UTC) strings from query-builder joins. */
function parseDate(value) {
  if (!value) return null;
  const s = String(value);
  const iso = /[zZ]$|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(" ", "T") + "Z";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateTime(value) {
  const d = parseDate(value);
  if (!d) return "—";
  return d.toLocaleString("en-GB", { timeZone: TIME_ZONE, dateStyle: "medium", timeStyle: "short" });
}

const formatTime = (value) => {
  const d = parseDate(value);
  return d ? d.toLocaleTimeString("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }) : "—";
};

const qty = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 4 });
const label = (s) => String(s ?? "").replaceAll("_", " ").replaceAll(".", " · ");
const formatVariant = (attrs) => {
  if (!attrs) return "";
  try {
    const obj = typeof attrs === "string" ? JSON.parse(attrs) : attrs;
    return Object.values(obj).filter(Boolean).join(" / ");
  } catch { return String(attrs); }
};
const ymd = (d) => d.toLocaleDateString("en-CA", { timeZone: TIME_ZONE }); // YYYY-MM-DD in shop time
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };

/** "Today", "Yesterday", or "Mon, 10 Nov 2026" — based on shop time. */
function dayLabel(key) {
  if (key === ymd(new Date())) return "Today";
  if (key === daysAgo(1)) return "Yesterday";
  if (key === "unknown") return "Unknown date";
  return new Date(`${key}T12:00:00Z`).toLocaleDateString("en-GB", {
    timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
}

/** Groups rows (already newest-first) under a day heading. */
function groupByDay(rows) {
  const groups = [];
  for (const row of rows) {
    const d = parseDate(row.created_at);
    const key = d ? ymd(d) : "unknown";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(row);
    else groups.push({ key, items: [row] });
  }
  return groups;
}

// Keep in sync with your MovementType enum.
const MOVEMENT_TYPES = [
  "purchase", "sale", "sale_return", "purchase_return", "damage",
  "adjustment", "opening_stock", "transfer_in", "transfer_out",
];

// Visual tone per type: stock coming in, going out, or neutral.
const TYPE_TONE = {
  purchase: "in", sale_return: "in", opening_stock: "in", transfer_in: "in",
  sale: "out", purchase_return: "out", damage: "out", transfer_out: "out",
};
const TONE_CLASS = {
  in: "bg-softlime/40 text-olive-dark",
  out: "bg-coral/10 text-coral",
  neutral: "bg-charcoal/10 text-charcoal/70",
};

const PRESETS = [
  { key: "today", text: "Today", range: () => [ymd(new Date()), ymd(new Date())] },
  { key: "7d", text: "Last 7 days", range: () => [daysAgo(6), ymd(new Date())] },
  { key: "30d", text: "Last 30 days", range: () => [daysAgo(29), ymd(new Date())] },
];

const EVENT_OPTIONS = [
  { value: "", text: "All events" },
  { value: "stocktake", text: "Stock counts" },
  { value: "transfer", text: "Transfers" },
  { value: "purchase", text: "Purchases" },
];

const TAB_KEYS = {
  movements: ["search", "type", "location", "from", "to", "product_id"],
  events: ["action", "from", "to"],
};

const EMPTY_FILTERS = { search: "", type: "", location: "", from: "", to: "", product_id: "", action: "", page: 1 };

function parseMetaEntries(raw) {
  if (!raw) return [];
  try {
    const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Object.entries(obj)
      .filter(([, v]) => v !== null && v !== "")
      .map(([k, v]) => [label(k), String(v)]);
  } catch { return []; }
}
const parseMeta = (raw) => parseMetaEntries(raw).map(([k, v]) => `${k}: ${v}`).join(" · ");

function downloadCsv(filename, rows) {
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- small pieces ---------- */
function Skeleton() {
  return (
    <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading">
      {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-12 animate-pulse rounded bg-charcoal/10" />)}
    </div>
  );
}

function ChangeCell({ value }) {
  const n = Number(value);
  const cls = n < 0 ? "text-coral" : n > 0 ? "text-olive-dark" : "text-charcoal/50";
  return <span className={`tabular-nums font-semibold ${cls}`}>{n > 0 ? "+" : ""}{qty(n)}</span>;
}

function TypeBadge({ type }) {
  const tone = TYPE_TONE[type] ?? "neutral";
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${TONE_CLASS[tone]}`}>
      {label(type)}
    </span>
  );
}

function FilterChip({ children, onRemove, name }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-charcoal/5 py-1 pl-3 pr-1 text-xs text-charcoal/80">
      {children}
      <button type="button" aria-label={`Remove ${name} filter`} onClick={onRemove}
        className="flex h-5 w-5 items-center justify-center rounded-full text-charcoal/60 hover:bg-charcoal/10 hover:text-charcoal">
        ×
      </button>
    </span>
  );
}

function DayHeading({ dayKey, count }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-xs font-semibold text-charcoal/70">{dayLabel(dayKey)}</span>
      <span className="text-xs text-charcoal/40">{count} {count === 1 ? "entry" : "entries"}</span>
    </div>
  );
}

function ProductButton({ m, onPick }) {
  return (
    <>
      <button type="button" className="text-left font-medium text-charcoal hover:text-olive hover:underline"
        title="Show only this product" onClick={() => onPick(m)}>
        {m.product}{m.variant ? ` · ${formatVariant(m.variant)}` : ""}
      </button>
      <p className="text-xs text-charcoal/50">{m.sku || "No SKU"}</p>
    </>
  );
}

function MetaChips({ meta }) {
  const entries = parseMetaEntries(meta);
  if (entries.length === 0) return <span className="text-charcoal/40">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map(([k, v]) => (
        <span key={k} className="rounded bg-charcoal/5 px-2 py-0.5 text-xs text-charcoal/70">
          <span className="text-charcoal/50">{k}:</span> {v}
        </span>
      ))}
    </div>
  );
}

const noteOf = (m) => [m.reference, m.reason, m.note].filter(Boolean).join(" · ");
const subjectOf = (e) => [e.subject_type, e.subject_id ? `#${e.subject_id}` : null].filter(Boolean).join(" ");

/* ---------- page ---------- */
export default function StockHistoryPage() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const inventoryBranch = useInventoryBranch();

  const [tab, setTab] = useState("movements");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [searchText, setSearchText] = useState("");
  const [productName, setProductName] = useState("");
  const [warehouses, setWarehouses] = useState([]);
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);
  const requestId = useRef(0);
  const searchRef = useRef(null);
  const topRef = useRef(null);

  const allowed = can("inventory.activity.view");
  const canSeeWarehouses = can("inventory.warehouses.view") && !inventoryBranch.isFixed;

  /* ----- location options for the filter ----- */
  useEffect(() => {
    if (!canSeeWarehouses) return;
    apiService.getWarehouses(token)
      .then((res) => setWarehouses((res?.warehouses ?? []).filter((w) => w.is_active)))
      .catch(() => setWarehouses([]));
  }, [token, canSeeWarehouses]);

  const locations = useMemo(() => [
    ...(inventoryBranch.branches ?? []).map((b) => ({ value: `branch:${b.id}`, text: `Branch · ${b.name}` })),
    ...warehouses.map((w) => ({ value: `warehouse:${w.id}`, text: `Warehouse · ${w.name}` })),
  ], [inventoryBranch.branches, warehouses]);

  const locationName = useCallback(
    (value) => locations.find((l) => l.value === value)?.text ?? value,
    [locations],
  );

  /* ----- debounce the search box ----- */
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === searchText ? f : { ...f, search: searchText, page: 1 }));
    }, 350);
    return () => clearTimeout(t);
  }, [searchText]);

  /* ----- press "/" to jump to search ----- */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (!searchRef.current) return;
      e.preventDefault();
      searchRef.current.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ----- load data (ignores out-of-order responses) ----- */
  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true); setError("");
    try {
      const keys = [...TAB_KEYS[tab], "page"];
      const params = Object.fromEntries(keys.map((k) => [k, filters[k]]).filter(([, v]) => v !== "" && v != null));
      if (tab === "movements") {
        const res = await apiService.getStockActivity(token, params);
        if (id !== requestId.current) return;
        setData(res.movements); setSummary(res.summary ?? []);
      } else {
        const res = await apiService.getStockEvents(token, params);
        if (id !== requestId.current) return;
        setData(res); setSummary([]);
      }
      setUpdatedAt(new Date());
    } catch (err) {
      if (id === requestId.current) setError(err.message || "Could not load stock history.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [token, tab, filters]);

  useEffect(() => {
    if (!allowed) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load, allowed]);

  /* ----- filter helpers ----- */
  const setFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value, page: 1 }));
  const clearFilter = (key) => setFilters((f) => ({ ...f, [key]: "", page: 1 }));
  const applyPreset = (preset) => { const [from, to] = preset.range(); setFilters((f) => ({ ...f, from, to, page: 1 })); };
  const switchTab = (next) => {
    if (next === tab) return;
    setTab(next); setData(null); setError("");
    setFilters((f) => ({ ...f, page: 1 }));
  };
  const clearAll = () => { setFilters(EMPTY_FILTERS); setSearchText(""); setProductName(""); };
  const filterByProduct = (m) => {
    setProductName(m.product);
    setFilters((f) => ({ ...f, product_id: String(m.product_id), page: 1 }));
  };
  const removeProduct = () => { setProductName(""); clearFilter("product_id"); };
  const removeSearch = () => { setSearchText(""); clearFilter("search"); };
  const toggleType = (type) => setFilters((f) => ({ ...f, type: f.type === type ? "" : type, page: 1 }));
  const goToPage = (page) => {
    setFilters((f) => ({ ...f, page }));
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const presetActive = (p) => {
    const [from, to] = p.range();
    return filters.from === from && filters.to === to;
  };

  // Only count filters that belong to the visible tab, so "Clear" never appears for hidden ones.
  const hasFilters = TAB_KEYS[tab].some((k) => filters[k] !== "");
  const rows = data?.data ?? [];
  const groups = useMemo(() => groupByDay(rows), [rows]);
  const firstLoad = loading && !data;

  function exportCsv() {
    if (tab === "movements") {
      downloadCsv(`stock-history-${ymd(new Date())}.csv`, [
        ["Date & time", "Product", "Variant", "SKU", "Type", "Location", "Change (base unit)", "Unit", "Balance after", "By", "Reference", "Reason", "Note"],
        ...rows.map((m) => [formatDateTime(m.created_at), m.product, m.variant, m.sku, label(m.movement_type), m.location,
          m.base_quantity, m.base_unit_symbol, m.balance_after, m.user_name ?? "System", m.reference, m.reason, m.note]),
      ]);
    } else {
      downloadCsv(`stock-activity-log-${ymd(new Date())}.csv`, [
        ["Date & time", "Event", "Subject", "By", "Details"],
        ...rows.map((e) => [formatDateTime(e.created_at), label(e.action), subjectOf(e),
          e.user_name ?? "System", parseMeta(e.meta)]),
      ]);
    }
  }

  if (!allowed) {
    return (
      <div className="w-full"><section className="card p-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Stock history</h1>
        <p role="alert" className="mt-2 text-sm text-charcoal/60">You don't have permission to view stock history. Ask an administrator to grant you access.</p>
      </section></div>
    );
  }

  const emptyTitle = hasFilters ? "Nothing matches these filters" : "No stock activity yet";
  const emptyHint = hasFilters
    ? "Try a wider date range or remove a filter."
    : "Purchases, transfers, counts and adjustments will appear here as they happen.";

  return (
    <div className="w-full space-y-5" ref={topRef}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Stock history</h1>
          <p className="mt-1 max-w-xl text-sm text-charcoal/60">
            Every stock change: who made it, when, where, and the balance afterwards. Times are in Myanmar time.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={rows.length === 0}
              title="Downloads the rows on this page">Export CSV</button>
          </div>
          {updatedAt && (
            <span className="text-xs text-charcoal/40">
              Updated {updatedAt.toLocaleTimeString("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" })}
            </span>
          )}
        </div>
      </header>

      <div className="flex gap-2" role="tablist" aria-label="History view">
        {[["movements", "Stock movements"], ["events", "Activity log"]].map(([key, text]) => (
          <button key={key} type="button" role="tab" id={`tab-${key}`} aria-selected={tab === key} aria-controls="history-panel"
            className={tab === key ? "btn-primary py-1.5 text-sm" : "btn-secondary py-1.5 text-sm"} onClick={() => switchTab(key)}>{text}</button>
        ))}
      </div>

      {/* ----- filters ----- */}
      <section className="card space-y-3 p-4" aria-label="Filters">
        <div className="flex flex-wrap items-end gap-3">
          {tab === "movements" ? (<>
            <label className="block flex-1 space-y-1" style={{ minWidth: "12rem", maxWidth: "20rem" }}>
              <span className="text-xs font-medium text-charcoal/70">Product or SKU <span className="text-charcoal/40">(press / to search)</span></span>
              <input ref={searchRef} type="search" className="field-input w-full" placeholder="Search products…"
                value={searchText} onChange={(e) => setSearchText(e.target.value)} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-charcoal/70">Type</span>
              <select className="field-input w-44" value={filters.type} onChange={setFilter("type")}>
                <option value="">All types</option>
                {MOVEMENT_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
              </select>
            </label>
            {locations.length > 1 && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-charcoal/70">Location</span>
                <select className="field-input w-52" value={filters.location} onChange={setFilter("location")}>
                  <option value="">All locations</option>
                  {locations.map((l) => <option key={l.value} value={l.value}>{l.text}</option>)}
                </select>
              </label>
            )}
          </>) : (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-charcoal/70">Event</span>
              <select className="field-input w-48" value={filters.action} onChange={setFilter("action")}>
                {EVENT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.text}</option>)}
              </select>
            </label>
          )}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-charcoal/70">From</span>
            <input type="date" className="field-input w-40" value={filters.from} max={filters.to || undefined} onChange={setFilter("from")} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-charcoal/70">To</span>
            <input type="date" className="field-input w-40" value={filters.to} min={filters.from || undefined} onChange={setFilter("to")} />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-charcoal/50">Quick range:</span>
          {PRESETS.map((p) => (
            <button key={p.key} type="button" aria-pressed={presetActive(p)}
              className={presetActive(p) ? "btn-primary py-1 text-xs" : "btn-secondary py-1 text-xs"} onClick={() => applyPreset(p)}>
              {p.text}
            </button>
          ))}
        </div>

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-2 border-t border-charcoal/5 pt-3" aria-label="Active filters">
            <span className="text-xs text-charcoal/50">Showing:</span>
            {tab === "movements" && filters.search && <FilterChip name="search" onRemove={removeSearch}>“{filters.search}”</FilterChip>}
            {tab === "movements" && filters.product_id && (
              <FilterChip name="product" onRemove={removeProduct}>Product: {productName || `#${filters.product_id}`}</FilterChip>
            )}
            {tab === "movements" && filters.type && <FilterChip name="type" onRemove={() => clearFilter("type")}>Type: {label(filters.type)}</FilterChip>}
            {tab === "movements" && filters.location && (
              <FilterChip name="location" onRemove={() => clearFilter("location")}>{locationName(filters.location)}</FilterChip>
            )}
            {tab === "events" && filters.action && (
              <FilterChip name="event" onRemove={() => clearFilter("action")}>
                {EVENT_OPTIONS.find((o) => o.value === filters.action)?.text ?? filters.action}
              </FilterChip>
            )}
            {filters.from && <FilterChip name="start date" onRemove={() => clearFilter("from")}>From {filters.from}</FilterChip>}
            {filters.to && <FilterChip name="end date" onRemove={() => clearFilter("to")}>To {filters.to}</FilterChip>}
            <button type="button" className="ml-auto text-sm text-olive underline" onClick={clearAll}>Clear all</button>
          </div>
        )}
      </section>

      {/* ----- summary: click a type to filter by it ----- */}
      {tab === "movements" && summary.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs" role="group" aria-label="Totals for the current filters. Select a type to filter by it.">
          {summary.map((s) => {
            const active = filters.type === s.type;
            return (
              <button key={s.type} type="button" aria-pressed={active} onClick={() => toggleType(s.type)}
                title={active ? "Show all types" : `Show only ${label(s.type)}`}
                className={`card px-3 py-2 text-left transition-shadow hover:shadow-md ${active ? "ring-2 ring-olive" : ""}`}>
                <span className="block font-medium capitalize text-charcoal">{label(s.type)}</span>
                <span className="text-charcoal/50">{s.count} {Number(s.count) === 1 ? "entry" : "entries"}</span>
                {s.unit_symbol && <> · <ChangeCell value={s.total} /> <span className="text-charcoal/50">{s.unit_symbol}</span></>}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral">
          <span>{error}</span>
          <button type="button" className="shrink-0 font-medium underline" onClick={load}>Try again</button>
        </div>
      )}

      {/* ----- results ----- */}
      <div id="history-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="card overflow-hidden p-0">
        <p className="sr-only" role="status" aria-live="polite">
          {loading ? "Loading" : `${rows.length} entries on this page`}
        </p>

        {firstLoad ? <Skeleton /> : tab === "movements" ? (<>
          {/* desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-ivory">
                <tr className="border-b border-charcoal/10 text-charcoal/60">
                  <th scope="col" className="p-3 font-semibold">Time</th>
                  <th scope="col" className="p-3 font-semibold">Product</th>
                  <th scope="col" className="p-3 font-semibold">Type</th>
                  <th scope="col" className="p-3 font-semibold">Location</th>
                  <th scope="col" className="p-3 text-right font-semibold">Change (base unit)</th>
                  <th scope="col" className="p-3 text-right font-semibold">Balance (base unit)</th>
                  <th scope="col" className="p-3 font-semibold">By</th>
                  <th scope="col" className="p-3 font-semibold">Reference &amp; note</th>
                </tr>
              </thead>
              {groups.map((g) => (
                <tbody key={g.key} className={`divide-y divide-charcoal/5 ${loading ? "opacity-60" : ""}`}>
                  <tr className="bg-ivory/70">
                    <td colSpan={8} className="px-3 py-2"><DayHeading dayKey={g.key} count={g.items.length} /></td>
                  </tr>
                  {g.items.map((m) => (
                    <tr key={m.id} className="hover:bg-charcoal/[0.02]">
                      <td className="whitespace-nowrap p-3 text-charcoal/70" title={formatDateTime(m.created_at)}>{formatTime(m.created_at)}</td>
                      <td className="p-3"><ProductButton m={m} onPick={filterByProduct} /></td>
                      <td className="p-3"><TypeBadge type={m.movement_type} /></td>
                      <td className="p-3">{m.location || "—"}</td>
                      <td className="p-3 text-right"><ChangeCell value={m.base_quantity} /> <span className="text-xs text-charcoal/50">{m.base_unit_symbol}</span></td>
                      <td className="p-3 text-right tabular-nums">{m.balance_after == null ? <span className="text-charcoal/40">—</span> : `${qty(m.balance_after)} ${m.base_unit_symbol || ""}`}</td>
                      <td className="p-3">{m.user_name ?? <span className="text-charcoal/40">System</span>}</td>
                      <td className="max-w-[16rem] p-3 text-xs text-charcoal/60" title={noteOf(m)}>
                        <span className="line-clamp-2">{noteOf(m) || "—"}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          {/* mobile cards */}
          <div className={`space-y-4 p-3 md:hidden ${loading ? "opacity-60" : ""}`}>
            {groups.map((g) => (
              <section key={g.key} aria-label={dayLabel(g.key)} className="space-y-2">
                <DayHeading dayKey={g.key} count={g.items.length} />
                <ul className="space-y-2">
                  {g.items.map((m) => (
                    <li key={m.id} className="rounded-field border border-charcoal/10 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0"><ProductButton m={m} onPick={filterByProduct} /></div>
                        <div className="shrink-0 text-right">
                          <div className="text-base"><ChangeCell value={m.base_quantity} /> <span className="text-xs text-charcoal/50">{m.base_unit_symbol}</span></div>
                          <div className="text-xs text-charcoal/50">
                            Balance {m.balance_after == null ? "—" : `${qty(m.balance_after)} ${m.base_unit_symbol || ""}`}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-charcoal/60">
                        <TypeBadge type={m.movement_type} />
                        <span>{formatTime(m.created_at)}</span>
                        {m.location && <span>· {m.location}</span>}
                        <span>· {m.user_name ?? "System"}</span>
                      </div>
                      {noteOf(m) && <p className="mt-1 text-xs text-charcoal/50">{noteOf(m)}</p>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>) : (<>
          {/* desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-ivory">
                <tr className="border-b border-charcoal/10 text-charcoal/60">
                  <th scope="col" className="p-3 font-semibold">Time</th>
                  <th scope="col" className="p-3 font-semibold">Event</th>
                  <th scope="col" className="p-3 font-semibold">Subject</th>
                  <th scope="col" className="p-3 font-semibold">By</th>
                  <th scope="col" className="p-3 font-semibold">Details</th>
                </tr>
              </thead>
              {groups.map((g) => (
                <tbody key={g.key} className={`divide-y divide-charcoal/5 ${loading ? "opacity-60" : ""}`}>
                  <tr className="bg-ivory/70">
                    <td colSpan={5} className="px-3 py-2"><DayHeading dayKey={g.key} count={g.items.length} /></td>
                  </tr>
                  {g.items.map((e) => (
                    <tr key={e.id} className="hover:bg-charcoal/[0.02]">
                      <td className="whitespace-nowrap p-3 text-charcoal/70" title={formatDateTime(e.created_at)}>{formatTime(e.created_at)}</td>
                      <td className="p-3"><span className="rounded-full bg-charcoal/10 px-2.5 py-0.5 text-xs font-medium capitalize text-charcoal/70">{label(e.action)}</span></td>
                      <td className="p-3">{subjectOf(e) || "—"}</td>
                      <td className="p-3">{e.user_name ?? <span className="text-charcoal/40">System</span>}</td>
                      <td className="p-3"><MetaChips meta={e.meta} /></td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          {/* mobile cards */}
          <div className={`space-y-4 p-3 md:hidden ${loading ? "opacity-60" : ""}`}>
            {groups.map((g) => (
              <section key={g.key} aria-label={dayLabel(g.key)} className="space-y-2">
                <DayHeading dayKey={g.key} count={g.items.length} />
                <ul className="space-y-2">
                  {g.items.map((e) => (
                    <li key={e.id} className="space-y-2 rounded-field border border-charcoal/10 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="rounded-full bg-charcoal/10 px-2.5 py-0.5 text-xs font-medium capitalize text-charcoal/70">{label(e.action)}</span>
                        <span className="text-xs text-charcoal/50">{formatTime(e.created_at)} · {e.user_name ?? "System"}</span>
                      </div>
                      {subjectOf(e) && <p className="text-sm text-charcoal">{subjectOf(e)}</p>}
                      <MetaChips meta={e.meta} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>)}

        {!loading && !error && rows.length === 0 && (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-charcoal/70">{emptyTitle}</p>
            <p className="mt-1 text-sm text-charcoal/50">{emptyHint}</p>
            {hasFilters && <button type="button" className="btn-secondary mt-3 text-sm" onClick={clearAll}>Clear all filters</button>}
          </div>
        )}
      </div>

      {/* ----- pagination ----- */}
      {data && data.last_page > 1 && (
        <nav className="flex flex-wrap items-center justify-between gap-3 text-sm text-charcoal/70" aria-label="Pagination">
          <span>{data.total != null ? `${Number(data.total).toLocaleString()} entries` : ""}</span>
          <div className="flex items-center gap-3">
            <button type="button" className="btn-secondary" disabled={loading || filters.page <= 1} onClick={() => goToPage(filters.page - 1)}>Previous</button>
            <span className="tabular-nums">Page {data.current_page} of {data.last_page}</span>
            <button type="button" className="btn-secondary" disabled={loading || filters.page >= data.last_page} onClick={() => goToPage(filters.page + 1)}>Next</button>
          </div>
        </nav>
      )}
    </div>
  );
}
