const TZ = 'Asia/Yangon';

const inputDateTimeFmt = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

export const fmtTime = (iso) => iso
  ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ }).format(new Date(iso))
  : '—';

export const toLocalInput = (value = new Date()) => inputDateTimeFmt.format(new Date(value)).replace(' ', 'T');

export const fmtDateTime = (iso) => iso
  ? new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(iso))
  : '—';

export const todayLocal = () => toLocalInput().slice(0, 10);

export const shiftDate = (ymd, delta) => {
  const date = new Date(`${ymd}T00:00:00`);
  date.setDate(date.getDate() + delta);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const shiftMonth = (ym, delta) => {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export const monthDates = (ym) => {
  const [year, month] = ym.split('-').map(Number);
  const count = new Date(year, month, 0).getDate();
  return Array.from({ length: count }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
};

export const monthLabel = (ym) =>
  new Date(`${ym}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export const dayLabel = (date) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

export const shortDate = (date) =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export const mondayOf = (ymd) => shiftDate(ymd, -((new Date(`${ymd}T00:00:00`).getDay() + 6) % 7));
export const isoWeekday = (ymd) => ((new Date(`${ymd}T00:00:00`).getDay() + 6) % 7) + 1;
export const hhmm = (time) => String(time).slice(0, 5);
export const ymd = (value) => String(value).slice(0, 10);
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const daysBetween = (a, b) =>
  Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000) + 1;

export const fmtDays = (n) => (n === 0.5 ? 'Half day' : `${n} day${n === 1 ? '' : 's'}`);

export const leaveCode = (x) =>
  x.type_code || x.code || String(x.type_name || x.name || '?').slice(0, 2).toUpperCase();

export const rangeLabel = (a, b, half) =>
  a === b ? `${shortDate(a)}${half ? ` (${half.toUpperCase()})` : ''}` : `${shortDate(a)} – ${shortDate(b)}`;

export const monthEnd = (ym) => {
  const dates = monthDates(ym);
  return dates[dates.length - 1];
};

export const STATUS_STYLE = {
  pending: 'bg-warn/20 text-charcoal',
  approved: 'bg-olive/15 text-olive-dark',
  rejected: 'bg-coral/10 text-coral',
  cancelled: 'bg-charcoal/5 text-charcoal/60',
};

export const errText = (error) => {
  const first = error?.errors && Object.values(error.errors).flat()[0];
  return first || error?.message || 'Something went wrong.';
};

export const minutesBetween = (a, b = new Date()) =>
  Math.max(0, Math.floor((new Date(b) - new Date(a)) / 60000));

export const fmtDuration = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours ? `${hours}h ${remaining}m` : `${remaining}m`;
};

export const extractToken = (text) => {
  const value = String(text).trim();
  const match = value.match(/\/attendance\/scan\/([A-Za-z0-9_-]+)/);
  return match?.[1] ?? (/^[A-Za-z0-9_-]+$/.test(value) ? value : null);
};

export const apiError = (error) => {
  if (Number.isInteger(error?.status)) {
    return {
      code: error.code || 'error',
      message: error.message || 'Something went wrong. Please try again.',
    };
  }

  return {
    code: 'network',
    message: 'Connection problem. Your attendance may not have been recorded. Check your internet and try again.',
  };
};
