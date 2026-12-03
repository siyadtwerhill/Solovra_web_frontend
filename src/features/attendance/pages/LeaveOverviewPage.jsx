import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import { usePermissions } from '../../../hooks/usePermissions';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import LeaveDetailModal from '../LeaveDetailModal';
import LeaveRequestDialog from '../LeaveRequestDialog';
import {
  STATUS_STYLE, WEEKDAYS, dayLabel, errText, fmtDays, isoWeekday, leaveCode, monthDates, monthEnd, monthLabel,
  rangeLabel, shiftMonth, todayLocal,
} from '../attendanceUtils';

const branchList = (r) => r.branches ?? r.data?.branches ?? r.data ?? r;
const tint = (c, a = '40') => `${c}${a}`;

export default function LeaveOverviewPage() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const canApprove = can('attendance.leave.approve');
  const today = todayLocal();

  const [params, setParams] = useSearchParams();
  const month = params.get('month') || today.slice(0, 7);
  const branchId = params.get('branch_id') || '';
  const setParam = (patch) => setParams((p) => {
    const n = new URLSearchParams(p);
    n.delete('view');
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    return n;
  }, { replace: true });

  useEffect(() => {
    if (!params.has('view')) return;
    const next = new URLSearchParams(params);
    next.delete('view');
    setParams(next, { replace: true });
  }, [params, setParams]);

  const [branches, setBranches] = useState([]);
  const [staff, setStaff] = useState([]);
  const [ov, setOv] = useState(null);
  const [pending, setPending] = useState([]);
  const [types, setTypes] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState(null);
  const [quickBusy, setQuickBusy] = useState(null);
  const reqId = useRef(0);

  const dates = useMemo(() => monthDates(month), [month]);

  useEffect(() => {
    apiService.getBranches(token).then((r) => setBranches(branchList(r))).catch(() => {});
    apiService.getLeaveTypes(token).then(setTypes).catch((e) => setError(errText(e)));
  }, [token]);

  useEffect(() => {
    apiService.getAttendanceDaily(token, { date: today, branch_id: branchId })
      .then((r) => setStaff((r.data || []).sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setStaff([]));
  }, [token, branchId, today]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const [o, p] = await Promise.all([
        apiService.getLeaveOverview(token, { from: `${month}-01`, to: monthEnd(month), branch_id: branchId }),
        apiService.getLeaveRequests(token, { status: 'pending', branch_id: branchId }),
      ]);
      if (id !== reqId.current) return;
      setOv(o);
      setPending(p.data || []);
      setError(null);
    } catch (e) { if (id === reqId.current) setError(errText(e)); }
    finally { if (id === reqId.current) setLoading(false); }
  }, [token, month, branchId]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const cellMap = useMemo(() => {
    const m = new Map();
    (ov?.requests || []).forEach((r) => {
      dates.forEach((d) => {
        if (d < r.start_date || d > r.end_date) return;
        const k = `${r.staff_id}|${d}`;
        if (!m.has(k) || (m.get(k).status !== 'approved' && r.status === 'approved')) m.set(k, r);
      });
    });
    return m;
  }, [ov, dates]);

  const legend = useMemo(() => {
    const seen = new Map();
    (ov?.requests || []).forEach((r) => seen.set(r.type_name, { color: r.color, code: leaveCode(r) }));
    return [...seen.entries()];
  }, [ov]);

  const dayRequests = (d) => (ov?.requests || []).filter((r) => d >= r.start_date && d <= r.end_date);

  async function quickApprove(r) {
    setQuickBusy(r.id);
    try { await apiService.decideLeave(token, r.id, { action: 'approve' }); await load(); }
    catch (e) { setError(errText(e)); }
    setQuickBusy(null);
  }

  const afterChange = () => { setDetail(null); load(); };
  const isCurrent = month === today.slice(0, 7);

  const Chip = ({ r, onClick }) => (
    <button type="button" onClick={onClick} className="flex w-full items-center justify-between gap-2 rounded-field border border-charcoal/10 bg-ivory p-2 text-left text-sm">
      <span><span className="font-medium text-charcoal">{r.name}</span><br />
        <span className="text-xs text-charcoal/60">{r.type_name} · {rangeLabel(r.start_date, r.end_date, r.half_day)}</span></span>
      <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${STATUS_STYLE[r.status]}`}>{r.status}</span>
    </button>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-semibold text-charcoal">Leave</h1>
        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 1 && (
            <select aria-label="Branch" value={branchId} onChange={(e) => setParam({ branch_id: e.target.value })} className="field-input w-auto">
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          {canApprove && <button type="button" onClick={() => setCreateOpen(true)} disabled={!staff.length || !types.some((t) => t.is_active)} className="btn-primary disabled:opacity-50">Create leave</button>}
        </div>
      </div>

      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      {pending.length > 0 && (
        <section className="rounded-card border border-warn/50 bg-warn/10 p-4">
          <p className="mb-2 font-semibold text-charcoal">Waiting for approval ({pending.length})</p>
          <ul className="space-y-1.5">
            {pending.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="text-charcoal"><strong>{r.name}</strong> · {r.type_name} · {rangeLabel(r.start_date, r.end_date, r.half_day)} · {fmtDays(r.days)}</span>
                <span className="flex gap-1.5">
                  <button type="button" onClick={() => setDetail(r)} className="btn-secondary text-xs">Review</button>
                  {canApprove && <button type="button" disabled={quickBusy === r.id} onClick={() => quickApprove(r)} className="btn-primary text-xs disabled:opacity-50">Approve</button>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setParam({ month: shiftMonth(month, -1) })} className="btn-secondary px-3" aria-label="Previous month">‹</button>
        <p className="min-w-[9rem] text-center font-semibold text-charcoal">{monthLabel(month)}</p>
        <button type="button" onClick={() => setParam({ month: shiftMonth(month, 1) })} className="btn-secondary px-3" aria-label="Next month">›</button>
        {!isCurrent && <button type="button" onClick={() => setParam({ month: '' })} className="btn-secondary text-sm">This month</button>}
      </div>

      {!ov && loading && <div className="flex justify-center py-10"><ShoppilotLoader size={48} label="Loading leave…" /></div>}

      {ov && (
        <section className={`overflow-x-auto rounded-card border border-charcoal/10 bg-ivory ${loading ? 'opacity-60' : ''}`}>
          <table className="min-w-full select-none text-xs">
            <thead className="bg-warmcream/70 text-charcoal/60">
              <tr>
                <th className="sticky left-0 z-10 min-w-[9rem] bg-warmcream p-2 text-left">Staff</th>
                {dates.map((d) => (
                  <th key={d} className={`min-w-[2.5rem] p-0 text-center font-medium ${isoWeekday(d) >= 6 ? 'bg-charcoal/[0.04]' : ''}`}>
                    <button type="button" onClick={() => setDayOpen(d)} title={dayLabel(d)} className="w-full p-1 hover:bg-charcoal/5">
                      <span className="block text-[10px] uppercase">{WEEKDAYS[isoWeekday(d) - 1][0]}</span>
                      <span className={`inline-block rounded-full px-1 ${d === today ? 'bg-charcoal text-ivory' : ''}`}>{Number(d.slice(8))}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.staff_id} className="border-t border-charcoal/10">
                  <td className="sticky left-0 z-10 bg-ivory p-2 font-medium text-charcoal">{s.name}</td>
                  {dates.map((d) => {
                    const r = cellMap.get(`${s.staff_id}|${d}`);
                    return (
                      <td key={d} className={`border-l border-charcoal/5 p-0.5 ${isoWeekday(d) >= 6 ? 'bg-charcoal/[0.03]' : ''}`}>
                        {r && (
                          <button type="button" onClick={() => setDetail(r)}
                            title={`${r.type_name} · ${rangeLabel(r.start_date, r.end_date, r.half_day)} · ${r.status}`}
                            aria-label={`${s.name}, ${dayLabel(d)}: ${r.type_name}, ${r.status}`}
                            className="flex h-8 w-full flex-col items-center justify-center rounded border font-semibold leading-none text-charcoal"
                            style={{
                              borderColor: r.color,
                              background: r.status === 'approved'
                                ? tint(r.color, '55')
                                : `repeating-linear-gradient(45deg, ${tint(r.color, '55')}, ${tint(r.color, '55')} 3px, transparent 3px, transparent 6px)`,
                            }}>
                            <span className="text-[10px]">{leaveCode(r)}</span>
                            {r.half_day && <span className="text-[8px]">{r.half_day.toUpperCase()}</span>}
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {staff.length === 0 && <tr><td colSpan={dates.length + 1} className="p-4 text-charcoal/55">No staff found.</td></tr>}
            </tbody>
            <tfoot>
              <tr className="border-t border-charcoal/10 bg-warmcream/50 text-xs">
                <th className="sticky left-0 bg-warmcream p-2 text-left font-medium text-charcoal/60">Off</th>
                {dates.map((d) => <td key={d} className="p-1 text-center text-charcoal/60">{ov.days[d]?.approved || ''}</td>)}
              </tr>
            </tfoot>
          </table>
        </section>
      )}

      {ov && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-charcoal/65">
          {legend.map(([name, { color, code }]) => (
            <span key={name} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded border" style={{ background: tint(color, '55'), borderColor: color }} /><strong>{code}</strong> {name}</span>
          ))}
          <span className="flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded border border-charcoal/40" style={{ background: 'repeating-linear-gradient(45deg,#0002,#0002 3px,transparent 3px,transparent 6px)' }} />Striped = waiting for approval
          </span>
        </div>
      )}

      {dayOpen && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={() => setDayOpen(null)}>
          <aside role="dialog" aria-modal="true" aria-label={dayLabel(dayOpen)} className="flex h-full w-full max-w-sm flex-col bg-ivory shadow-xl" onClick={(e) => e.stopPropagation()}>
            <header className="flex items-center justify-between border-b border-charcoal/10 p-4">
              <h2 className="font-display text-lg font-semibold text-charcoal">{dayLabel(dayOpen)}</h2>
              <button type="button" onClick={() => setDayOpen(null)} aria-label="Close" className="btn-secondary px-3">✕</button>
            </header>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {dayRequests(dayOpen).length === 0 && <p className="text-sm text-charcoal/55">Nobody is on leave.</p>}
              {dayRequests(dayOpen).map((r) => <Chip key={r.id} r={r} onClick={() => setDetail(r)} />)}
            </div>
          </aside>
        </div>
      )}

      {detail && <LeaveDetailModal request={detail} canApprove={canApprove} onClose={() => setDetail(null)} onChanged={afterChange} />}
      {createOpen && <LeaveRequestDialog types={types} balances={[]} staffList={staff} onClose={() => setCreateOpen(false)} onDone={() => { setCreateOpen(false); load(); }} />}
    </div>
  );
}
