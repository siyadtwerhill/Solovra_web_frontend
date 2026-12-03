import { useEffect, useRef, useState } from 'react';
import apiService from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { STATUS_STYLE, errText, fmtDays, rangeLabel, todayLocal } from './attendanceUtils';

export default function LeaveDetailModal({ request, canApprove, onClose, onChanged }) {
  const { token } = useAuth();
  const [mode, setMode] = useState(null);   // null | 'reject' | 'revoke'
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const pending = request.status === 'pending';
  const canRevoke = canApprove && request.status === 'approved' && request.start_date > todayLocal();

  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await fn(); onChanged(); } catch (e) { setError(errText(e)); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="w-full max-w-md space-y-3 rounded-card bg-ivory p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-charcoal">{request.name || 'My leave'}</h2>
            <p className="flex items-center gap-2 text-sm text-charcoal/70">
              <span className="inline-block h-3 w-3 rounded" style={{ background: request.color }} />
              {request.type_name}{request.is_paid ? '' : ' · unpaid'}
            </p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="btn-secondary px-3">✕</button>
        </div>

        <dl className="space-y-1 text-sm text-charcoal">
          <div className="flex justify-between"><dt className="text-charcoal/55">Dates</dt><dd>{rangeLabel(request.start_date, request.end_date, request.half_day)}</dd></div>
          <div className="flex justify-between"><dt className="text-charcoal/55">Length</dt><dd>{fmtDays(request.days)}</dd></div>
          <div className="flex justify-between"><dt className="text-charcoal/55">Status</dt>
            <dd><span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[request.status]}`}>{request.status}</span></dd></div>
          {request.reason && <div><dt className="text-charcoal/55">Reason</dt><dd>{request.reason}</dd></div>}
          {request.decision_note && <div><dt className="text-charcoal/55">Manager note</dt><dd>{request.decision_note}</dd></div>}
        </dl>

        {error && <p role="alert" className="rounded-field bg-coral/10 p-2 text-sm text-coral">{error}</p>}

        {mode && (
          <div className="space-y-2">
            <textarea autoFocus rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder={mode === 'reject' ? 'Reason for rejecting (required)' : 'Reason for cancelling this approved leave (required)'}
              className="field-input" />
            <div className="flex gap-2">
              <button type="button" onClick={() => { setMode(null); setNote(''); }} className="btn-secondary flex-1">Back</button>
              <button type="button" disabled={busy || note.trim().length < 3}
                onClick={() => run(() => (mode === 'reject'
                  ? apiService.decideLeave(token, request.id, { action: 'reject', note: note.trim() })
                  : apiService.revokeLeave(token, request.id, { note: note.trim() })))}
                className="btn-primary flex-1 disabled:opacity-50">{mode === 'reject' ? 'Reject' : 'Revoke leave'}</button>
            </div>
          </div>
        )}

        {!mode && canApprove && pending && (
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode('reject')} className="btn-secondary flex-1">Reject</button>
            <button type="button" disabled={busy} onClick={() => run(() => apiService.decideLeave(token, request.id, { action: 'approve' }))}
              className="btn-primary flex-1 disabled:opacity-50">{busy ? 'Saving…' : 'Approve'}</button>
          </div>
        )}
        {!mode && canRevoke && <button type="button" onClick={() => setMode('revoke')} className="btn-secondary w-full">Revoke approved leave</button>}
      </div>
    </div>
  );
}
