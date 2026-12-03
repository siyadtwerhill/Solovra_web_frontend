import { useCallback, useEffect, useState } from 'react';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import { usePermissions } from '../../../hooks/usePermissions';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import { errText, hhmm } from '../attendanceUtils';

const EMPTY = { name: '', start_time: '08:00', end_time: '16:00', grace_minutes: 10, branch_id: '' };

function branchList(response) {
  return response.branches ?? response.data?.branches ?? response.data ?? response;
}

export default function ShiftTemplatesPage() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const [items, setItems] = useState([]);
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const manage = can('attendance.shift.manage');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await apiService.getShiftTemplates(token));
      setError(null);
    } catch (requestError) {
      setError(errText(requestError));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    apiService.getBranches(token).then((response) => setBranches(branchList(response))).catch(() => {});
    return () => clearTimeout(timer);
  }, [load, token]);

  const branchName = (id) => branches.find((branch) => String(branch.id) === String(id))?.name;

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const body = {
        name: form.name.trim(), start_time: form.start_time, end_time: form.end_time,
        grace_minutes: Number(form.grace_minutes),
      };
      if (form.id) await apiService.updateShiftTemplate(token, form.id, body);
      else await apiService.createShiftTemplate(token, { ...body, branch_id: form.branch_id || null });
      setForm(null);
      await load();
    } catch (requestError) {
      setError(errText(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(template) {
    try {
      await apiService.updateShiftTemplate(token, template.id, { is_active: !template.is_active });
      await load();
    } catch (requestError) {
      setError(errText(requestError));
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-xl font-semibold text-charcoal">Shift templates</h1>
        {manage && <button type="button" onClick={() => setForm({ ...EMPTY })} className="btn-primary">New shift</button>}
      </div>
      <p className="text-sm text-charcoal/60">Template changes apply to future assignments. Existing schedules keep their original times.</p>
      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      <div className="divide-y divide-charcoal/10 rounded-card border border-charcoal/10 bg-ivory">
        {loading && <div className="flex justify-center p-8"><ShoppilotLoader size={48} duration={1500} label="Loading shift templates…" /></div>}
        {!loading && items.length === 0 && <p className="p-4 text-sm text-charcoal/55">No shift templates yet.</p>}
        {!loading && items.map((template) => (
          <div key={template.id} className={`flex items-center justify-between gap-4 p-4 ${template.is_active ? '' : 'opacity-55'}`}>
            <div>
              <p className="font-semibold text-charcoal">{template.name}</p>
              <p className="text-sm text-charcoal/60">
                {hhmm(template.start_time)} – {hhmm(template.end_time)}{template.end_time <= template.start_time && ' (next day)'}
                {' · '}{template.grace_minutes} min grace · {template.branch_id ? branchName(template.branch_id) || 'One branch' : 'All branches'}
              </p>
            </div>
            {manage && <div className="flex gap-2">
              <button type="button" onClick={() => setForm({
                ...template, start_time: hhmm(template.start_time), end_time: hhmm(template.end_time),
              })} className="btn-secondary px-3 py-1.5 text-sm">Edit</button>
              <button type="button" onClick={() => toggle(template)} className="btn-secondary px-3 py-1.5 text-sm">
                {template.is_active ? 'Disable' : 'Enable'}
              </button>
            </div>}
          </div>
        ))}
      </div>

      {form && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
        <form onSubmit={save} className="w-full max-w-md space-y-3 rounded-card bg-ivory p-5 shadow-xl">
          <h2 className="font-display text-lg font-semibold text-charcoal">{form.id ? 'Edit shift' : 'New shift'}</h2>
          <input required maxLength={80} placeholder="Name, e.g. Morning" value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })} className="field-input w-full" />
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm text-charcoal/65">Start
              <input type="time" required value={form.start_time}
                onChange={(event) => setForm({ ...form, start_time: event.target.value })} className="field-input mt-1 w-full" />
            </label>
            <label className="text-sm text-charcoal/65">End
              <input type="time" required value={form.end_time}
                onChange={(event) => setForm({ ...form, end_time: event.target.value })} className="field-input mt-1 w-full" />
            </label>
          </div>
          {form.end_time <= form.start_time && <p className="text-xs text-charcoal/55">This shift finishes the next day.</p>}
          <label className="block text-sm text-charcoal/65">Grace period (minutes)
            <input type="number" min={0} max={120} required value={form.grace_minutes}
              onChange={(event) => setForm({ ...form, grace_minutes: event.target.value })} className="field-input mt-1 w-full" />
          </label>
          {!form.id && branches.length > 1 && <label className="block text-sm text-charcoal/65">Branch
            <select value={form.branch_id} onChange={(event) => setForm({ ...form, branch_id: event.target.value })} className="field-input mt-1 w-full">
              <option value="">All branches</option>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm(null)} className="btn-secondary flex-1">Cancel</button>
            <button disabled={busy} className="btn-primary flex-1 disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      </div>}
    </div>
  );
}
