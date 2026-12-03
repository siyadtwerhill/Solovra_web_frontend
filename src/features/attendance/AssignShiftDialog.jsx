import { useState } from 'react';
import apiService from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { WEEKDAYS, errText, hhmm, todayLocal } from './attendanceUtils';

const REASON = {
  in_past: 'already started or in the past',
  overlap: 'overlaps another shift',
  template_not_for_branch: 'belongs to a different branch',
};

export default function AssignShiftDialog({ staffList, templates, initial, onClose, onDone }) {
  const { token } = useAuth();
  const [staffIds, setStaffIds] = useState(initial.staffIds || []);
  const [templateId, setTemplateId] = useState(templates[0]?.id || '');
  const [from, setFrom] = useState(initial.from || todayLocal());
  const [to, setTo] = useState(initial.to || initial.from || todayLocal());
  const [weekdays, setWeekdays] = useState(initial.weekdays || [1, 2, 3, 4, 5]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const toggle = (list, setList, value) => setList(list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await apiService.assignShifts(token, {
        staff_ids: staffIds, template_id: Number(templateId), from, to, weekdays,
      });
      setResult(response);
      onDone();
    } catch (requestError) {
      setError(errText(requestError));
    } finally {
      setBusy(false);
    }
  }

  const skipped = (result?.skipped || []).reduce((counts, item) => ({
    ...counts, [item.reason]: (counts[item.reason] || 0) + 1,
  }), {});

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <form onSubmit={submit} className="max-h-[90vh] w-full max-w-md space-y-3 overflow-y-auto rounded-card bg-ivory p-5 shadow-xl">
        <h2 className="font-display text-lg font-semibold text-charcoal">Assign shifts</h2>
        {result ? <div className="space-y-2 text-sm">
          <p className="rounded-field bg-olive/10 p-3 text-olive-dark">{result.created} shift(s) created.</p>
          {Object.entries(skipped).map(([reason, count]) => <p key={reason} className="text-charcoal/65">
            {count} skipped: {REASON[reason] || reason}
          </p>)}
          <button type="button" onClick={onClose} className="btn-primary w-full">Done</button>
        </div> : <>
          <label className="block text-sm text-charcoal/65">Shift
            <select required value={templateId} onChange={(event) => setTemplateId(event.target.value)} className="field-input mt-1 w-full">
              {templates.map((template) => <option key={template.id} value={template.id}>
                {template.name} ({hhmm(template.start_time)}–{hhmm(template.end_time)})
              </option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm text-charcoal/65">From
              <input type="date" required min={todayLocal()} value={from}
                onChange={(event) => { setFrom(event.target.value); if (to < event.target.value) setTo(event.target.value); }}
                className="field-input mt-1 w-full" />
            </label>
            <label className="text-sm text-charcoal/65">To
              <input type="date" required min={from} value={to} onChange={(event) => setTo(event.target.value)} className="field-input mt-1 w-full" />
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Weekdays">
            {WEEKDAYS.map((weekday, index) => <button type="button" key={weekday}
              onClick={() => toggle(weekdays, setWeekdays, index + 1)}
              className={`rounded-full border px-3 py-1 text-sm ${weekdays.includes(index + 1) ? 'border-charcoal bg-charcoal text-ivory' : 'border-charcoal/15 bg-ivory text-charcoal'}`}>
              {weekday}
            </button>)}
          </div>
          <div className="max-h-48 overflow-y-auto rounded-field border border-charcoal/10">
            {staffList.map((staff) => <label key={staff.staff_id} className="flex items-center gap-2 border-b border-charcoal/10 p-2 last:border-0">
              <input type="checkbox" checked={staffIds.includes(staff.staff_id)}
                onChange={() => toggle(staffIds, setStaffIds, staff.staff_id)} />
              <span className="text-sm text-charcoal">{staff.name}</span>
            </label>)}
          </div>
          {error && <p role="alert" className="rounded-field bg-coral/10 p-2 text-sm text-coral">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
            <button disabled={busy || !staffIds.length || !weekdays.length || !templateId}
              className="btn-primary flex-1 disabled:opacity-50">
              {busy ? 'Assigning…' : `Assign (${staffIds.length})`}
            </button>
          </div>
        </>}
      </form>
    </div>
  );
}
