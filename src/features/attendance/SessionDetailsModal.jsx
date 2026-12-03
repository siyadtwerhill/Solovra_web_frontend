import { useCallback, useEffect, useState } from 'react';
import apiService from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import ShoppilotLoader from '../../components/ShoppilotLoader';
import { errText, fmtDateTime, toLocalInput } from './attendanceUtils';

export default function SessionDetailsModal({ sessionId, canCorrect, onClose, onChanged }) {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ occurred_at: '', reason: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await apiService.getAttendanceSessionHistory(token, sessionId));
      setError(null);
    } catch (requestError) {
      setError(errText(requestError));
    }
  }, [token, sessionId]);

  useEffect(() => {
    // Load the server audit timeline when this session is opened.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  function startEdit(event) {
    const lastAdjustment = event.adjustments?.at(-1);
    setEditing(event);
    setForm({ occurred_at: toLocalInput(lastAdjustment?.new_value || event.occurred_at), reason: '' });
    setError(null);
  }

  async function saveCorrection(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await apiService.correctAttendanceEvent(token, editing.id, {
        occurred_at: form.occurred_at,
        reason: form.reason.trim(),
      });
      setEditing(null);
      await load();
      onChanged?.();
    } catch (requestError) {
      setError(errText(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/60 p-4 sm:items-center">
      <section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card border border-charcoal/10 bg-ivory p-5 shadow-soft">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-charcoal">Session history</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-charcoal/55">✕</button>
        </div>

        {error && <p role="alert" className="mb-3 rounded-field bg-coral/10 p-2 text-sm text-coral">{error}</p>}
        {!data && !error && <div className="flex justify-center py-8"><ShoppilotLoader size={48} duration={1500} label="Loading session history…" /></div>}

        {data && (
          <ol className="space-y-3">
            {data.events.map((event) => {
              const lastAdjustment = event.adjustments?.at(-1);
              return (
                <li key={event.id} className="rounded-field border border-charcoal/10 p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-charcoal">
                        {event.event_type === 'clock_in' ? 'Clock in' : 'Clock out'} · {fmtDateTime(lastAdjustment?.new_value || event.occurred_at)}
                      </p>
                      <p className="text-charcoal/55">{event.source === 'qr' ? 'QR scan' : 'Entered by manager'} · by {event.recorder?.name || '—'}</p>
                      {event.metadata?.reason && <p className="text-charcoal/55">Reason: {event.metadata.reason}</p>}
                    </div>
                    {canCorrect && !editing && (
                      <button type="button" onClick={() => startEdit(event)} className="btn-secondary px-2.5 py-1 text-xs">Correct</button>
                    )}
                  </div>

                  {event.adjustments?.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t border-charcoal/10 pt-2 text-xs text-charcoal/65">
                      <li>Originally recorded: {fmtDateTime(event.occurred_at)}</li>
                      {event.adjustments.map((adjustment) => (
                        <li key={adjustment.id}>
                          {fmtDateTime(adjustment.old_value)} → {fmtDateTime(adjustment.new_value)} by {adjustment.adjuster?.name || '—'}
                          {' '}({fmtDateTime(adjustment.adjusted_at)}): {adjustment.reason}
                        </li>
                      ))}
                    </ul>
                  )}

                  {editing?.id === event.id && (
                    <form onSubmit={saveCorrection} className="mt-3 space-y-2 border-t border-charcoal/10 pt-3">
                      <label className="block text-sm text-charcoal/65">
                        Corrected time (Yangon)
                        <input type="datetime-local" required value={form.occurred_at} max={toLocalInput()}
                          onChange={(inputEvent) => setForm((current) => ({ ...current, occurred_at: inputEvent.target.value }))}
                          className="field-input mt-1 w-full" />
                      </label>
                      <label className="block text-sm text-charcoal/65">
                        Reason
                        <textarea required minLength={3} maxLength={500} rows={2} placeholder="Reason for correction"
                          value={form.reason} onChange={(inputEvent) => setForm((current) => ({ ...current, reason: inputEvent.target.value }))}
                          className="field-input mt-1 w-full" />
                      </label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditing(null)} className="btn-secondary flex-1">Cancel</button>
                        <button disabled={busy} className="btn-primary flex-1 disabled:opacity-50">{busy ? 'Saving…' : 'Save correction'}</button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
