import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import { errText, fmtDateTime, shiftDate, todayLocal } from '../attendanceUtils';

const TYPES = [['', 'All'], ['attendance', 'Attendance'], ['leave', 'Leave'], ['leave_type', 'Leave types'], ['qr', 'QR']];
const ACTION = {
  'attendance.corrected': ['Time corrected', 'bg-warn/25 text-charcoal'],
  'attendance.manual_entry': ['Manual entry', 'bg-warn/25 text-charcoal'],
  'leave.requested': ['Leave requested', 'bg-sky-100 text-sky-900'],
  'leave.approved': ['Leave approved', 'bg-olive/15 text-olive-dark'],
  'leave.rejected': ['Leave rejected', 'bg-coral/10 text-coral'],
  'leave.cancelled': ['Leave cancelled', 'bg-charcoal/5 text-charcoal/70'],
  'leave.revoked': ['Leave revoked', 'bg-coral/10 text-coral'],
  'leave_type.created': ['Leave type created', 'bg-olive/15 text-olive-dark'],
  'leave_type.updated': ['Leave type changed', 'bg-warn/25 text-charcoal'],
  'qr.revoked': ['QR revoked', 'bg-coral/10 text-coral'],
  'qr.settings_changed': ['QR setting changed', 'bg-warn/25 text-charcoal'],
};
const ISO = /^\d{4}-\d{2}-\d{2}T/;
const fmtVal = (v) => (v === null || v === undefined || v === '' ? '—'
  : typeof v === 'boolean' ? (v ? 'Yes' : 'No')
  : typeof v === 'string' && ISO.test(v) ? fmtDateTime(v) : String(v));
const label = (k) => k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const branchList = (r) => r.branches ?? r.data?.branches ?? r.data ?? r;

function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;   // stop spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
}

function Changes({ row }) {
  const keys = [...new Set([...Object.keys(row.old_values || {}), ...Object.keys(row.new_values || {})])];
  return (
    <div className="space-y-1.5 text-sm">
      {keys.map((k) => (
        <p key={k} className="text-charcoal">
          <span className="text-charcoal/55">{label(k)}: </span>
          {row.old_values && k in row.old_values && <><span className="line-through decoration-charcoal/30">{fmtVal(row.old_values[k])}</span> → </>}
          <strong>{fmtVal(row.new_values?.[k])}</strong>
        </p>
      ))}
      {row.reason && <p className="text-charcoal"><span className="text-charcoal/55">Reason: </span>{row.reason}</p>}
      {keys.length === 0 && !row.reason && <p className="text-charcoal/55">No further details.</p>}
    </div>
  );
}

export default function AttendanceAuditPage() {
  const { token } = useAuth();
  const today = todayLocal();
  const [params, setParams] = useSearchParams();
  const type = params.get('type') || '';
  const branchId = params.get('branch_id') || '';
  const from = params.get('from') || shiftDate(today, -30);
  const to = params.get('to') || today;
  const q = params.get('q') || '';
  const page = Number(params.get('page') || 1);
  const setParam = (patch) => setParams((p) => {
    const n = new URLSearchParams(p);
    Object.entries({ page: '', ...patch }).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    return n;
  }, { replace: true });

  const [search, setSearch] = useState(q);
  const [branches, setBranches] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState(null);
  const reqId = useRef(0);

  useEffect(() => { apiService.getBranches(token).then((r) => setBranches(branchList(r))).catch(() => {}); }, [token]);

  useEffect(() => {   // debounce typing in the search box
    const t = setTimeout(() => search !== q && setParam({ q: search }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const r = await apiService.getAttendanceAudit(token, { type, branch_id: branchId, from, to, q, page });
      if (id !== reqId.current) return;
      setData(r);
      setError(null);
    } catch (e) { if (id === reqId.current) setError(errText(e)); }
    finally { if (id === reqId.current) setLoading(false); }
  }, [token, type, branchId, from, to, q, page]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  function exportCsv() {
    const head = ['When', 'Who', 'Action', 'Affected', 'Summary', 'Changes', 'Reason'];
    const lines = (data?.data || []).map((r) => [
      fmtDateTime(r.created_at), r.actor_name, ACTION[r.action]?.[0] || r.action, r.staff_name || '', r.summary,
      Object.keys({ ...r.old_values, ...r.new_values }).map((k) => `${label(k)}: ${fmtVal(r.old_values?.[k])} -> ${fmtVal(r.new_values?.[k])}`).join('; '),
      r.reason || '',
    ].map(csvCell).join(','));
    const blob = new Blob([[head.map(csvCell).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `attendance-audit-${from}-to-${to}-page${page}.csv` });
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const rows = data?.data || [];

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-semibold text-charcoal">Attendance audit log</h1>
        <button type="button" onClick={exportCsv} disabled={!rows.length} className="btn-secondary text-sm disabled:opacity-50">Export this page (CSV)</button>
      </div>
      <p className="text-sm text-charcoal/60">A permanent record of changes. Entries can't be edited or deleted.</p>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-field border border-charcoal/15" role="group" aria-label="Type">
          {TYPES.map(([v, l]) => (
            <button key={v} type="button" onClick={() => setParam({ type: v })}
              className={`px-3 py-1.5 text-sm ${type === v ? 'bg-charcoal text-ivory' : 'bg-ivory text-charcoal'}`}>{l}</button>
          ))}
        </div>
        <input type="date" aria-label="From" value={from} max={to} onChange={(e) => setParam({ from: e.target.value })} className="field-input w-auto" />
        <span className="text-charcoal/50">to</span>
        <input type="date" aria-label="To" value={to} min={from} max={today} onChange={(e) => setParam({ to: e.target.value })} className="field-input w-auto" />
        {branches.length > 1 && (
          <select aria-label="Branch" value={branchId} onChange={(e) => setParam({ branch_id: e.target.value })} className="field-input w-auto">
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <input type="search" aria-label="Search" placeholder="Search name or reason…" value={search} onChange={(e) => setSearch(e.target.value)} className="field-input w-52" />
      </div>

      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      <div className={`overflow-hidden rounded-card border border-charcoal/10 bg-ivory ${loading ? 'opacity-60' : ''}`}>
        {!data && loading && <div className="flex justify-center p-10"><ShoppilotLoader size={44} label="Loading audit log…" /></div>}
        {data && rows.length === 0 && <p className="p-6 text-charcoal/55">Nothing recorded for these filters.</p>}
        {rows.map((r) => {
          const [name, tone] = ACTION[r.action] || [r.action, 'bg-charcoal/5 text-charcoal'];
          const open = openId === r.id;
          return (
            <div key={r.id} className="border-b border-charcoal/10 last:border-0">
              <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : r.id)}
                className="flex w-full flex-wrap items-start justify-between gap-2 p-3 text-left hover:bg-warmcream/40">
                <span className="min-w-0">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{name}</span>
                  <span className="ml-2 text-sm font-medium text-charcoal">{r.summary}</span>
                  <span className="mt-0.5 block text-xs text-charcoal/60">
                    By {r.actor_name}{r.staff_name ? ` · for ${r.staff_name}` : ''}
                  </span>
                </span>
                <span className="whitespace-nowrap text-xs text-charcoal/55">{fmtDateTime(r.created_at)}</span>
              </button>
              {open && <div className="border-t border-charcoal/10 bg-white px-4 py-3"><Changes row={r} /></div>}
            </div>
          );
        })}
      </div>

      {data && data.last_page > 1 && (
        <div className="flex items-center justify-between text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setParam({ page: String(page - 1) })} className="btn-secondary disabled:opacity-40">‹ Newer</button>
          <span className="text-charcoal/60">Page {data.current_page} of {data.last_page}</span>
          <button type="button" disabled={page >= data.last_page} onClick={() => setParam({ page: String(page + 1) })} className="btn-secondary disabled:opacity-40">Older ›</button>
        </div>
      )}
    </div>
  );
}
