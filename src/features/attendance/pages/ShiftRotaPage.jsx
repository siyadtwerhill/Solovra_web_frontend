import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import apiService from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';
import { usePermissions } from '../../../hooks/usePermissions';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import AssignShiftDialog from '../AssignShiftDialog';
import { useDialog } from '../../../contexts/DialogContext';
import {
  WEEKDAYS, dayLabel, errText, fmtTime, hhmm, isoWeekday, mondayOf, monthDates, monthLabel,
  shiftDate, shiftMonth, shortDate, todayLocal, ymd,
} from '../attendanceUtils';

const PALETTE = [
  'bg-sky-100 text-sky-900 border-sky-300',
  'bg-olive/15 text-olive-dark border-olive/40',
  'bg-amber-100 text-amber-900 border-amber-300',
  'bg-violet-100 text-violet-900 border-violet-300',
  'bg-rose-100 text-rose-900 border-rose-300',
  'bg-teal-100 text-teal-900 border-teal-300',
];
const hashIdx = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h) % PALETTE.length; };
const colorOf = (a) => PALETTE[hashIdx(a.template_id ?? a.name)];
const abbr = (name) => name.trim().slice(0, 2).toUpperCase();
const hoursOf = (a) => (new Date(a.end_at) - new Date(a.start_at)) / 3600000;
const REASON = {
  in_past: 'in the past', overlap: 'overlaps another shift', template_not_for_branch: 'shift is for another branch',
};
const describe = (created, skipped) => {
  const by = skipped.reduce((a, s) => ({ ...a, [s.reason]: (a[s.reason] || 0) + 1 }), {});
  return [`${created} added`, ...Object.entries(by).map(([k, n]) => `${n} skipped (${REASON[k] || k})`)].join(' · ');
};
const branchList = (r) => r.branches ?? r.data?.branches ?? r.data ?? r;

export default function ShiftRotaPage() {
  const { confirm } = useDialog();
  const { token } = useAuth();
  const { can } = usePermissions();
  const manage = can('attendance.shift.manage');
  const today = todayLocal();

  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'month' ? 'month' : 'week';
  const anchor = params.get('d') || today;
  const branchId = params.get('branch_id') || '';
  const compact = view === 'month';
  const setParam = (patch) => setParams((p) => {
    const n = new URLSearchParams(p);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    return n;
  });

  const dates = useMemo(() => (view === 'week'
    ? Array.from({ length: 7 }, (_, i) => shiftDate(mondayOf(anchor), i))
    : monthDates(anchor.slice(0, 7))), [view, anchor]);

  const [branches, setBranches] = useState([]);
  const [staffAll, setStaffAll] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [search, setSearch] = useState('');
  const [tool, setTool] = useState(null);   // { type: 'template', id } | { type: 'erase' } | null
  const [drag, setDrag] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const dragRef = useRef(null);
  const commitRef = useRef(() => {});
  const toastTimer = useRef(null);
  const reqId = useRef(0);

  const flash = (tone, text) => {
    setToast({ tone, text });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  };

  useEffect(() => {
    apiService.getBranches(token).then((r) => setBranches(branchList(r))).catch(() => {});
    apiService.getShiftTemplates(token).then((t) => setTemplates(t.filter((x) => x.is_active))).catch(() => {});
  }, [token]);

  useEffect(() => {
    apiService.getAttendanceDaily(token, { date: today, branch_id: branchId })
      .then((r) => setStaffAll(r.data || [])).catch(() => setStaffAll([]));
  }, [token, branchId, today]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const data = await apiService.getShiftAssignments(token, { from: dates[0], to: dates[dates.length - 1], branch_id: branchId });
      if (id !== reqId.current) return;
      setRows(data);
      setError(null);
    } catch (e) {
      if (id === reqId.current) setError(errText(e));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [token, dates, branchId]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setTool(null);
    const up = () => dragRef.current && commitRef.current();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerup', up); };
  }, []);

  const shown = useMemo(() => staffAll
    .filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name)), [staffAll, search]);

  const byCell = useMemo(() => {
    const m = new Map();
    rows.forEach((a) => {
      const k = `${a.staff_id}|${ymd(a.shift_date)}`;
      m.set(k, [...(m.get(k) || []), a]);
    });
    return m;
  }, [rows]);

  const totals = useMemo(() => {
    const t = new Map();
    rows.forEach((a) => {
      const cur = t.get(a.staff_id) || { n: 0, h: 0 };
      t.set(a.staff_id, { n: cur.n + 1, h: cur.h + hoursOf(a) });
    });
    return t;
  }, [rows]);

  const coverage = useMemo(() => {
    const c = new Map();
    rows.forEach((a) => {
      const k = ymd(a.shift_date);
      c.set(k, (c.get(k) || new Set()).add(a.staff_id));
    });
    return c;
  }, [rows]);

  // ---- painting ----
  const canPaint = (date) => manage && tool && date >= today;
  const rect = drag && {
    r1: Math.min(drag.r1, drag.r2), r2: Math.max(drag.r1, drag.r2),
    c1: Math.min(drag.c1, drag.c2), c2: Math.max(drag.c1, drag.c2),
  };
  const inRect = (r, c) => rect && r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2;

  function startDrag(r, c, e) {
    if (!canPaint(dates[c]) || busy) return;
    e.preventDefault();
    dragRef.current = { r1: r, c1: c, r2: r, c2: c };
    setDrag(dragRef.current);
  }
  function extendDrag(r, c) {
    if (!dragRef.current) return;
    dragRef.current = { ...dragRef.current, r2: r, c2: c };
    setDrag(dragRef.current);
  }

  useEffect(() => {
    commitRef.current = async () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d || !tool || busy) return;
    const r1 = Math.min(d.r1, d.r2), r2 = Math.max(d.r1, d.r2);
    const ds = dates.slice(Math.min(d.c1, d.c2), Math.max(d.c1, d.c2) + 1).filter((x) => x >= today);
    const staff = shown.slice(r1, r2 + 1);
    if (!ds.length) return flash('warn', "Past days can't be changed.");
    setBusy(true);
    try {
      if (tool.type === 'erase') {
        const ids = new Set(staff.map((s) => s.staff_id));
        const targets = rows.filter((a) => ids.has(a.staff_id) && ds.includes(ymd(a.shift_date)) && new Date(a.start_at) > new Date());
        const res = await Promise.allSettled(targets.map((a) => apiService.deleteShiftAssignment(token, a.id)));
        const ok = res.filter((x) => x.status === 'fulfilled').length;
        flash(ok === targets.length ? 'ok' : 'warn', `${ok} shift(s) removed${ok < targets.length ? `, ${targets.length - ok} failed` : ''}`);
      } else {
        const r = await apiService.assignShifts(token, {
          staff_ids: staff.map((s) => s.staff_id), template_id: tool.id,
          from: ds[0], to: ds[ds.length - 1], weekdays: [1, 2, 3, 4, 5, 6, 7],
        });
        flash(r.created ? 'ok' : 'warn', describe(r.created, r.skipped));
      }
    } catch (e) {
      flash('warn', errText(e));
    }
    setBusy(false);
      load();
    };
  });

  async function removeOne(a) {
    if (!await confirm(`Remove ${a.name} shift?`, { title: "Remove shift", danger: true, confirmLabel: "Remove shift" })) return;
    try { await apiService.deleteShiftAssignment(token, a.id); load(); }
    catch (e) { setError(errText(e)); }
  }

  async function copyLastWeek() {
    if (busy) return;
    setBusy(true);
    try {
      const ws = mondayOf(anchor);
      const prev = await apiService.getShiftAssignments(token, { from: shiftDate(ws, -7), to: shiftDate(ws, -1), branch_id: branchId });
      const groups = {};
      prev.forEach((a) => {
        if (!a.template_id) return;
        const k = `${a.template_id}|${ymd(a.shift_date)}`;
        (groups[k] ||= new Set()).add(a.staff_id);
      });
      const keys = Object.keys(groups);
      if (!keys.length) { flash('warn', 'Last week has no shifts to copy.'); setBusy(false); return; }
      const res = await Promise.allSettled(keys.map((k) => {
        const [tid, date] = k.split('|');
        const target = shiftDate(date, 7);
        return apiService.assignShifts(token, { staff_ids: [...groups[k]], template_id: Number(tid), from: target, to: target, weekdays: [isoWeekday(target)] });
      }));
      const created = res.reduce((a, x) => a + (x.status === 'fulfilled' ? x.value.created : 0), 0);
      const skipped = res.flatMap((x) => (x.status === 'fulfilled' ? x.value.skipped : []));
      flash(created ? 'ok' : 'warn', describe(created, skipped));
    } catch (e) { flash('warn', errText(e)); }
    setBusy(false);
    load();
  }

  const step = (dir) => setParam({ d: view === 'week' ? shiftDate(anchor, 7 * dir) : `${shiftMonth(anchor.slice(0, 7), dir)}-01` });
  const title = view === 'week' ? `${shortDate(dates[0])} – ${shortDate(dates[6])}` : monthLabel(anchor.slice(0, 7));
  const colMin = compact ? 'min-w-[2.25rem]' : 'min-w-[7.5rem]';

  return (
    <div className="mx-auto max-w-[100rem] space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-semibold text-charcoal">Shift rota</h1>
        {manage && (
          <button type="button" disabled={!templates.length}
            onClick={() => setDialog({ staffIds: [], from: today, to: shiftDate(today, 6) })}
            className="btn-primary disabled:opacity-50">Assign with pattern</button>
        )}
      </div>

      {!templates.length && <p className="rounded-field bg-warn/10 p-3 text-sm text-charcoal">Create a shift template first.</p>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-field border border-charcoal/15" role="group" aria-label="View">
          {['week', 'month'].map((v) => (
            <button key={v} type="button" onClick={() => setParam({ view: v === 'week' ? '' : v })}
              className={`px-3 py-1.5 text-sm capitalize ${view === v ? 'bg-charcoal text-ivory' : 'bg-ivory text-charcoal'}`}>{v}</button>
          ))}
        </div>
        <button type="button" onClick={() => step(-1)} className="btn-secondary px-3" aria-label="Previous">‹</button>
        <p className="min-w-[10rem] text-center font-semibold text-charcoal">{title}</p>
        <button type="button" onClick={() => step(1)} className="btn-secondary px-3" aria-label="Next">›</button>
        <button type="button" onClick={() => setParam({ d: '' })} className="btn-secondary text-sm">Today</button>
        {branches.length > 1 && (
          <select aria-label="Branch" value={branchId} onChange={(e) => setParam({ branch_id: e.target.value })} className="field-input w-auto">
            <option value="">All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <input type="search" aria-label="Search staff" placeholder="Search staff…" value={search}
          onChange={(e) => setSearch(e.target.value)} className="field-input w-40" />
        {manage && view === 'week' && (
          <button type="button" disabled={busy} onClick={copyLastWeek} className="btn-secondary text-sm disabled:opacity-50">Copy last week</button>
        )}
      </div>

      {manage && templates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-card border border-charcoal/10 bg-ivory p-2 text-sm">
          <span className="px-1 text-charcoal/60">Paint:</span>
          {templates.map((t) => {
            const on = tool?.type === 'template' && tool.id === t.id;
            return (
              <button key={t.id} type="button" aria-pressed={on} onClick={() => setTool(on ? null : { type: 'template', id: t.id })}
                className={`rounded-field border px-2.5 py-1 ${PALETTE[hashIdx(t.id)]} ${on ? 'ring-2 ring-charcoal' : ''}`}>
                <span className="font-semibold">{abbr(t.name)}</span> {t.name} · {hhmm(t.start_time)}–{hhmm(t.end_time)}
              </button>
            );
          })}
          <button type="button" aria-pressed={tool?.type === 'erase'} onClick={() => setTool(tool?.type === 'erase' ? null : { type: 'erase' })}
            className={`rounded-field border border-coral/40 bg-coral/10 px-2.5 py-1 text-coral ${tool?.type === 'erase' ? 'ring-2 ring-charcoal' : ''}`}>
            Eraser
          </button>
          <span className="ml-auto text-xs text-charcoal/55">
            {tool ? 'Click or drag across the grid. Esc to stop.' : 'Pick a shift, then click or drag on the grid.'}
          </span>
        </div>
      )}

      {toast && (
        <p role="status" className={`rounded-field p-2.5 text-sm ${toast.tone === 'ok' ? 'bg-olive/15 text-olive-dark' : 'bg-warn/15 text-charcoal'}`}>{toast.text}</p>
      )}
      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      <div className={`overflow-x-auto rounded-card border border-charcoal/10 bg-ivory ${busy || loading ? 'opacity-70' : ''}`}>
        <table className={`min-w-full select-none text-sm ${tool ? 'cursor-crosshair' : ''}`}>
          <thead className="bg-warmcream/70 text-charcoal/60">
            <tr>
              <th className="sticky left-0 z-10 min-w-[9rem] bg-warmcream p-2 text-left">Staff</th>
              {dates.map((d) => {
                const wk = isoWeekday(d);
                return (
                  <th key={d} title={dayLabel(d)}
                    className={`${colMin} p-1 text-center font-medium ${wk >= 6 ? 'bg-charcoal/[0.04]' : ''} ${d === today ? 'text-charcoal' : ''}`}>
                    <span className="block text-[10px] uppercase">{compact ? WEEKDAYS[wk - 1][0] : WEEKDAYS[wk - 1]}</span>
                    <span className={`inline-block rounded-full px-1.5 ${d === today ? 'bg-charcoal text-ivory' : ''}`}>{Number(d.slice(8))}</span>
                  </th>
                );
              })}
              <th className="sticky right-0 min-w-[5.5rem] bg-warmcream p-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr><td colSpan={dates.length + 2} className="p-6"><div className="flex justify-center"><ShoppilotLoader size={44} label="Loading shift rota…" /></div></td></tr>
            )}
            {shown.map((s, r) => {
              const t = totals.get(s.staff_id);
              return (
                <tr key={s.staff_id} className="border-t border-charcoal/10 align-top">
                  <td className="sticky left-0 z-10 bg-ivory p-2 font-medium text-charcoal">{s.name}</td>
                  {dates.map((d, c) => {
                    const items = byCell.get(`${s.staff_id}|${d}`) || [];
                    const past = d < today;
                    return (
                      <td key={d} role="gridcell"
                        aria-label={`${s.name}, ${dayLabel(d)}: ${items.length ? items.map((a) => a.name).join(', ') : 'no shift'}`}
                        onPointerDown={(e) => startDrag(r, c, e)} onPointerEnter={() => extendDrag(r, c)}
                        className={`${colMin} border-l border-charcoal/5 p-0.5 ${isoWeekday(d) >= 6 ? 'bg-charcoal/[0.03]' : ''} ${past ? 'opacity-55' : ''} ${inRect(r, c) ? '!bg-olive/25 ring-1 ring-inset ring-olive' : ''}`}>
                        {items.map((a) => (compact ? (
                          <span key={a.id} title={`${a.name} ${fmtTime(a.start_at)}–${fmtTime(a.end_at)}`}
                            className={`mb-0.5 block rounded border px-0.5 text-center text-[10px] font-semibold ${colorOf(a)}`}>{abbr(a.name)}</span>
                        ) : (
                          <div key={a.id} className={`mb-1 flex items-start justify-between gap-1 rounded-field border p-1.5 text-xs ${colorOf(a)}`}>
                            <span>{a.name}<br />{fmtTime(a.start_at)}–{fmtTime(a.end_at)}</span>
                            {manage && !tool && new Date(a.start_at) > new Date() && (
                              <button type="button" onClick={() => removeOne(a)} aria-label={`Remove ${a.name} shift`}>✕</button>
                            )}
                          </div>
                        )))}
                        {!compact && manage && !tool && templates.length > 0 && !past && items.length === 0 && (
                          <button type="button" onClick={() => setDialog({ staffIds: [s.staff_id], from: d, to: d, weekdays: [isoWeekday(d)] })}
                            aria-label={`Assign shift to ${s.name} on ${dayLabel(d)}`}
                            className="w-full rounded-field border border-dashed border-charcoal/20 py-1 text-xs text-charcoal/40 hover:text-charcoal">+</button>
                        )}
                      </td>
                    );
                  })}
                  <td className="sticky right-0 bg-ivory p-2 text-right text-xs text-charcoal/70">
                    {t ? <>{t.n} shifts<br />{Math.round(t.h * 10) / 10} h</> : '—'}
                  </td>
                </tr>
              );
            })}
            {!loading && shown.length === 0 && <tr><td colSpan={dates.length + 2} className="p-4 text-charcoal/55">No staff found.</td></tr>}
          </tbody>
          <tfoot>
            <tr className="border-t border-charcoal/10 bg-warmcream/50 text-xs">
              <th className="sticky left-0 bg-warmcream p-2 text-left font-medium text-charcoal/60">Staff on shift</th>
              {dates.map((d) => {
                const n = coverage.get(d)?.size || 0;
                return (
                  <td key={d} className={`p-1 text-center ${n === 0 && d >= today ? 'bg-warn/20 font-semibold text-charcoal' : 'text-charcoal/60'}`}
                    title={n === 0 && d >= today ? 'Nobody scheduled' : ''}>{n}</td>
                );
              })}
              <td className="sticky right-0 bg-warmcream" />
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="text-xs text-charcoal/50">
        Highlighted days in the bottom row have nobody scheduled. Past days are locked. On touch screens, tap a cell to paint it; use "Assign with pattern" for ranges.
      </p>

      {dialog && <AssignShiftDialog staffList={staffAll} templates={templates} initial={dialog}
        onClose={() => setDialog(null)} onDone={load} />}
    </div>
  );
}
