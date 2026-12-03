import { useState } from 'react';
import apiService from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { daysBetween, errText, fmtDays, leaveCode, todayLocal } from './attendanceUtils';

export default function LeaveRequestDialog({ types, balances, staffList, onClose, onDone }) {
  const { token } = useAuth();
  const managerRequest = Array.isArray(staffList);
  const active = types.filter((t) => t.is_active);
  const [form, setForm] = useState({
    staff_id: staffList?.[0]?.staff_id || '', leave_type_id: active[0]?.id || '',
    start_date: todayLocal(), end_date: todayLocal(), half_day: '', reason: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const type = active.find((t) => t.id === Number(form.leave_type_id));
  const single = form.start_date === form.end_date;
  const halfAllowed = !!type?.allow_half_day && single;
  const half = halfAllowed ? form.half_day : '';
  const valid = form.end_date >= form.start_date;
  const days = !valid ? 0 : half ? 0.5 : daysBetween(form.start_date, form.end_date);
  const bal = balances.find((b) => b.leave_type_id === type?.id);
  const over = bal && bal.remaining !== null && days > bal.remaining;
  const crossYear = form.start_date.slice(0, 4) !== form.end_date.slice(0, 4);

  const set = (k) => (e) => setForm((f) => {
    const next = { ...f, [k]: e.target.value };
    if (k === 'start_date' && next.end_date < next.start_date) next.end_date = next.start_date;
    if (k === 'start_date' || k === 'end_date') next.half_day = '';
    return next;
  });

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        leave_type_id: Number(form.leave_type_id), start_date: form.start_date, end_date: form.end_date,
        half_day: half || null, reason: form.reason.trim() || null,
      };
      if (managerRequest) {
        await apiService.requestLeaveForStaff(token, { ...payload, staff_id: Number(form.staff_id) });
      } else {
        await apiService.requestLeave(token, payload);
      }
      onDone();
    } catch (err) { setError(errText(err)); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <form onSubmit={submit} className="w-full max-w-md space-y-3 rounded-card bg-ivory p-5 shadow-xl">
        <h2 className="font-display text-lg font-semibold text-charcoal">{managerRequest ? 'Create leave request' : 'Request leave'}</h2>

        {managerRequest && (
          <label className="block text-sm text-charcoal/70">Staff member
            <select required value={form.staff_id} onChange={set('staff_id')} className="field-input mt-1">
              {staffList.map((staff) => <option key={staff.staff_id} value={staff.staff_id}>{staff.name}</option>)}
            </select>
          </label>
        )}

        <label className="block text-sm text-charcoal/70">Leave type
          <select required value={form.leave_type_id} onChange={set('leave_type_id')} className="field-input mt-1">
            {active.map((t) => <option key={t.id} value={t.id}>{leaveCode(t)} · {t.name}{t.is_paid ? '' : ' (unpaid)'}</option>)}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm text-charcoal/70">From
            <input type="date" required min={todayLocal()} value={form.start_date} onChange={set('start_date')} className="field-input mt-1" />
          </label>
          <label className="text-sm text-charcoal/70">To
            <input type="date" required min={form.start_date} value={form.end_date} onChange={set('end_date')} className="field-input mt-1" />
          </label>
        </div>

        {halfAllowed && (
          <label className="block text-sm text-charcoal/70">Part of the day
            <select value={form.half_day} onChange={set('half_day')} className="field-input mt-1">
              <option value="">Full day</option>
              <option value="am">Morning only</option>
              <option value="pm">Afternoon only</option>
            </select>
          </label>
        )}

        <label className="block text-sm text-charcoal/70">Reason (optional)
          <textarea rows={2} maxLength={500} value={form.reason} onChange={set('reason')} className="field-input mt-1" />
        </label>

        <div className="rounded-field bg-warmcream/60 p-2.5 text-sm text-charcoal">
          <p><strong>{valid ? fmtDays(days) : '—'}</strong> requested{bal?.allowance != null && <> · {bal.remaining} of {bal.allowance} day(s) left this year</>}</p>
          {over && <p className="mt-1 text-coral">This is more than your remaining balance.</p>}
          {crossYear && <p className="mt-1 text-coral">Split leave that crosses New Year into two requests.</p>}
        </div>

        {error && <p role="alert" className="rounded-field bg-coral/10 p-2 text-sm text-coral">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button disabled={busy || !valid || !type || over || crossYear || (managerRequest && staffList.length === 0)} className="btn-primary flex-1 disabled:opacity-50">
            {busy ? 'Sending…' : managerRequest ? 'Create pending request' : 'Send request'}
          </button>
        </div>
      </form>
    </div>
  );
}
