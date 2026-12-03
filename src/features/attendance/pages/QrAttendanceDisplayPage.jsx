import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useSearchParams } from 'react-router-dom';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import { useAuth } from '../../../contexts/AuthContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { ForbiddenPage } from '../../../components/ErrorPage';
import { qrAdminApi } from '../attendanceApi';
import { apiError, fmtTime } from '../attendanceUtils';

export default function QrAttendanceDisplayPage() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const [searchParams] = useSearchParams();
  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(true);
  const [branchId, setBranchId] = useState(null);
  const [qr, setQr] = useState(null);
  const [error, setError] = useState(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    qrAdminApi.branches(token)
      .then((list) => {
        setBranches(list);
        const requested = Number(searchParams.get('branch'));
        if (requested && list.some((branch) => Number(branch.id) === requested)) {
          setBranchId(requested);
        } else if (list.length === 1) {
          setBranchId(Number(list[0].id));
        }
      })
      .catch((requestError) => setError(apiError(requestError).message))
      .finally(() => setBranchesLoading(false));
  }, [token, searchParams]);

  const load = useCallback(async () => {
    if (!branchId) return;
    try {
      setQr(await qrAdminApi.display(token, branchId));
      setError(null);
      setOnline(true);
    } catch (requestError) {
      const issue = apiError(requestError);
      if (issue.code === 'network') setOnline(false);
      else {
        setQr(null);
        setError(issue.message);
      }
    }
  }, [branchId, token]);

  useEffect(() => {
    // Fetch now, then refresh periodically and after the screen resumes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const interval = setInterval(load, 60_000);
    const onVisibility = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load]);

  useEffect(() => {
    if (!navigator.wakeLock) return undefined;
    let lock;
    navigator.wakeLock.request('screen').then((value) => { lock = value; }).catch(() => {});
    return () => { lock?.release().catch(() => {}); };
  }, []);

  if (!can('attendance.qr.display')) return <ForbiddenPage homeTo="/v1" />;

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-4 p-4 text-center">
      {branches.length > 1 && (
        <label className="w-full text-left text-sm text-charcoal/70">
          Branch
          <select
            className="mt-1 w-full rounded-field border border-charcoal/15 bg-ivory p-3 text-charcoal"
            value={branchId || ''}
            onChange={(event) => {
              setQr(null);
              setError(null);
              setBranchId(Number(event.target.value) || null);
            }}
          >
            <option value="">Select a branch…</option>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
      )}

      {error && <p role="alert" className="w-full rounded-field bg-warn/10 p-3 text-sm text-charcoal">{error}</p>}
      {branchesLoading && <ShoppilotLoader size={48} duration={1500} label="Loading branches…" />}
      {!branchesLoading && !branches.length && !error && <p className="text-sm text-charcoal/55">No branches are available.</p>}

      {qr && (
        <>
          <h1 className="font-display text-2xl font-semibold text-charcoal">{qr.branch.name}</h1>
          <p className="text-charcoal/65">
            {new Date(`${qr.date}T12:00:00+06:30`).toLocaleDateString('en-GB', {
              weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
            })}
          </p>
          <div className="rounded-card border border-charcoal/10 bg-white p-5 shadow-soft">
            <QRCodeSVG value={qr.url} size={280} level="M" includeMargin />
          </div>
          <p className="text-sm text-charcoal/65">Scan to clock in or out</p>
          <p className="text-xs text-charcoal/45">Valid until {fmtTime(qr.valid_until)}</p>
          {!online && <p role="status" className="text-xs text-warn">Connection lost. Showing the last QR code.</p>}
          <button type="button" onClick={() => document.documentElement.requestFullscreen?.()} className="btn-secondary">
            Full screen
          </button>
        </>
      )}
      {!branchId && branches.length > 1 && <p className="text-sm text-charcoal/55">Choose a branch to display its QR.</p>}
      {!qr && !error && branchId && (online
        ? <ShoppilotLoader size={48} duration={1500} label="Loading branch QR…" />
        : <p className="text-sm text-charcoal/55">Could not load a QR while offline.</p>)}
    </div>
  );
}
