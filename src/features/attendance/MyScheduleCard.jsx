import { useEffect, useState } from 'react';
import apiService from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { fmtDateTime, fmtTime } from './attendanceUtils';

export default function MyScheduleCard() {
  const { token } = useAuth();
  const [shifts, setShifts] = useState(null);

  useEffect(() => {
    apiService.getMyShifts(token).then(setShifts).catch(() => setShifts([]));
  }, [token]);

  if (shifts === null) return null;
  return (
    <section className="rounded-card border border-charcoal/10 bg-ivory p-4 shadow-sm">
      <p className="mb-2 text-sm text-charcoal/55">My upcoming shifts</p>
      {shifts.length === 0 ? <p className="text-sm text-charcoal/65">No shifts scheduled.</p> : (
        <ul className="space-y-1.5 text-sm">
          {shifts.slice(0, 5).map((shift) => <li key={shift.id} className="flex justify-between gap-3">
            <span className="font-medium text-charcoal">{shift.name}</span>
            <span className="text-right text-charcoal/65">{fmtDateTime(shift.start_at)} – {fmtTime(shift.end_at)}</span>
          </li>)}
        </ul>
      )}
    </section>
  );
}
