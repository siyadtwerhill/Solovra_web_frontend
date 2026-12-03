import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import { usePermissions } from '../../../hooks/usePermissions';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import { errText, fmtDateTime, fmtDuration, fmtTime, shiftDate, todayLocal } from '../attendanceUtils';
import ManualAttendanceModal from '../ManualAttendanceModal';
import SessionDetailsModal from '../SessionDetailsModal';

const STATUS = {
  working: ['Working', 'bg-olive/10 text-olive-dark'],
  completed: ['Completed', 'bg-charcoal/5 text-charcoal/70'],
  not_clocked_in: ['Not clocked in', 'bg-warn/10 text-charcoal'],
  late: ['Late', 'bg-warn/10 text-charcoal'],
  absent: ['Absent', 'bg-coral/10 text-coral'],
  on_leave: ['On leave', 'bg-sky-100 text-sky-900'],
};

export default function DailyAttendancePage() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') || todayLocal();
  const branchId = params.get('branch_id') || '';
  const [statusFilter, setStatusFilter] = useState('all');
  const [branches, setBranches] = useState([]);
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [manual, setManual] = useState(null);
  const [sessionId, setSessionId] = useState(null);

  const setParam = (key, value) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  };

  useEffect(() => {
    apiService.getBranches(token)
      .then((response) => setBranches(response.branches ?? response.data?.branches ?? []))
      .catch(() => {});
  }, [token]);

  const load = useCallback(async () => {
    try {
      const [dashboard, daily] = await Promise.all([
        apiService.getAttendanceDashboard(token, { date, branch_id: branchId }),
        apiService.getAttendanceDaily(token, { date, branch_id: branchId, search }),
      ]);
      setStats(dashboard);
      setRows(daily.data || []);
      setError(null);
    } catch (requestError) {
      setError(errText(requestError));
    } finally {
      setLoading(false);
    }
  }, [token, date, branchId, search]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  const refreshAfterSave = () => {
    setManual(null);
    setSessionId(null);
    load();
  };
  const shownRows = statusFilter === 'all' ? rows : ['late', 'absent', 'on_leave'].includes(statusFilter)
    ? rows.filter((row) => row.flags?.includes(statusFilter))
    : rows.filter((row) => row.status === statusFilter);
  const dateLabel = new Date(`${date}T12:00:00+06:30`).toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="font-display text-xl font-semibold text-charcoal">{dateLabel}</h1>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setParam('date', shiftDate(date, -1))} className="btn-secondary px-3" aria-label="Previous day">‹</button>
        <input type="date" value={date} max={todayLocal()} onChange={(event) => setParam('date', event.target.value)} className="field-input w-auto" />
        <button type="button" disabled={date >= todayLocal()} onClick={() => setParam('date', shiftDate(date, 1))} className="btn-secondary px-3 disabled:opacity-40" aria-label="Next day">›</button>
        {branches.length > 1 && (
          <select aria-label="Branch" value={branchId} onChange={(event) => setParam('branch_id', event.target.value)} className="field-input w-auto">
            <option value="">All branches</option>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        )}
        <input type="search" placeholder="Search staff…" value={search} onChange={(event) => setSearch(event.target.value)} className="field-input min-w-[10rem] flex-1" />
      </div>

      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      {stats?.stale_sessions?.length > 0 && (
        <section className="rounded-card border border-warn/40 bg-warn/10 p-4 text-sm">
          <p className="mb-2 font-semibold text-charcoal">Forgot to clock out</p>
          <ul className="space-y-2">
            {stats.stale_sessions.map((session) => (
              <li key={session.session_id} className="flex flex-wrap items-center justify-between gap-2 text-charcoal">
                <span>{session.name} · clocked in {fmtDateTime(session.check_in_at)}</span>
                {can('attendance.manual.create') && (
                  <button type="button" onClick={() => setManual({ staff: { staff_id: session.staff_id, name: session.name }, action: 'clock_out' })} className="btn-secondary px-3 py-1.5">
                    Resolve
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        {[
          ['all', 'All'], ['working', 'Working'], ['completed', 'Completed'], ['not_clocked_in', 'Not clocked in'],
          ['late', 'Late'], ['absent', 'Absent'], ['on_leave', 'On leave'],
        ].map(([key, label]) => (
          <button key={key} type="button" onClick={() => setStatusFilter(key)}
            className={`rounded-full border px-3 py-1 ${statusFilter === key ? 'border-charcoal bg-charcoal text-ivory' : 'border-charcoal/15 bg-ivory text-charcoal/70'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-card border border-charcoal/10 bg-ivory">
        <table className="min-w-full text-sm">
          <thead className="bg-warmcream/70 text-left text-charcoal/55">
            <tr><th className="p-3">Staff</th><th className="p-3">Sessions</th><th className="p-3">Total</th><th className="p-3">Status</th><th className="p-3" /></tr>
          </thead>
          <tbody>
            {loading && <tr><td className="p-4" colSpan={5}><div className="flex justify-center py-6"><ShoppilotLoader size={44} duration={1500} label="Loading attendance…" /></div></td></tr>}
            {!loading && shownRows.length === 0 && <tr><td className="p-4 text-charcoal/55" colSpan={5}>No staff found.</td></tr>}
            {!loading && shownRows.map((row) => (
              <tr key={row.staff_id} className="border-t border-charcoal/10 align-top">
                <td className="p-3 font-medium text-charcoal">
                  {row.name}
                  {row.shifts?.length > 0 && <p className="mt-1 text-xs font-normal text-charcoal/55">
                    {row.shifts.map((shift) => `${shift.name} ${fmtTime(shift.start_at)}–${fmtTime(shift.end_at)}`).join(', ')}
                  </p>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {row.flags?.includes('late') && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-xs text-charcoal">Late</span>}
                    {row.flags?.includes('early_leave') && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-xs text-charcoal">Left early</span>}
                    {row.flags?.includes('absent') && <span className="rounded-full bg-coral/10 px-2 py-0.5 text-xs text-coral">Absent</span>}
                    {row.flags?.includes('on_leave') && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-900">On leave</span>}
                  </div>
                </td>
                <td className="p-3 text-charcoal/70">
                  {row.sessions.length === 0 ? '—' : row.sessions.map((session) => (
                    <button key={session.id} type="button" onClick={() => setSessionId(session.id)} className="block underline-offset-2 hover:underline">
                      {fmtTime(session.check_in_at)} – {session.check_out_at ? fmtTime(session.check_out_at) : 'now'}
                    </button>
                  ))}
                </td>
                <td className="p-3 text-charcoal/70">{fmtDuration(row.total_work_minutes)}</td>
                <td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS[row.status]?.[1]}`}>{STATUS[row.status]?.[0] || row.status}</span></td>
                <td className="p-3 text-right">
                  {can('attendance.manual.create') && (
                    <button type="button" onClick={() => setManual({ staff: row, action: row.status === 'working' ? 'clock_out' : 'clock_in' })} className="btn-secondary px-3 py-1.5">
                      Record
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {manual && <ManualAttendanceModal staff={manual.staff} action={manual.action} onClose={() => setManual(null)} onSaved={refreshAfterSave} />}
      {sessionId && <SessionDetailsModal sessionId={sessionId} canCorrect={can('attendance.correct')} onClose={() => setSessionId(null)} onChanged={load} />}
    </div>
  );
}
