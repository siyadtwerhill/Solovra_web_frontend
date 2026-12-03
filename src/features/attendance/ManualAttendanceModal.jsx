import { useState } from 'react';
import apiService from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { errText, toLocalInput } from './attendanceUtils';

function idempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function ManualAttendanceModal({ staff, action, onClose, onSaved }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ action, occurred_at: toLocalInput(), reason: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiService.recordManualAttendance(token, {
        staff_id: staff.staff_id,
        action: form.action,
        occurred_at: form.occurred_at,
        reason: form.reason.trim(),
        idempotency_key: idempotencyKey(),
      });
      onSaved();
    } catch (requestError) {
      setError(errText(requestError));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/60 p-4 sm:items-center">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-card border border-charcoal/10 bg-ivory p-5 shadow-soft">
        <h2 className="font-display text-lg font-semibold text-charcoal">Record attendance for {staff.name}</h2>

        <label className="block text-sm text-charcoal/65">
          Action
          <select value={form.action} onChange={update('action')} className="field-input mt-1 w-full">
            <option value="clock_in">Clock in</option>
            <option value="clock_out">Clock out</option>
          </select>
        </label>

        <label className="block text-sm text-charcoal/65">
          Actual time (Yangon)
          <input type="datetime-local" required value={form.occurred_at} max={toLocalInput()} onChange={update('occurred_at')} className="field-input mt-1 w-full" />
        </label>

        <label className="block text-sm text-charcoal/65">
          Reason (required)
          <textarea required minLength={3} maxLength={500} value={form.reason} onChange={update('reason')} rows={3}
            placeholder="e.g. Forgot to scan, phone battery died" className="field-input mt-1 w-full" />
        </label>

        {error && <p role="alert" className="rounded-field bg-coral/10 p-2 text-sm text-coral">{error}</p>}

        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button disabled={busy} className="btn-primary flex-1 disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
