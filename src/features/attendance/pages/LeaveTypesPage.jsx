import { useCallback, useEffect, useState } from 'react';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import { errText, leaveCode } from '../attendanceUtils';

const EMPTY = { name: '', code: '', color: '#7C8C4A', is_paid: true, annual_allowance: '', allow_half_day: true, is_active: true };

export default function LeaveTypesPage() {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setItems(await apiService.getLeaveTypes(token)); setError(null); }
    catch (e) { setError(errText(e)); }
  }, [token]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const body = {
      name: form.name.trim(), code: form.code, color: form.color, is_paid: form.is_paid, allow_half_day: form.allow_half_day,
      annual_allowance: form.annual_allowance === '' ? null : Number(form.annual_allowance),
      is_active: form.is_active,
    };
    try {
      if (form.id) await apiService.updateLeaveType(token, form.id, body);
      else await apiService.createLeaveType(token, body);
      setForm(null);
      await load();
    } catch (err) { setError(errText(err)); }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-xl font-semibold text-charcoal">Leave types</h1>
        <button type="button" onClick={() => setForm({ ...EMPTY })} className="btn-primary">New leave type</button>
      </div>
      <p className="text-sm text-charcoal/60">Changing a type only affects new requests. Existing leave keeps the code, name, colour and paid status it was requested with.</p>
      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      <div className="rounded-card border border-charcoal/10 bg-ivory">
        {items.length === 0 && <p className="p-4 text-charcoal/55">No leave types yet. Create one (for example Annual, Sick, Unpaid).</p>}
        {items.map((t) => (
          <div key={t.id} className={`flex items-center justify-between border-b border-charcoal/10 p-4 last:border-0 ${t.is_active ? '' : 'opacity-50'}`}>
            <div>
              <p className="flex items-center gap-2 font-semibold text-charcoal"><span className="rounded bg-charcoal/10 px-1.5 text-xs font-semibold">{leaveCode(t)}</span><span className="inline-block h-3 w-3 rounded" style={{ background: t.color }} />{t.name}</p>
              <p className="text-sm text-charcoal/60">
                {t.is_paid ? 'Paid' : 'Unpaid'} · {t.annual_allowance === null ? 'Unlimited' : `${t.annual_allowance} days / year`} · {t.allow_half_day ? 'Half days allowed' : 'Full days only'}
              </p>
            </div>
            <button type="button" onClick={() => setForm({ ...t, annual_allowance: t.annual_allowance ?? '' })} className="btn-secondary text-sm">Edit</button>
          </div>
        ))}
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <form onSubmit={save} className="w-full max-w-md space-y-3 rounded-card bg-ivory p-5 shadow-xl">
            <h2 className="font-display text-lg font-semibold text-charcoal">{form.id ? 'Edit leave type' : 'New leave type'}</h2>
            <div className="grid grid-cols-[1fr_6rem] gap-2">
              <input required maxLength={60} placeholder="Name, e.g. Casual leave" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="field-input" />
              <input required maxLength={3} pattern="[A-Z0-9]{1,3}" placeholder="CL" aria-label="Code (max 3)" value={form.code || ''}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })}
                className="field-input text-center font-semibold uppercase" />
            </div>
            <p className="text-xs text-charcoal/55">The code (up to 3 letters or numbers) appears in the leave tables.</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm text-charcoal/70">Colour
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value.toUpperCase() })} className="mt-1 h-10 w-full rounded-field border border-charcoal/15" />
              </label>
              <label className="text-sm text-charcoal/70">Days per year
                <input type="number" min={0} max={366} step={0.5} placeholder="Unlimited" value={form.annual_allowance}
                  onChange={(e) => setForm({ ...form, annual_allowance: e.target.value })} className="field-input mt-1" />
              </label>
            </div>
            {[['is_paid', 'Paid leave'], ['allow_half_day', 'Allow half days'], ...(form.id ? [['is_active', 'Active (staff can request it)']] : [])].map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-sm text-charcoal">
                <input type="checkbox" checked={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} />{label}
              </label>
            ))}
            <div className="flex gap-2">
              <button type="button" onClick={() => setForm(null)} className="btn-secondary flex-1">Cancel</button>
              <button disabled={busy} className="btn-primary flex-1 disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
