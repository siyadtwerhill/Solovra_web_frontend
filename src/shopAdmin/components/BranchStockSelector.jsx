export default function BranchStockSelector({ inventoryBranch, allowAll = false, label = "Stock branch" }) {
  const { branches, branchId, setBranchId, loading, isFixed, error } = inventoryBranch;

  // Show whenever the shop actually has multiple branches, even if the plan's
  // branch mode flag is off (e.g. branches created before a downgrade).
  if (!inventoryBranch.branchModeEnabled && branches.length <= 1) return null;

  if (isFixed) {
    return (
      <div className="text-sm text-charcoal/65" aria-live="polite">
        {label}: <span className="font-medium text-charcoal">{inventoryBranch.branchName || "Assigned branch"}</span>
      </div>
    );
  }

  return (
    <label className="flex items-center gap-2 text-sm text-charcoal/70">
      <span>{label}</span>
      <select
        className="field-input w-auto min-w-[11rem] py-2"
        value={branchId ?? ""}
        onChange={(event) => setBranchId(event.target.value)}
        disabled={loading}
        aria-label={label}
      >
        {allowAll ? <option value="">All branches</option> : <option value="">Select a branch</option>}
        {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
      </select>
      {error && <span className="text-coral">{error}</span>}
    </label>
  );
}
