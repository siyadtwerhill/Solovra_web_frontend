import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { attendanceApi } from './attendanceApi';

export default function useMyAttendance() {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [, setTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      setData(await attendanceApi.me(token));
      setError(null);
    } catch {
      setError('Could not load attendance.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const id = setInterval(() => setTick((tick) => tick + 1), 60000);
    return () => clearInterval(id);
  }, []);

  return { data, loading, error, refresh };
}
