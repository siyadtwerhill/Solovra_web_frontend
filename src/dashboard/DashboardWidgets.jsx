import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, ArrowRight } from "lucide-react";
import { formatCompact, formatMoney, formatPct } from "./formatters";

const colors = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#898781"];
const moneyTick = (value) => formatCompact(value);

export function KpiCard({ item, currency }) {
  const up = Number(item.delta_pct) >= 0;
  return <article className="rounded-xl border border-charcoal/10 bg-warmcream/70 p-3 dark:bg-charcoal/20">
    <p className="text-xs text-charcoal/55">{item.label}</p>
    <p className="mt-1 text-2xl font-medium tabular-nums text-charcoal">{item.format === "money" ? formatMoney(item.value, currency) : Number(item.value || 0).toLocaleString()}</p>
    {item.delta_pct !== null && item.delta_pct !== undefined && <p className={`mt-1 flex items-center gap-1 text-xs ${up ? "text-olive-dark" : "text-coral"}`}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{formatPct(item.delta_pct)} <span className="text-charcoal/45">vs previous period</span>
    </p>}
  </article>;
}

export function ChartCard({ title, children, className = "" }) {
  return <section className={`min-w-0 rounded-xl border border-charcoal/10 bg-ivory p-3 sm:p-4 ${className}`}><h2 className="mb-3 text-[13px] font-medium text-charcoal/60">{title}</h2>{children}</section>;
}

function EmptyChart({ text }) { return <div className="flex h-56 items-center justify-center text-sm text-charcoal/45">{text}</div>; }
function ChartSummary({ children }) { return <p className="sr-only">{children}</p>; }

export function SalesAreaChart({ trend, currency }) {
  const current = trend?.current ?? [];
  const previous = trend?.previous ?? [];
  const data = current.map((item, index) => ({ date: item.date.slice(5), current: Number(item.total), previous: Number(previous[index]?.total ?? 0) }));
  if (!data.length || !data.some((item) => item.current > 0 || item.previous > 0)) return <EmptyChart text="No sales yet for this period" />;
  return <div aria-label="Sales trend compared with previous period" role="img"><ChartSummary>Sales trend. Current sales: {data.map((row) => formatMoney(row.current, currency)).join(", ")}. Previous period: {data.map((row) => formatMoney(row.previous, currency)).join(", ")}.</ChartSummary>
    <ResponsiveContainer width="100%" height={256}><AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
      <defs><linearGradient id="salesArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={colors[0]} stopOpacity={0.1} /><stop offset="100%" stopColor={colors[0]} stopOpacity={0} /></linearGradient></defs>
      <CartesianGrid vertical={false} stroke="rgba(137,135,129,.15)" /><XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} tickFormatter={moneyTick} tick={{ fontSize: 11 }} width={48} />
      <Tooltip formatter={(value, name) => [formatMoney(value, currency), name === "current" ? "Current" : "Previous"]} /><Area dataKey="current" name="current" type="monotone" stroke={colors[0]} strokeWidth={2} fill="url(#salesArea)" dot={false} />
      <Line dataKey="previous" name="previous" type="monotone" stroke={colors[4]} strokeWidth={2} strokeDasharray="5 4" dot={false} />
    </AreaChart></ResponsiveContainer>
  </div>;
}

export function ColumnChart({ data = [], dataKey = "total", labelKey = "hour", currency, titleLabel = "Sales" }) {
  if (!data.length) return <EmptyChart text="No sales yet today" />;
  const max = Math.max(...data.map((row) => Number(row[dataKey]) || 0));
  const rows = data.map((row) => ({ ...row, label: labelKey === "hour" ? `${String(row.hour).padStart(2, "0")}:00` : row[labelKey] }));
  return <div aria-label={`${titleLabel} chart`} role="img"><ChartSummary>{rows.map((row) => `${row.label}: ${formatMoney(row[dataKey], currency)}`).join("; ")}</ChartSummary>
    <ResponsiveContainer width="100%" height={240}><BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
      <CartesianGrid vertical={false} stroke="rgba(137,135,129,.15)" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tickFormatter={moneyTick} tick={{ fontSize: 10 }} width={44} /><Tooltip formatter={(value) => formatMoney(value, currency)} />
      <Bar dataKey={dataKey} radius={[4, 4, 0, 0]} maxBarSize={24}>{rows.map((row, index) => <Cell key={index} fill={Number(row[dataKey]) === max ? colors[0] : `${colors[0]}70`} />)}</Bar>
    </BarChart></ResponsiveContainer>
  </div>;
}

export function SalesHourlyLineChart({ data = [], currency }) {
  if (!data.length || !data.some((row) => Number(row.total) > 0)) return <EmptyChart text="No sales yet today" />;
  return <div aria-label="My sales by hour" role="img"><ChartSummary>{data.map((row) => `${String(row.hour).padStart(2, "0")}:00 ${formatMoney(row.total, currency)}`).join("; ")}</ChartSummary>
    <ResponsiveContainer width="100%" height={220}><LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}><CartesianGrid vertical={false} stroke="rgba(137,135,129,.15)" /><XAxis dataKey="hour" axisLine={false} tickLine={false} tickFormatter={(value) => `${String(value).padStart(2, "0")}:00`} tick={{ fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tickFormatter={moneyTick} tick={{ fontSize: 10 }} width={44} /><Tooltip formatter={(value) => formatMoney(value, currency)} /><Line dataKey="total" type="monotone" stroke={colors[0]} strokeWidth={2} dot={{ r: 3, fill: colors[0] }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer>
  </div>;
}

export function HorizontalBarChart({ data = [], currency }) {
  if (!data.length) return <EmptyChart text="No product sales yet" />;
  return <div aria-label="Top products by revenue" role="img"><ChartSummary>{data.map((row) => `${row.name}: ${formatMoney(row.revenue, currency)}, ${row.qty ?? row.units} sold`).join("; ")}</ChartSummary>
    <ResponsiveContainer width="100%" height={Math.max(210, data.length * 42)}><BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 8 }}>
      <CartesianGrid horizontal={false} stroke="transparent" /><XAxis type="number" axisLine={false} tickLine={false} tickFormatter={moneyTick} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="name" width={110} axisLine={false} tickLine={false} tick={{ fontSize: 11 }} /><Tooltip formatter={(value) => formatMoney(value, currency)} /><Bar dataKey="revenue" radius={[0, 4, 4, 0]} maxBarSize={22}>{data.map((_, index) => <Cell key={index} fill={index === 0 ? colors[0] : `${colors[0]}70`} />)}</Bar>
    </BarChart></ResponsiveContainer>
  </div>;
}

export function ShareDonut({ data = [], nameKey, currency, ariaLabel = "Share by category" }) {
  const grouped = useMemo(() => {
    const sorted = [...data].sort((a, b) => Number(b.total) - Number(a.total));
    const total = sorted.reduce((sum, row) => sum + Number(row.total), 0);
    const top = sorted.length <= 4 ? sorted : [
      ...sorted.slice(0, 3),
      { [nameKey]: "Other", total: sorted.slice(3).reduce((sum, row) => sum + Number(row.total), 0) },
    ];
    return top.map((row) => ({ ...row, pct: total ? `${Math.round((Number(row.total) / total) * 100)}%` : "0%" }));
  }, [data, nameKey]);
  if (!grouped.length || grouped.every((item) => Number(item.total) === 0)) return <EmptyChart text="No payment data yet" />;
  return <div aria-label={ariaLabel} role="img"><ChartSummary>{grouped.map((row) => `${row[nameKey]}: ${formatMoney(row.total, currency)} (${row.pct})`).join("; ")}</ChartSummary>
    <div className="grid items-center gap-2 sm:grid-cols-[minmax(150px,1fr)_minmax(100px,1fr)]"><ResponsiveContainer width="100%" height={190}><PieChart><Pie data={grouped} dataKey="total" nameKey={nameKey} innerRadius="60%" outerRadius="82%" paddingAngle={2}>{grouped.map((_, index) => <Cell key={index} fill={colors[index % colors.length]} />)}</Pie><Tooltip formatter={(value) => formatMoney(value, currency)} /></PieChart></ResponsiveContainer>
      <ul className="space-y-2 text-xs text-charcoal/70">{grouped.map((row, index) => <li key={row[nameKey]} className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-2"><i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: colors[index % colors.length] }} /><span className="truncate">{row[nameKey]}</span></span><span className="tabular-nums">{row.pct} · {formatCompact(row.total)} {currency}</span></li>)}</ul>
    </div>
  </div>;
}

export function AttentionList({ items = [] }) {
  const { user } = useAuth();
  const visible = items.filter((item) => Number(item.count) > 0);
  if (!visible.length) return <p className="py-8 text-center text-sm text-charcoal/45">Nothing needs attention right now.</p>;
  return <ul className="divide-y divide-charcoal/10">{visible.map((item) => <li key={item.type}><Link to={accountLink(item.href, user?.account_code)} className="flex items-center justify-between gap-3 py-3 text-sm text-charcoal hover:text-olive-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-olive"><span>{item.label}</span><span className={`rounded-full px-2 py-1 text-xs ${item.severity === "warning" ? "bg-amber-500/15 text-amber-800 dark:text-amber-300" : "bg-blue-500/10 text-blue-800 dark:text-blue-300"}`}>{item.count}</span></Link></li>)}</ul>;
}

export function Meter({ value, goal, label, currency }) {
  if (!goal || goal <= 0) return null;
  const percent = Math.min(100, Math.max(0, (Number(value) / Number(goal)) * 100));
  return <div><div className="h-2 overflow-hidden rounded-full bg-charcoal/10"><div className="h-full rounded-full bg-[#2a78d6]" style={{ width: `${percent}%` }} /></div><p className="mt-2 text-xs text-charcoal/55">{formatCompact(value)} of {formatCompact(goal)} {currency}{label ? ` · ${label}` : ""}</p></div>;
}

export function ShiftCard({ shift }) {
  return <div className="space-y-2"><p className="text-lg font-medium text-charcoal">{shift?.start_at ? `${shift.start_at.slice(11, 16)} – ${shift.end_at.slice(11, 16)}` : "No shift scheduled today"}</p><p className="text-sm text-charcoal/55">{shift?.branch || "Branch not assigned"}</p>{shift?.clocked_in_at && <p className="text-sm text-olive-dark">Clocked in at {shift.clocked_in_at.slice(11, 16)}</p>}</div>;
}

export function QuickActions({ actions = [] }) {
  const { user } = useAuth();
  if (!actions.length) return <p className="text-sm text-charcoal/45">No quick actions are available for this account.</p>;
  return <div className="grid gap-2 sm:grid-cols-2">{actions.map((action) => <Link key={action.key} to={accountLink(action.href, user?.account_code)} className="flex items-center justify-between rounded-lg border border-charcoal/10 px-3 py-2.5 text-sm font-medium text-charcoal hover:bg-charcoal/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-olive">{action.label}<ArrowRight size={14} /></Link>)}</div>;
}

function accountLink(path, accountCode) {
  return accountCode && path.startsWith("/v1") ? `/${accountCode}${path}` : path;
}
