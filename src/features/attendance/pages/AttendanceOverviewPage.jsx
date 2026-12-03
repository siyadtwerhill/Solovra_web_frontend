import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import {
  dayLabel, errText, fmtDateTime, fmtDuration, fmtTime, isoWeekday, monthDates, monthLabel, shiftMonth, todayLocal,
} from '../attendanceUtils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const FLAG = {
  late: ['Late', 'bg-warn/20 text-charcoal'],
  early_leave: ['Left early', 'bg-warn/20 text-charcoal'],
  absent: ['Absent', 'bg-coral/10 text-coral'],
  on_leave: ['On leave', 'bg-sky-100 text-sky-900'],
};
const BADGE = {
  working: 'bg-sky-100 text-sky-900',
  completed: 'bg-olive/15 text-olive-dark',
  not_clocked_in: 'bg-charcoal/5 text-charcoal/60',
};
const STATE_LABEL = { working: 'Working', completed: 'Completed', not_clocked_in: 'Not clocked in' };

function Stat({ label, value, warn }) {
  return (
    <div className={`rounded-card border p-4 ${warn && value > 0 ? 'border-warn/50 bg-warn/10' : 'border-charcoal/10 bg-ivory'}`}>
      <p className="font-display text-2xl font-semibold text-charcoal">{value ?? '–'}</p>
      <p className="text-sm text-charcoal/55">{label}</p>
    </div>
  );
}

const T_STATUS = {
  complete: 'bg-olive/15 text-olive-dark border-olive/30',
  working: 'bg-sky-100 text-sky-900 border-sky-300',
  attention: 'bg-warn/30 text-charcoal border-warn/60',
  none: 'border-transparent text-charcoal/40',
  future: 'border-dashed border-charcoal/20 text-charcoal/40',
};
const FLAG_LETTER = { late: 'L', early_leave: 'E', absent: 'A', on_leave: 'V' };
const FLAG_NAME = { late: 'late', early_leave: 'left early', absent: 'absent', on_leave: 'on leave' };
const hoursOf = (minutes) => `${Math.round((minutes / 60) * 10) / 10}`;

function MatrixTable({ matrix, dates, today, staffId, loading, onPick }) {
  const rows = useMemo(
    () => matrix.staff.filter((staff) => !staffId || String(staff.id) === String(staffId)),
    [matrix, staffId],
  );
  const cell = (id, date) => matrix.cells?.[id]?.[date];

  return (
    <div className={`overflow-x-auto rounded-field border border-charcoal/10 ${loading ? 'opacity-60' : ''}`}>
      <table className="min-w-full select-none text-xs">
        <thead className="bg-warmcream/70 text-charcoal/60">
          <tr>
            <th className="sticky left-0 z-20 min-w-[9rem] bg-warmcream p-2 text-left">Staff</th>
            {dates.map((date) => (
              <th key={date} className={`min-w-[2.5rem] p-0 text-center font-medium ${isoWeekday(date) >= 6 ? 'bg-charcoal/[0.04]' : ''}`}>
                <button type="button" onClick={() => onPick(date)} title={dayLabel(date)} className="w-full p-1 hover:bg-charcoal/5">
                  <span className="block text-[10px] uppercase">{WEEKDAYS[isoWeekday(date) - 1][0]}</span>
                  <span className={`inline-block rounded-full px-1 ${date === today ? 'bg-charcoal text-ivory' : ''}`}>{Number(date.slice(8))}</span>
                </button>
              </th>
            ))}
            <th className="sticky right-0 z-20 min-w-[6rem] bg-warmcream p-2 text-right">Month</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((staff) => {
            const total = matrix.totals?.[staff.id];
            return (
              <tr key={staff.id} className="border-t border-charcoal/10">
                <td className="sticky left-0 z-10 bg-ivory p-2 font-medium text-charcoal">{staff.name}</td>
                {dates.map((date) => {
                  const value = cell(staff.id, date);
                  const weekend = isoWeekday(date) >= 6 ? 'bg-charcoal/[0.03]' : '';
                  if (!value) return <td key={date} className={`border-l border-charcoal/5 p-0.5 ${weekend}`} />;
                  const absent = value.flags.includes('absent');
                  const leave = value.flags.includes('on_leave');
                  const tone = absent ? 'bg-coral/15 text-coral border-coral/40'
                    : leave && value.minutes === 0 ? 'bg-sky-100 text-sky-900 border-sky-300'
                    : T_STATUS[value.status];
                  const flagText = value.flags.map((flag) => FLAG_NAME[flag]).join(', ');
                  return (
                    <td key={date} className={`border-l border-charcoal/5 p-0.5 ${weekend}`}>
                      <button type="button" onClick={() => onPick(date)}
                        title={`${staff.name} · ${dayLabel(date)} · ${value.minutes ? `${hoursOf(value.minutes)} h` : 'no hours'}${flagText ? ` · ${flagText}` : ''}${value.open ? ' · open session' : ''}`}
                        aria-label={`${staff.name}, ${dayLabel(date)}: ${value.minutes ? `${hoursOf(value.minutes)} hours` : 'no hours'}${flagText ? `, ${flagText}` : ''}`}
                        className={`flex h-9 w-full flex-col items-center justify-center rounded border ${tone}`}>
                        <span className="font-semibold leading-tight">
                          {value.minutes > 0 ? hoursOf(value.minutes) : leave ? (value.leave_code || 'V') : value.status === 'attention' ? '⚠' : ''}
                        </span>
                        {value.flags.filter((flag) => !(flag === 'on_leave' && value.minutes === 0)).length > 0 && (
                          <span className="text-[9px] font-bold leading-none">
                            {value.flags.filter((flag) => !(flag === 'on_leave' && value.minutes === 0))
                              .map((flag) => (flag === 'on_leave' ? (value.leave_code || 'V') : FLAG_LETTER[flag])).join('')}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
                <td className="sticky right-0 z-10 bg-ivory p-2 text-right text-charcoal">
                  <span className="font-semibold">{hoursOf(total?.minutes || 0)} h</span>
                  <span className="block text-[10px] text-charcoal/55">
                    {total?.days || 0} days{total?.late ? ` · L${total.late}` : ''}{total?.absent ? ` · A${total.absent}` : ''}{total?.on_leave ? ` · V${total.on_leave}` : ''}
                  </span>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && <tr><td colSpan={dates.length + 2} className="p-4 text-charcoal/55">No staff found.</td></tr>}
        </tbody>
        <tfoot>
          <tr className="border-t border-charcoal/10 bg-warmcream/50">
            <th className="sticky left-0 bg-warmcream p-2 text-left font-medium text-charcoal/60">Present</th>
            {dates.map((date) => {
              const count = rows.filter((staff) => (cell(staff.id, date)?.sessions || 0) > 0).length;
              return <td key={date} className="p-1 text-center text-charcoal/60">{count || ''}</td>;
            })}
            <td className="sticky right-0 bg-warmcream" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function DayPanel({ date, branchId, staffId, token, onClose, onOpenFull }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const closeRef = useRef(null);

  useEffect(() => {
    let alive = true;
    apiService.getAttendanceDaily(token, { date, branch_id: branchId })
      .then((r) => alive && setRows(r.data || []))
      .catch((e) => alive && setError(errText(e)));
    return () => { alive = false; };
  }, [token, date, branchId]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  let shown = rows && (staffId ? rows.filter((r) => String(r.staff_id) === String(staffId)) : rows);
  if (shown && issuesOnly) shown = shown.filter((r) => r.flags?.some((flag) => flag !== 'on_leave'));
  const present = rows?.filter((r) => r.sessions.length).length ?? 0;
  const minutes = rows?.reduce((a, r) => a + r.total_work_minutes, 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={dayLabel(date)}
        className="flex h-full w-full max-w-md flex-col bg-ivory shadow-xl" onClick={(e) => e.stopPropagation()}>
        <header className="flex items-start justify-between border-b border-charcoal/10 p-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-charcoal">{dayLabel(date)}</h2>
            {rows && <p className="text-sm text-charcoal/60">{present} present · {fmtDuration(minutes)} worked</p>}
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="btn-secondary px-3">✕</button>
        </header>

        <div className="flex items-center justify-between gap-2 border-b border-charcoal/10 px-4 py-2 text-sm">
          <label className="flex items-center gap-2 text-charcoal/70">
            <input type="checkbox" checked={issuesOnly} onChange={(e) => setIssuesOnly(e.target.checked)} />
            Late / absent / left early only
          </label>
          <button type="button" onClick={onOpenFull} className="font-medium text-olive-dark underline">Open full day</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}
          {!rows && !error && <div className="flex justify-center py-10"><ShoppilotLoader size={44} label="Loading day…" /></div>}
          {shown?.length === 0 && <p className="text-sm text-charcoal/55">Nothing to show.</p>}
          <ul className="space-y-2">
            {shown?.map((r) => (
              <li key={r.staff_id} className="rounded-card border border-charcoal/10 bg-ivory p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-charcoal">{r.name}</p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[r.status]}`}>{STATE_LABEL[r.status]}</span>
                </div>
                {r.shifts?.length > 0 && (
                  <p className="mt-0.5 text-xs text-charcoal/55">
                    Scheduled: {r.shifts.map((s) => `${s.name} ${fmtTime(s.start_at)}–${fmtTime(s.end_at)}`).join(', ')}
                  </p>
                )}
                <p className="mt-1 text-charcoal/70">
                  {r.sessions.length === 0 ? 'No attendance' : r.sessions.map((s) =>
                    `${fmtTime(s.check_in_at)}–${s.check_out_at ? fmtTime(s.check_out_at) : 'now'}`).join(' · ')}
                  {r.total_work_minutes > 0 && <span className="text-charcoal/50"> · {fmtDuration(r.total_work_minutes)}</span>}
                </p>
                {r.flags?.length > 0 && (
                  <div className="mt-1.5 flex gap-1">
                    {r.flags.map((f) => <span key={f} className={`rounded-full px-2 py-0.5 text-xs ${FLAG[f][1]}`}>{FLAG[f][0]}</span>)}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

export default function AttendanceOverviewPage() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const month = params.get('month') || todayLocal().slice(0, 7);
  const branchId = params.get('branch_id') || '';
  const staffId = params.get('staff_id') || '';
  const today = todayLocal();
  const dates = useMemo(() => monthDates(month), [month]);

  const [branches, setBranches] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [calendar, setCalendar] = useState(null);
  const [matrix, setMatrix] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openDay, setOpenDay] = useState(null);
  const [showAllStale, setShowAllStale] = useState(false);
  const reqId = useRef(0);

  const setParam = (patch) => setParams((p) => {
    const n = new URLSearchParams(p);
    n.delete('view');
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    return n;
  });

  useEffect(() => {
    if (!params.has('view')) return;
    const next = new URLSearchParams(params);
    next.delete('view');
    setParams(next, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    apiService.getBranches(token)
      .then((r) => setBranches(r.branches ?? r.data?.branches ?? []))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    apiService.getAttendanceDaily(token, { date: today, branch_id: branchId })
      .then((r) => setStaffList(r.data || []))
      .catch(() => setStaffList([]));
  }, [token, branchId, today]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const [c, d, m] = await Promise.all([
        apiService.getAttendanceCalendar(token, { month, branch_id: branchId, staff_id: staffId }),
        apiService.getAttendanceDashboard(token, { branch_id: branchId }),
        apiService.getAttendanceMatrix(token, { month, branch_id: branchId }),
      ]);
      if (id !== reqId.current) return; // a newer request is in flight
      setCalendar(c);
      setStats(d);
      setMatrix(m);
      setError(null);
    } catch (e) {
      if (id === reqId.current) setError(errText(e));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [token, month, branchId, staffId]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible' && month === todayLocal().slice(0, 7)) load();
    }, 60000);
    return () => clearInterval(id);
  }, [load, month]);

  const goFull = (date) =>
    navigate(`/${user.account_code}/v1/attendance/daily?date=${date}${branchId ? `&branch_id=${branchId}` : ''}`);

  if (!calendar && loading) {
    return <div className="flex min-h-[50vh] items-center justify-center"><ShoppilotLoader size={60} label="Loading attendance overview…" /></div>;
  }

  const sum = (k) => calendar?.days.reduce((a, d) => a + (d[k] || 0), 0) || 0;
  const activeDays = calendar?.days.filter((d) => d.present > 0).length || 0;
  const stale = stats?.stale_sessions || [];
  const visibleStale = showAllStale ? stale : stale.slice(0, 3);
  const isCurrentMonth = month === today.slice(0, 7);
  const currentMatrix = matrix?.month === month && String(matrix?.branch_id ?? '') === String(branchId) ? matrix : null;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-semibold text-charcoal">Attendance overview</h1>
        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 1 && (
            <select aria-label="Branch" value={branchId} onChange={(e) => setParam({ branch_id: e.target.value, staff_id: '' })} className="field-input w-auto">
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          <select aria-label="Staff member" value={staffId} onChange={(e) => setParam({ staff_id: e.target.value })} className="field-input w-auto">
            <option value="">Everyone</option>
            {staffList.map((s) => <option key={s.staff_id} value={s.staff_id}>{s.name}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Present today" value={stats?.present} />
        <Stat label="Not clocked in" value={stats?.not_clocked_in} />
        <Stat label="Open sessions" value={stats?.open_sessions} />
        <Stat label="Needs attention" value={stats?.needs_attention} warn />
      </div>

      {stale.length > 0 && (
        <section className="rounded-card border border-warn/50 bg-warn/10 p-4 text-sm">
          <p className="mb-2 font-semibold text-charcoal">Forgot to clock out ({stale.length})</p>
          <ul className="space-y-1.5">
            {visibleStale.map((s) => (
              <li key={s.session_id} className="flex items-center justify-between gap-3 text-charcoal">
                <span>{s.name} · in {fmtDateTime(s.check_in_at)}</span>
                <button type="button" onClick={() => setOpenDay((s.business_date || s.check_in_at).slice(0, 10))} className="font-medium underline">Review</button>
              </li>
            ))}
          </ul>
          {stale.length > 3 && (
            <button type="button" onClick={() => setShowAllStale(!showAllStale)} className="mt-2 text-xs font-medium underline">
              {showAllStale ? 'Show fewer' : `Show all ${stale.length}`}
            </button>
          )}
        </section>
      )}

      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      <section className="rounded-card border border-charcoal/10 bg-ivory p-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setParam({ month: shiftMonth(month, -1) })} className="btn-secondary px-3" aria-label="Previous month">‹</button>
            <p className="min-w-[9rem] text-center font-semibold text-charcoal">{monthLabel(month)}</p>
            <button type="button" onClick={() => setParam({ month: shiftMonth(month, 1) })} disabled={isCurrentMonth}
              className="btn-secondary px-3 disabled:opacity-40" aria-label="Next month">›</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { setParam({ month: today.slice(0, 7) }); setOpenDay(today); }} className="btn-secondary text-sm">Today</button>
          </div>
        </div>

        {currentMatrix ? (
          <MatrixTable matrix={currentMatrix} dates={dates} today={today} staffId={staffId} loading={loading} onPick={setOpenDay} />
        ) : error ? (
          <p className="p-4 text-sm text-charcoal/60">The attendance table could not be loaded.</p>
        ) : (
          <div className="flex justify-center py-10"><ShoppilotLoader size={44} label="Loading table…" /></div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-charcoal/10 pt-3 text-xs text-charcoal/65">
          <div className="flex flex-wrap gap-3">
            <span>Numbers = hours worked · L late · E left early · A absent · ⚠ open session needs review</span>
            <span>A leave code in a cell means approved leave of that type.</span>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
        <Stat label="Days with attendance" value={activeDays} />
        <Stat label={staffId ? 'Hours worked' : 'Hours worked (all staff)'} value={fmtDuration(sum('total_minutes'))} />
        <Stat label="Late" value={sum('late')} />
        <Stat label="Absent" value={sum('absent')} warn />
        <Stat label="Left early" value={sum('early_leave')} />
      </section>

      {openDay && (
        <DayPanel key={openDay} date={openDay} branchId={branchId} staffId={staffId} token={token}
          onClose={() => setOpenDay(null)} onOpenFull={() => goFull(openDay)} />
      )}
    </div>
  );
}
