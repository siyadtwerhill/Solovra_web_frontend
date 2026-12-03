import { useCallback, useEffect, useState } from 'react';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import LeaveRequestDialog from '../LeaveRequestDialog';
import { STATUS_STYLE, errText, fmtDays, leaveCode, rangeLabel, todayLocal } from '../attendanceUtils';
import { useDialog } from '../../../contexts/DialogContext';

export default function MyLeavePage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const [data, setData] = useState(null);
  const [types, setTypes] = useState([]);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const today = todayLocal();

  const load = useCallback(async () => {
    try {
      const [my, t] = await Promise.all([apiService.getMyLeave(token), apiService.getLeaveTypes(token)]);
      setData(my);
      setTypes(t);
      setError(null);
    } catch (e) { setError(errText(e)); }
  }, [token]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function cancel(r) {
    if (!await confirm(`Cancel your ${r.type_name} leave?`, { title: "Cancel leave request", danger: true, confirmLabel: "Cancel request" })) return;
    setBusyId(r.id);
    try { await apiService.cancelLeave(token, r.id); await load(); }
    catch (e) { setError(errText(e)); }
    setBusyId(null);
  }

  if (!data && !error) return <div className="flex min-h-[50vh] items-center justify-center"><ShoppilotLoader size={56} label="Loading leave…" /></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-charcoal">My leave</h1>
        <button type="button" onClick={() => setOpen(true)} disabled={!types.some((t) => t.is_active)} className="btn-primary disabled:opacity-50">Request leave</button>
      </div>
      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}
      {types.length > 0 && !types.some((t) => t.is_active) && <p className="rounded-field bg-warn/10 p-3 text-sm text-charcoal">No leave types are set up yet. Ask your owner.</p>}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {data?.balances.map((b) => (
          <div key={b.leave_type_id} className="rounded-card border border-charcoal/10 bg-ivory p-4">
            <p className="flex items-center gap-2 font-medium text-charcoal"><span className="rounded bg-charcoal/10 px-1.5 text-xs font-semibold">{leaveCode(b)}</span><span className="inline-block h-3 w-3 rounded" style={{ background: b.color }} />{b.name}{!b.is_paid && <span className="text-xs text-charcoal/50">unpaid</span>}</p>
            {b.allowance === null ? (
              <p className="mt-1 text-sm text-charcoal/60">Unlimited · {b.used} day(s) taken this year</p>
            ) : (
              <>
                <p className="mt-1 text-sm text-charcoal/70"><strong className="text-charcoal">{b.remaining}</strong> of {b.allowance} days left</p>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-charcoal/10" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (b.used / b.allowance) * 100)}%`, background: b.color }} />
                  <span style={{ width: `${Math.min(100, (b.pending / b.allowance) * 100)}%`, background: `${b.color}66` }} />
                </div>
                <p className="mt-1 text-xs text-charcoal/50">{b.used} used · {b.pending} waiting for approval</p>
              </>
            )}
          </div>
        ))}
      </div>

      <section className="rounded-card border border-charcoal/10 bg-ivory">
        <h2 className="border-b border-charcoal/10 p-3 font-semibold text-charcoal">My requests</h2>
        {data?.requests.length === 0 && <p className="p-4 text-sm text-charcoal/55">You haven't requested any leave yet.</p>}
        {data?.requests.map((r) => {
          const cancellable = r.status === 'pending' || (r.status === 'approved' && r.start_date > today);
          return (
            <div key={r.id} className="flex items-start justify-between gap-3 border-b border-charcoal/10 p-3 text-sm last:border-0">
              <div>
                <p className="flex items-center gap-2 font-medium text-charcoal">
                  <span className="inline-block h-3 w-3 rounded" style={{ background: r.color }} /><span className="rounded bg-charcoal/10 px-1.5 text-xs font-semibold">{leaveCode(r)}</span>{r.type_name}
                  <span className={`rounded-full px-2 py-0.5 text-xs capitalize ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                </p>
                <p className="text-charcoal/70">{rangeLabel(r.start_date, r.end_date, r.half_day)} · {fmtDays(r.days)}</p>
                {r.decision_note && <p className="text-xs text-charcoal/55">Manager: {r.decision_note}</p>}
              </div>
              {cancellable && <button type="button" disabled={busyId === r.id} onClick={() => cancel(r)} className="btn-secondary text-xs disabled:opacity-50">Cancel</button>}
            </div>
          );
        })}
      </section>

      {open && <LeaveRequestDialog types={types} balances={data?.balances || []} onClose={() => setOpen(false)} onDone={() => { setOpen(false); load(); }} />}
    </div>
  );
}
