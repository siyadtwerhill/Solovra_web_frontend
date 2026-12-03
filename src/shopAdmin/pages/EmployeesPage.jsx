import { useCallback, useEffect, useState } from "react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import PlanUsage from "../../components/PlanUsage";
import { useDialog } from "../../contexts/DialogContext";

export default function EmployeesPage() {
  const { token, user } = useAuth();
  const { confirm } = useDialog();
  const { can, isUnrestricted, isBranchHead } = usePermissions();

  const [employees, setEmployees] = useState([]);
  const [quota, setQuota] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiService.getEmployees(token);
      const employeesList = data.employees?.data || data.employees || [];
      setEmployees(employeesList);
      setQuota(data.quota ?? null);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // Loading the authorized employee collection on entry is intentional.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function handleDeactivate(staff) {
    try {
      await apiService.updateEmployee(token, staff.id, {
        status: staff.status === "active" ? "inactive" : "active",
      });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRemove(staff) {
    if (!await confirm(`Remove ${staff.user?.name}? They will no longer be able to sign in. Their sales history is kept.`, { title: "Remove employee", danger: true, confirmLabel: "Remove employee" })) return;
    try {
      await apiService.deleteEmployee(token, staff.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Employees</h1>
          <p className="mt-1 text-sm text-charcoal/60">
            {isBranchHead
              ? error ? "Employee list unavailable" : `Employees assigned to ${user?.branch?.name || "your branch"}`
              : `${quota?.used ?? employees.length} people have access`}
          </p>
          {!isBranchHead && <PlanUsage label="Plan limit" used={quota?.used} limit={quota?.limit} />}
        </div>
        {(isUnrestricted || (can("employees.create") && (!isBranchHead || can("employees.roles.view")))) && (
          <button
            onClick={() => { setEditingStaff(null); setDrawerOpen(true); }}
            className="rounded-field bg-olive px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-olive-dark"
          >
            + Add Employee
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}

      <div className="mt-5 overflow-hidden rounded-card border border-charcoal/10 bg-ivory">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/40">
              <th className="px-5 py-3 font-medium">Employee</th>
              <th className="px-5 py-3 font-medium">Role</th>
              <th className="px-5 py-3 font-medium">Branch</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-charcoal/5">
            {loading && (
              <tr><td colSpan={5} className="px-5 py-6 text-center">
                <div className="flex flex-col items-center justify-center transition-opacity duration-300">
                  <ShoppilotLoader size={60} duration={1800} label="Loading employees..." />
                </div>
              </td></tr>
            )}
            {!loading && !error && employees.length === 0 && (
              <tr><td colSpan={5} className="px-5 py-6 text-center text-charcoal/40">No employees yet.</td></tr>
            )}
            {employees.map((staff) => (
              <tr key={staff.id} className="hover:bg-warmcream/60">
                <td className="flex items-center gap-3 px-5 py-3.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-olive/15 text-sm font-semibold text-olive">
                    {staff.user?.name?.charAt(0) || "?"}
                  </div>
                  <div className="leading-tight">
                    <p className="font-medium text-charcoal">{staff.user?.name || "—"}</p>
                    <p className="text-xs text-charcoal/50">{staff.user?.email || "—"}</p>
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${staff.user.roles?.some((role) => ["branch head", "branch_head"].includes(String(role.name).toLowerCase())) ? "bg-violet-100 text-violet-800" : "bg-charcoal/5 text-charcoal/70"}`}>
                      {staff.user.roles?.[0]?.name || "—"}
                    </span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-charcoal/60">
                  {staff.branch?.name || "All branches"}
                </td>
                <td className="px-5 py-3.5">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    staff.status === "active" ? "bg-softlime/50 text-charcoal" : "bg-charcoal/10 text-charcoal/50"
                  }`}>
                    {staff.status === "active" ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right space-x-3">
                  {(isUnrestricted || can("employees.edit")) && (!isBranchHead || Number(staff.user_id) !== Number(user?.id)) && (
                    <button
                      onClick={() => { setEditingStaff(staff); setDrawerOpen(true); }}
                      className="text-xs font-medium text-olive hover:text-olive-dark"
                    >
                      Edit
                    </button>
                  )}
                  {(isUnrestricted || can("employees.edit")) && (!isBranchHead || Number(staff.user_id) !== Number(user?.id)) && (
                    <button onClick={() => handleDeactivate(staff)} className="text-xs font-medium text-charcoal/60 hover:text-charcoal">
                      {staff.status === "active" ? "Deactivate" : "Reactivate"}
                    </button>
                  )}
                  {(isUnrestricted || can("employees.delete")) && (!isBranchHead || Number(staff.user_id) !== Number(user?.id)) && (
                    <button onClick={() => handleRemove(staff)} className="text-xs font-medium text-coral hover:text-coral/80">
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {drawerOpen && (
        <EmployeeDrawer
          staff={editingStaff}
          branchHead={isBranchHead}
          assignedBranch={user?.branch}
          onClose={() => setDrawerOpen(false)}
          onSaved={() => { setDrawerOpen(false); load(); }}
        />
      )}
    </div>
  );
}

function EmployeeDrawer({ staff, branchHead = false, assignedBranch, onClose, onSaved }) {
  const { token } = useAuth();
  const isEdit = !!staff;
  const hasBranchHeadRole = staff?.user?.roles?.some((role) =>
    ["branch head", "branch_head"].includes(String(role.name).toLowerCase())
  ) ?? false;
  const branchAssignmentManagedSeparately = branchHead || hasBranchHeadRole;

  const [name, setName] = useState(staff?.user.name || "");
  const [email, setEmail] = useState(staff?.user.email || "");
  const [phone, setPhone] = useState(staff?.phone || "");
  const currentRoleId = String(staff?.user.roles?.[0]?.id || "");
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [roleId, setRoleId] = useState(staff?.user.roles?.[0]?.id || "");
  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(!branchAssignmentManagedSeparately);
  const [branchId, setBranchId] = useState(staff?.branch_id || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    let active = true;
    apiService.getRoles(token)
      .then((data) => {
        if (!active) return;
        const list = (data.roles || []).filter((role) =>
          !["branch head", "branch_head"].includes(String(role.name).toLowerCase())
        );
        setRoles(list);
        setRoleId((current) => current || list[0]?.id || "");
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setRolesLoading(false));
    return () => { active = false; };
  }, [token, branchHead]);

  useEffect(() => {
    if (branchAssignmentManagedSeparately) return undefined;

    let active = true;
    apiService.getBranches(token)
      .then((data) => {
        if (!active) return;
        const list = data.branches || [];
        setBranches(list);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setBranchesLoading(false));
    return () => { active = false; };
  }, [token, branchAssignmentManagedSeparately, assignedBranch?.id]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await apiService.updateEmployee(token, staff.id, {
          name, phone,
          ...(roleId && String(roleId) !== currentRoleId && { role_id: roleId }),
          ...(!branchAssignmentManagedSeparately && { branch_id: branchId || null }),
        });
        onSaved();
      } else {
        if (!roleId) {
          setError("Please select a role");
          setSaving(false);
          return;
        }
        setCreated(await apiService.addEmployee(token, {
          name, email, phone, role_id: roleId,
          ...(!branchAssignmentManagedSeparately && { branch_id: branchId || null }),
        }));
      }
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
          <h2 className="font-display text-lg font-semibold text-charcoal">
            {isEdit ? "Edit Employee" : "Add Employee"}
          </h2>
          <button onClick={onClose} className="text-charcoal/50 hover:text-charcoal">✕</button>
        </div>

        <form onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          {error && <div className="rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{error}</div>}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Full name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm" />
          </div>

          {!isEdit && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-charcoal">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm" />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm" />
          </div>

          {!hasBranchHeadRole && (!branchHead || !isEdit) && <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Role</label>
            {rolesLoading ? (
              <p className="text-sm text-charcoal/50">Loading roles…</p>
            ) : (
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                required
                className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm"
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            )}
          </div>}

          {!branchAssignmentManagedSeparately && <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Branch</label>
            {branchesLoading ? (
              <p className="text-sm text-charcoal/50">Loading branches…</p>
            ) : (
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm"
              >
                <option value="">All branches</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            )}
          </div>}
          {branchHead && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-charcoal">Assigned branch</label>
              <p className="rounded-field border border-charcoal/10 bg-charcoal/5 px-4 py-2.5 text-sm text-charcoal/70">
                {staff?.branch?.name || assignedBranch?.name || "Branch assignment unavailable"}
              </p>
            </div>
          )}
          {hasBranchHeadRole && !branchHead && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-charcoal">Branch Head assignment</label>
              <p className="rounded-field border border-charcoal/10 bg-charcoal/5 px-4 py-2.5 text-sm text-charcoal/70">
                {staff?.branch?.name || assignedBranch?.name || "Branch assignment unavailable"}
              </p>
              {hasBranchHeadRole && <p className="mt-1.5 text-xs text-charcoal/50">Manage this role and branch from the Branches page.</p>}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-charcoal/60">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-field bg-olive px-5 py-2 text-sm font-semibold text-ivory">
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Add Employee"}
            </button>
          </div>
        </form>
      </aside>

      {created && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="card w-full max-w-sm p-6">
            <h3 className="font-display text-lg font-semibold text-charcoal">Employee added</h3>
            <p className="mt-2 text-sm text-charcoal/70">Share these login details. Ask the employee to change the default password after signing in.</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-charcoal/60">Email</dt><dd className="text-charcoal">{email}</dd></div>
              <div className="flex justify-between"><dt className="text-charcoal/60">Default password</dt><dd className="font-mono text-charcoal">{created.default_password}</dd></div>
            </dl>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={() => navigator.clipboard?.writeText(`${email} / ${created.default_password}`)}>Copy</button>
              <button type="button" className="btn-primary" onClick={onSaved}>Done</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
