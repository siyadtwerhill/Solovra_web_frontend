import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import { useDialog } from "../../contexts/DialogContext";

const isBranchHeadRole = (role) => ["branch head", "branch_head"].includes(String(role?.name).toLowerCase());
const isSystemRole = (role) => role?.is_system === true || isBranchHeadRole(role);
const ACTION_LABELS = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  full_control: "Full control",
};
const PERMISSION_VERBS = {
  view_all: "View all",
  approve: "Approve",
  manage: "Manage",
  display: "Display",
  revoke: "Revoke",
  correct: "Correct",
  request: "Request",
  close: "Close",
  open: "Open",
  audit: "View audit history for",
  process: "Process",
  full_control: "Full control of",
};
const SPECIAL_PERMISSION_META = {
  "attendance.team.view": ["View team attendance", "Open attendance dashboards and daily views for the assigned branch."],
  "attendance.view_all": ["View all branches", "Remove the branch limit from attendance views."],
  "attendance.qr.manage": ["Manage QR settings", "Enable or disable QR attendance and review QR activity."],
  "attendance.qr.display": ["Display branch QR", "Show the QR code staff scan to clock in or out."],
  "attendance.qr.revoke": ["Revoke branch QR", "Invalidate the active QR code for a branch."],
  "attendance.manual.create": ["Record attendance manually", "Enter a clock-in or clock-out for a staff member."],
  "attendance.correct": ["Correct attendance times", "Change recorded times and keep the correction audit trail."],
  "attendance.report.view": ["View attendance reports", "Reserved for attendance reports."],
  "attendance.shift.view": ["View shifts", "See shift templates and staff assignments."],
  "attendance.shift.manage": ["Manage shifts", "Create templates and assign or remove shifts."],
  "attendance.leave.request": ["Request own leave", "View leave types and submit or cancel personal requests."],
  "attendance.leave.view": ["View team leave", "See leave requests and the branch leave overview."],
  "attendance.leave.approve": ["Review leave requests", "Create, approve, reject, or revoke staff leave."],
  "attendance.leave.types": ["Manage leave types", "Create and edit the shop’s leave types."],
  "attendance.audit.view": ["View attendance audit log", "Review recorded attendance and leave changes."],
  "inventory.stocktakes.approve": ["Approve stock counts", "Apply count differences to inventory."],
  "inventory.activity.full_control": ["Full stock history control", "View and manage stock history."],
  "returns.process": ["Process returns and refunds", "Review a return and issue its refund."],
  "customers.audit": ["View customer ledger audit", "Reconcile customer balances and ledger entries."],
  "customers.collect_payments": ["Collect customer payments", "Record payments against customer balances."],
  "cash_registers.open": ["Open cash register", "Start a register session."],
  "cash_registers.close": ["Close cash register", "Close a register session and reconcile its balance."],
  "cash_registers.audit": ["View register audit log", "Review register actions and balance changes."],
  "override-fixed-price": ["Override fixed prices", "Use a price override where the sales flow permits it."],
  "negotiate-price": ["Negotiate prices", "Enter a negotiated POS price."],
  "approve-below-margin-sale": ["Approve below-margin sales", "Reserved for below-margin sale approval."],
  "manage-price-rules": ["Manage price rules", "Reserved for price-rule management."],
};

function permissionLabel(permission) {
  if (SPECIAL_PERMISSION_META[permission.name]) return SPECIAL_PERMISSION_META[permission.name][0];
  const parts = permission.name.split(/[.-]/);
  const feature = parts.slice(0, -1).join(" ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const specificVerb = PERMISSION_VERBS[parts.at(-1)];
  if (specificVerb) return `${specificVerb} ${feature}`.trim();
  const action = ACTION_LABELS[permission.action];
  return action ? `${action} ${feature}` : permission.name.replace(/[.-]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function permissionDescription(permission, featureName) {
  if (SPECIAL_PERMISSION_META[permission.name]) return SPECIAL_PERMISSION_META[permission.name][1];
  const finalPart = permission.name.split(/[.-]/).at(-1);
  const verb = PERMISSION_VERBS[finalPart] ?? ACTION_LABELS[permission.action]?.toLowerCase();
  if (verb) return `${verb.charAt(0).toUpperCase()}${verb.slice(1)} ${featureName.toLowerCase()}.`;
  return `Allows access to ${featureName.toLowerCase()}.`;
}

export default function RolesPermissionsPage() {
  const { confirm } = useDialog();
  const { token } = useAuth();
  const { can } = usePermissions();

  const [roles, setRoles] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [matrix, setMatrix] = useState(null);
  const [grantedIds, setGrantedIds] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [permissionSearch, setPermissionSearch] = useState("");
  const [roleDrawerOpen, setRoleDrawerOpen] = useState(false);
  const selectedRoleIsSystem = isSystemRole(matrix?.role);
  const normalizedSearch = permissionSearch.trim().toLowerCase();
  const { visibleModules, visibleLockedModules } = useMemo(() => {
    if (!matrix) return { visibleModules: [], visibleLockedModules: [] };

    const visibleModules = matrix.available_modules.map((module) => {
      const moduleMatches = !normalizedSearch || module.name.toLowerCase().includes(normalizedSearch);
      const features = module.features.map((feature) => {
        const featureMatches = !normalizedSearch || feature.name.toLowerCase().includes(normalizedSearch);
        const permissions = feature.permissions.filter((permission) => moduleMatches || featureMatches || [
          permission.name,
          permissionLabel(permission),
          permissionDescription(permission, feature.name),
        ].some((value) => value.toLowerCase().includes(normalizedSearch)));

        return { ...feature, permissions, showAllPermissions: moduleMatches || featureMatches };
      }).filter((feature) => feature.permissions.length > 0 || (!feature.permissions.length && (moduleMatches || feature.name.toLowerCase().includes(normalizedSearch))));

      return { ...module, features };
    }).filter((module) => module.features.length > 0);

    const visibleLockedModules = matrix.locked_modules.filter((module) => !normalizedSearch || module.name.toLowerCase().includes(normalizedSearch));
    return { visibleModules, visibleLockedModules };
  }, [matrix, normalizedSearch]);

  const loadRoles = useCallback(async () => {
    const data = await apiService.getRoles(token);
    setRoles(data.roles);
    setSelectedRoleId((current) => current || data.roles[0]?.id || null);
  }, [token]);

  const loadMatrix = useCallback(async (roleId) => {
    const data = await apiService.getRoleMatrix(token, roleId);
    setMatrix(data);
    setGrantedIds(new Set(data.granted_permission_ids));
    setDirty(false);
  }, [token]);

  useEffect(() => {
    // Fetch the available roles; state updates happen after the API responds.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRoles();
  }, [loadRoles]);
  useEffect(() => {
    if (!selectedRoleId) return;
    // Fetch the selected role's permission matrix asynchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMatrix(selectedRoleId);
  }, [selectedRoleId, loadMatrix]);

  function toggleFeature(feature) {
    const ids = feature.permissions.map((permission) => permission.id);
    const allGranted = ids.length > 0 && ids.every((id) => grantedIds.has(id));
    setGrantedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => allGranted ? next.delete(id) : next.add(id));
      return next;
    });
    setDirty(true);
  }

  function togglePermission(permissionId) {
    setGrantedIds((prev) => {
      const next = new Set(prev);
      if (next.has(permissionId)) next.delete(permissionId);
      else next.add(permissionId);
      return next;
    });
    setDirty(true);
  }

  async function save() {
    setSaving(true);
    try {
      await apiService.updateRolePermissions(token, selectedRoleId, Array.from(grantedIds));
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }

  async function createRole({ name, description }) {
    const { role } = await apiService.createRole(token, { name, description });
    await loadRoles();
    setSelectedRoleId(role.id);
    setRoleDrawerOpen(false);
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-charcoal">Roles & Permissions</h1>
      <p className="mt-1 text-sm text-charcoal/60">Control what each role can see and do</p>

      <div className="mt-6 flex gap-6">
        <div className="w-64 flex-shrink-0">
          {can("employees.roles.create") && (
            <button onClick={() => setRoleDrawerOpen(true)} className="mb-3 w-full rounded-field border border-charcoal/10 bg-ivory px-4 py-2.5 text-sm font-semibold text-charcoal hover:bg-warmcream">
              + New Role
            </button>
          )}
          <div className="space-y-1.5">
            {roles.map((role) => (
              <div
                key={role.id}
                onClick={() => setSelectedRoleId(role.id)}
                className={`cursor-pointer rounded-card border px-4 py-3 ${
                  isSystemRole(role)
                    ? role.id === selectedRoleId ? "border-violet-300 bg-violet-50" : "border-violet-100 bg-violet-50/50 hover:bg-violet-50"
                    : role.id === selectedRoleId ? "border-olive/40 bg-olive/10" : "border-transparent hover:bg-warmcream"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-sm ${role.id === selectedRoleId ? "font-semibold text-charcoal" : "font-medium text-charcoal/80"}`}>{role.name}</p>
                  {isSystemRole(role) && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-800">System</span>}
                </div>
                <p className="text-xs text-charcoal/50">{role.employee_count} employees</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 rounded-card border border-charcoal/10 bg-ivory">
          {!matrix ? (
            <p className="p-6 text-sm text-charcoal/50">Select a role.</p>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-charcoal/10 px-6 py-4">
                <div>
                  <p className="text-sm font-semibold text-charcoal">{matrix.role.name}</p>
                  <p className="text-xs text-charcoal/50">{matrix.role.description || "No description"}</p>
                </div>
                {can("employees.roles.delete") && !selectedRoleIsSystem && (
                  <button
                    onClick={async () => {
                      if (!await confirm(`Delete ${matrix.role.name}?`, { title: "Delete role", danger: true, confirmLabel: "Delete role" })) return;
                      await apiService.deleteRole(token, selectedRoleId);
                      setSelectedRoleId(null);
                      loadRoles();
                    }}
                    className="text-sm font-medium text-coral hover:text-coral/80"
                  >
                    Delete role
                  </button>
                )}
                {selectedRoleIsSystem && (
                  <span className="rounded-full bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-800">System role · permissions editable</span>
                )}
              </div>

              <div className="max-h-[30rem] space-y-5 overflow-y-auto px-6 py-5">
                <div className="sticky top-0 z-10 bg-ivory pb-2">
                  <label htmlFor="permission-search" className="sr-only">Search permissions</label>
                  <div className="flex items-center gap-2 rounded-field border border-charcoal/15 bg-warmcream px-3 focus-within:ring-2 focus-within:ring-olive">
                    <Search size={16} className="shrink-0 text-charcoal/45" aria-hidden="true" />
                    <input id="permission-search" type="search" value={permissionSearch}
                      onChange={(event) => setPermissionSearch(event.target.value)}
                      placeholder="Search permissions or features…"
                      className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-charcoal placeholder:text-charcoal/40 focus:outline-none" />
                    {permissionSearch && <button type="button" onClick={() => setPermissionSearch("")} aria-label="Clear permission search" className="rounded p-1 text-charcoal/45 hover:bg-charcoal/10 hover:text-charcoal"><X size={15} /></button>}
                  </div>
                </div>

                {visibleModules.map((module) => (
                  <div key={module.id} className="rounded-field border border-charcoal/10">
                    <div className="flex items-center justify-between border-b border-charcoal/10 bg-warmcream/50 px-4 py-2.5">
                      <span className="text-sm font-semibold text-charcoal">{module.name}</span>
                    </div>
                    <div className="divide-y divide-charcoal/5">
                      {module.features.map((feature) => {
                        const originalFeature = matrix.available_modules.find((item) => item.id === module.id)?.features.find((item) => item.id === feature.id) ?? feature;
                        const permissionIds = originalFeature.permissions.map((permission) => permission.id);
                        const allGranted = permissionIds.length > 0 && permissionIds.every((id) => grantedIds.has(id));
                        const grantedCount = permissionIds.filter((id) => grantedIds.has(id)).length;

                        return (
                          <div key={feature.id} className="px-4 py-3">
                            <div className="mb-2 flex items-center justify-between gap-3">
                              <div>
                                <span className="text-sm font-semibold text-charcoal">{feature.name}</span>
                                <span className="ml-2 text-xs text-charcoal/45">{grantedCount}/{permissionIds.length} allowed</span>
                              </div>
                              {(!normalizedSearch || feature.showAllPermissions) && <button type="button" onClick={() => toggleFeature(originalFeature)} disabled={!permissionIds.length}
                                className="rounded-full border border-charcoal/10 px-3 py-1 text-xs font-medium text-olive-dark hover:bg-olive/5 disabled:cursor-not-allowed disabled:opacity-40">
                                {allGranted ? "Clear all" : "Allow all"}
                              </button>}
                            </div>
                            {originalFeature.permissions.length === 0 ? (
                              <p className="text-xs text-charcoal/45">No permissions are registered for this feature.</p>
                            ) : (
                              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {feature.permissions.map((permission) => {
                                  const inputId = `permission-${permission.id}`;
                                  return (
                                    <label key={permission.id} htmlFor={inputId}
                                      className={`flex cursor-pointer items-start gap-2.5 rounded-field border p-3 transition ${
                                        grantedIds.has(permission.id) ? "border-olive/40 bg-olive/5" : "border-charcoal/10 hover:bg-warmcream/60"
                                      }`}>
                                      <input id={inputId} type="checkbox" checked={grantedIds.has(permission.id)}
                                        onChange={() => togglePermission(permission.id)}
                                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-charcoal/20 text-olive" />
                                      <span className="min-w-0">
                                        <span className="block text-xs font-semibold text-charcoal">{permissionLabel(permission)}</span>
                                        <span className="mt-0.5 block text-[11px] leading-relaxed text-charcoal/55">
                                          {permissionDescription(permission, feature.name)}
                                        </span>
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {visibleLockedModules.map((module) => (
                  <div key={module.id} className="rounded-field border border-charcoal/10 opacity-60">
                    <div className="flex items-center gap-3 px-4 py-2.5">
                      <span className="flex-1 text-sm font-semibold text-charcoal/50">{module.name}</span>
                      <span className="rounded-full bg-charcoal/5 px-2 py-0.5 text-xs text-charcoal/50">Not on your plan</span>
                    </div>
                  </div>
                ))}

                {visibleModules.length === 0 && visibleLockedModules.length === 0 && (
                  <p className="rounded-field border border-dashed border-charcoal/15 p-8 text-center text-sm text-charcoal/55">No permissions match “{permissionSearch}”. Try another name or permission key.</p>
                )}
              </div>

              {can("employees.roles.edit") && (
                <div className="flex items-center justify-end gap-3 border-t border-charcoal/10 px-6 py-4">
                  <button onClick={save} disabled={!dirty || saving} className="rounded-field bg-olive px-5 py-2 text-sm font-semibold text-ivory disabled:opacity-50">
                    {saving ? "Saving…" : "Save changes"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {roleDrawerOpen && (
        <RoleDrawer
          onClose={() => setRoleDrawerOpen(false)}
          onCreate={createRole}
        />
      )}
    </div>
  );
}

function RoleDrawer({ onClose, onCreate }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onCreate({ name, description });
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
          <h2 className="font-display text-lg font-semibold text-charcoal">Create New Role</h2>
          <button onClick={onClose} className="text-charcoal/50 hover:text-charcoal">✕</button>
        </div>

        <form onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          {error && <div className="rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{error}</div>}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Role name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Supervisor"
              required
              className="w-full rounded-field border border-charcoal/10 px-4 py-2.5 text-sm"
            />
            <p className="mt-1.5 text-xs text-charcoal/50">Choose a descriptive name for this role (e.g. Supervisor, Cashier, Manager)</p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-charcoal">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Can manage daily sales and employee schedules"
              rows={3}
              className="w-full resize-none rounded-field border border-charcoal/10 px-4 py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-charcoal/60">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-field bg-olive px-5 py-2 text-sm font-semibold text-ivory">
              {saving ? "Creating…" : "Create Role"}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
