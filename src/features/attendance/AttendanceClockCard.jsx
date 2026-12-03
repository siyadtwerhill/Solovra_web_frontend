import { useState } from 'react';
import ClockFlow from './ClockFlow';
import useMyAttendance from './useMyAttendance';
import { fmtDuration, fmtTime, minutesBetween } from './attendanceUtils';
import ShoppilotLoader from '../../components/ShoppilotLoader';

export default function AttendanceClockCard() {
  const { data, loading, error, refresh } = useMyAttendance();
  const [open, setOpen] = useState(false);

  if (loading) return <div className="card flex min-h-32 items-center justify-center"><ShoppilotLoader size={44} duration={1500} label="Loading attendance…" /></div>;
  if (error || !data) {
    return (
      <div className="card text-sm text-charcoal/70">
        {error || 'Attendance unavailable.'}{' '}
        <button type="button" className="font-semibold text-olive-dark underline" onClick={refresh}>Retry</button>
      </div>
    );
  }

  const working = data.status === 'working';
  const openSession = data.open_session;
  const workedToday = (data.summary?.total_work_minutes || 0)
    + (openSession && !data.needs_review ? minutesBetween(openSession.check_in_at) : 0);

  return (
    <>
      <section className="card" aria-labelledby="attendance-card-title">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p id="attendance-card-title" className="text-sm text-charcoal/55">Today’s attendance</p>
            <p className="mt-1 flex items-center gap-2 font-display text-lg font-semibold text-charcoal">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${working ? 'bg-olive' : 'bg-charcoal/25'}`} />
              {working ? 'Working' : 'Not clocked in'}
            </p>
            {working && openSession && (
              <p className="text-sm text-charcoal/65">Since {fmtTime(openSession.check_in_at)} · {fmtDuration(minutesBetween(openSession.check_in_at))}</p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs text-charcoal/50">Worked today</p>
            <p className="font-semibold tabular-nums text-charcoal">{fmtDuration(workedToday)}</p>
          </div>
        </div>

        {data.needs_review && (
          <p className="mt-3 rounded-field bg-warn/10 p-3 text-sm text-charcoal">
            You have an unclosed session from a previous day. Ask your manager to review it before clocking again.
          </p>
        )}

        <button type="button" disabled={data.needs_review} onClick={() => setOpen(true)} className="btn-primary mt-4 w-full py-3">
          {working ? 'Scan QR to clock out' : 'Scan QR to clock in'}
        </button>

        {data.today?.length > 0 && (
          <ul className="mt-4 space-y-2 border-t border-charcoal/10 pt-3 text-sm text-charcoal/70">
            {data.today.map((session) => (
              <li key={session.id} className="flex justify-between gap-3">
                <span>{fmtTime(session.check_in_at)} – {session.check_out_at ? fmtTime(session.check_out_at) : 'now'}</span>
                <span>{session.check_out_at ? fmtDuration(minutesBetween(session.check_in_at, session.check_out_at)) : 'working'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {open && <ClockFlow onClose={() => { setOpen(false); refresh(); }} onDone={refresh} />}
    </>
  );
}
