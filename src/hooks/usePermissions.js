import { useAuth } from "../contexts/AuthContext";

export function usePermissions() {
  const { user, role } = useAuth();

  const isUnrestricted = role === "shop_owner" || role === "superadmin";
  const granted = new Set(Array.isArray(user?.permissions) ? user.permissions : []);

  function can(permissionSlug) {
    if (isUnrestricted) return true;
    return granted.has(permissionSlug);
  }

  // True if the user has ANY permission under a feature/module prefix —
  // useful for "should this nav item even render" without checking
  // every individual action.
  function canAny(prefix) {
    if (isUnrestricted) return true;
    for (const p of granted) {
      if (p.startsWith(prefix)) return true;
    }
    return false;
  }

  const isBranchHead = !isUnrestricted && user?.is_branch_head === true;
  const branchId = Number(user?.branch?.id);
  const hasValidBranchContext = isBranchHead
    && Number.isSafeInteger(branchId)
    && branchId > 0
    && typeof user.branch.name === "string"
    && user.branch.name.trim().length > 0;

  return { user, can, canAny, isUnrestricted, isBranchHead, hasValidBranchContext };
}
