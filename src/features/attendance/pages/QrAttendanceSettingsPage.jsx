import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { ForbiddenPage } from '../../../components/ErrorPage';
import ShoppilotLoader from '../../../components/ShoppilotLoader';
import { qrAdminApi } from '../attendanceApi';
import { apiError } from '../attendanceUtils';
import { useDialog } from '../../../contexts/DialogContext';

export default function QrAttendanceSettingsPage() {
  const { token, user } = useAuth();
  const { confirm } = useDialog();
  const { can } = usePermissions();
  const { accountCode } = useParams();
  const [settings, setSettings] = useState(null);
  const [branches, setBranches] = useState([]);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const canManage = can('attendance.qr.manage');
  const canRevoke = can('attendance.qr.revoke');
  const canDisplay = can('attendance.qr.display');

  useEffect(() => {
    Promise.all([
      canManage ? qrAdminApi.settings(token) : Promise.resolve(null),
      qrAdminApi.branches(token),
    ])
      .then(([value, list]) => {
        setSettings(value);
        setBranches(list);
      })
      .catch((requestError) => setMessage(apiError(requestError).message))
      .finally(() => setLoading(false));
  }, [canManage, token]);

  async function updateSetting(setting, value) {
    setBusy(true);
    try {
      setSettings(await qrAdminApi.updateSettings(token, { [setting]: value }));
      setMessage(null);
    } catch (requestError) {
      setMessage(apiError(requestError).message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke(branch) {
    if (!await confirm(`Revoke the QR for ${branch.name}? The current QR stops working immediately and a new one is issued.`, { title: "Revoke branch QR", danger: true, confirmLabel: "Revoke QR" })) return;
    try {
      await qrAdminApi.revoke(token, branch.id);
      setMessage(`New QR issued for ${branch.name}. Displays update within a minute.`);
    } catch (requestError) {
      setMessage(apiError(requestError).message);
    }
  }

  if (user?.role !== 'shop_owner' && !canManage && !canRevoke) return <ForbiddenPage homeTo="/v1" />;
  if (loading) return <div className="flex min-h-[40vh] items-center justify-center"><ShoppilotLoader size={56} label="Loading QR settings…" /></div>;
  if (message && !branches.length) return <p role="alert" className="p-4 text-sm text-charcoal/55">{message}</p>;

  const displayBase = `/${accountCode}/v1/attendance/qr-display`;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-xl font-semibold text-charcoal">QR attendance</h1>
      {message && <p role="status" className="rounded-field bg-warmcream p-3 text-sm text-charcoal/75">{message}</p>}

      {canManage && (
        <section className="card flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-charcoal">Allow QR clock in / out</p>
            <p className="text-sm text-charcoal/55">Each branch has its own QR, renewed every day.</p>
          </div>
          {settings && (
            <button
              type="button"
              disabled={busy}
              onClick={() => updateSetting('enabled', !settings.enabled)}
              aria-pressed={settings.enabled}
              className={settings.enabled ? 'btn-primary' : 'btn-secondary'}
            >
              {busy ? 'Saving…' : settings.enabled ? 'On' : 'Off'}
            </button>
          )}
        </section>
      )}

      {canManage && settings && (
        <section className="card flex items-center justify-between gap-4">
          <div>
            <p className="font-semibold text-charcoal">Allow branch heads to scan</p>
            <p className="text-sm text-charcoal/55">When off, branch heads cannot use QR clock-in or clock-out. Other staff are unaffected.</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => updateSetting('branch_head_qr_enabled', !settings.branch_head_qr_enabled)}
            aria-pressed={settings.branch_head_qr_enabled}
            className={settings.branch_head_qr_enabled ? 'btn-primary' : 'btn-secondary'}
          >
            {busy ? 'Saving…' : settings.branch_head_qr_enabled ? 'Allowed' : 'Blocked'}
          </button>
        </section>
      )}

      <section className="card divide-y divide-charcoal/10 p-0">
        <h2 className="p-4 font-semibold text-charcoal">Branch QR codes</h2>
        {branches.map((branch) => (
          <div key={branch.id} className="flex items-center justify-between gap-3 p-4">
            <span className="font-medium text-charcoal">{branch.name}</span>
            <div className="flex gap-2">
              {canDisplay && <Link to={`${displayBase}?branch=${branch.id}`} className="btn-secondary px-3 py-2 text-sm">Show QR</Link>}
              {canRevoke && <button type="button" onClick={() => revoke(branch)} className="rounded-field border border-coral/30 px-3 py-2 text-sm text-coral hover:bg-coral/10">Revoke</button>}
            </div>
          </div>
        ))}
        {!branches.length && <p className="p-4 text-sm text-charcoal/55">No branches found.</p>}
      </section>
    </div>
  );
}
