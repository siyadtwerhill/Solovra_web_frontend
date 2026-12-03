import { useCallback, useEffect, useState } from "react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import PlanUsage from "../../components/PlanUsage";
import { useDialog } from "../../contexts/DialogContext";

export default function BranchesPage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const { can } = usePermissions();

  const [branches, setBranches] = useState([]);
  const [quota, setQuota] = useState(null);
  const [branchModeEnabled, setBranchModeEnabled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiService.getBranches(token);
      setBranches(data.branches);
      setQuota(data.quota ?? null);
      setBranchModeEnabled(Boolean(data.branch_mode_enabled));
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // Initial branch list fetch is asynchronous; updates follow the API response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function handleDelete(branch) {
    if (!await confirm(`Delete ${branch.name}?`, { title: "Delete branch", danger: true, confirmLabel: "Delete branch" })) return;
    try {
      await apiService.deleteBranch(token, branch.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Branches</h1>
          <p className="mt-1 text-sm text-charcoal/60">{branches.length} branches</p>
          <PlanUsage label="Plan limit" used={quota?.used} limit={quota?.limit} />
        </div>
        {branchModeEnabled && can("branches.create") && (
          <button
            onClick={() => { setEditingBranch(null); setDrawerOpen(true); }}
            className="rounded-field bg-olive px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-olive-dark"
          >
            + Add Branch
          </button>
        )}
      </div>

      {!branchModeEnabled && <p className="mt-4 text-sm text-charcoal/60">Multiple branch operations require a plan with the Branches module and a limit of at least two branches.</p>}

      {error && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}

      <div className="mt-6 overflow-hidden rounded-card border border-charcoal/10 bg-ivory">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/40">
              <th className="px-5 py-3 font-medium">Branch</th>
              <th className="px-5 py-3 font-medium">Branch Head</th>
              <th className="px-5 py-3 font-medium">Employees</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-charcoal/5">
            {loading && (
              <tr><td colSpan={5} className="px-5 py-6 text-center">
                <div className="flex flex-col items-center justify-center transition-opacity duration-300">
                  <ShoppilotLoader size={60} duration={1800} label="Loading branches..." />
                </div>
              </td></tr>
            )}
            {!loading && branches.length === 0 && (
              <tr><td colSpan={5} className="px-5 py-6 text-center text-charcoal/40">No branches yet.</td></tr>
            )}
            {branches.map((branch) => (
              <tr key={branch.id} className="hover:bg-warmcream/60">
                <td className="px-5 py-3.5">
                  <p className="font-medium text-charcoal">{branch.name}</p>
                  <p className="text-xs text-charcoal/50">{branch.address} · {branch.phone}</p>
                </td>
                <td className="px-5 py-3.5">
                  {branch.head ? (
                    <div className="flex items-center gap-2">
                      <span className="text-charcoal/80">{branch.head.user.name}</span>
                      <span className="rounded-full bg-olive/10 px-2 py-0.5 text-xs font-medium text-olive">
                        Branch Head
                      </span>
                    </div>
                  ) : (
                    <span className="rounded-full bg-charcoal/5 px-2.5 py-1 text-xs font-medium text-charcoal/50">Not assigned</span>
                  )}
                </td>
                <td className="px-5 py-3.5 text-charcoal/60">{branch.staff_count}</td>
                <td className="px-5 py-3.5">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    branch.is_active ? "bg-softlime/50 text-charcoal" : "bg-charcoal/10 text-charcoal/50"
                  }`}>
                    {branch.is_active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right space-x-3">
                  {can("branches.edit") && (
                    <button onClick={() => { setEditingBranch(branch); setDrawerOpen(true); }} className="text-xs font-medium text-olive hover:text-olive-dark">
                      Edit
                    </button>
                  )}
                  {can("branches.delete") && (
                    <button onClick={() => handleDelete(branch)} className="text-xs font-medium text-coral hover:text-coral/80">
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {drawerOpen && (
        <BranchDrawer
          branch={editingBranch}
          onClose={() => setDrawerOpen(false)}
          onSaved={() => { setDrawerOpen(false); load(); }}
        />
      )}
    </div>
  );
}

function BranchDrawer({ branch, onClose, onSaved }) {
  const { token } = useAuth();
  const isEdit = !!branch;

  const [name, setName] = useState(branch?.name || "");
  const [address, setAddress] = useState(branch?.address || "");
  const [phone, setPhone] = useState(branch?.phone || "");
  const [headStaffId, setHeadStaffId] = useState(branch?.head_staff_id || "");
  const [staff, setStaff] = useState([]);
  const [staffLoading, setStaffLoading] = useState(Boolean(branch?.id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isEdit || !branch?.id) return undefined;
    let active = true;
    apiService.getEmployees(token, { branch_id: branch.id, per_page: 100 })
      .then((data) => {
        if (!active) return;
        const raw = data.employees?.data || data.employees || data;
        const staffList = Array.isArray(raw) ? raw : [];
        setStaff(staffList.filter((staffMember) => staffMember.status === "active"));
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setStaffLoading(false));
    return () => { active = false; };
  }, [token, isEdit, branch?.id]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = { name, address, phone };
      if (isEdit) {
        await apiService.updateBranch(token, branch.id, { ...payload, head_staff_id: headStaffId || null });
      } else {
        await apiService.addBranch(token, payload);
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-30 bg-charcoal/40" onClick={onClose} />
      <aside className="fixed right-0 top-0 z-40 flex h-full w-full max-w-md flex-col bg-ivory shadow-2xl">
        <div className="flex items-center justify-between border-b border-charcoal/10 px-6 py-5">
          <h2 className="font-display text-lg font-semibold text-charcoal">{isEdit ? "Edit Branch" : "Add Branch"}</h2>
          <button onClick={onClose} className="text-charcoal/50 hover:text-charcoal">✕</button>
        </div>

        <form onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          {error && <div className="rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{error}</div>}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Branch name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Branch Head</label>
            {!isEdit ? (
              <p className="text-sm text-charcoal/60">Create the branch and assign employees to it first. You can then choose its Branch Head here.</p>
            ) : staffLoading ? (
              <p className="text-sm text-charcoal/50">Loading staff…</p>
            ) : (
              <select
                value={headStaffId}
                onChange={(e) => setHeadStaffId(e.target.value)}
                className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm"
              >
                <option value="">Not assigned</option>
                {staff.map((staffMember) => (
                  <option key={staffMember.id} value={staffMember.id}>
                    {staffMember.user.name} ({staffMember.user.email})
                  </option>
                ))}
              </select>
            )}
            {isEdit && <p className="mt-1.5 text-xs text-charcoal/50">Only employees already assigned to this branch can be selected. Assignment grants Branch Head permissions.</p>}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-charcoal/60">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-field bg-olive px-5 py-2 text-sm font-semibold text-ivory">
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Add Branch"}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
