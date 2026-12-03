import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

export default function useInventoryBranch() {
  const { token, user } = useAuth();
  const { isBranchHead, hasValidBranchContext, isUnrestricted } = usePermissions();
  const staffBranchId = user?.staff?.branch_id;
  const fixedBranchId = isBranchHead ? user?.branch?.id : staffBranchId;
  const isFixed = Number.isSafeInteger(Number(fixedBranchId)) && Number(fixedBranchId) > 0;
  const storageKey = `inventory_branch_${user?.account_code ?? user?.id ?? "current"}`;
  const cacheKey = `inventory_branches_${user?.account_code ?? user?.id ?? "current"}`;
  const hasLoadedRef = useRef(false);
  const [branches, setBranches] = useState([]);
  const [branchModeEnabled, setBranchModeEnabled] = useState(false);
  const [branchId, setBranchIdState] = useState(() => {
    if (isFixed) return String(fixedBranchId);
    try { return localStorage.getItem(storageKey) || ""; } catch { return ""; }
  });
  const [loading, setLoading] = useState(true);
  const [fixedBranchConfirmed, setFixedBranchConfirmed] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isFixed) {
      if (!token) return;
      let active = true;
      // only show the loading state the first time, not on background refreshes
      if (!hasLoadedRef.current) setLoading(true);
      apiService.getBranches(token)
        .then((data) => {
          if (!active) return;
          const list = (data?.branches ?? data ?? []).filter((branch) => branch.is_active !== false && branch.is_active !== 0);
          setBranchModeEnabled(Boolean(data?.branch_mode_enabled));
          const assigned = list.find((branch) => String(branch.id) === String(fixedBranchId));
          setBranches(assigned ? [assigned] : []);
          setBranchIdState(assigned ? String(assigned.id) : "");
          setFixedBranchConfirmed(Boolean(assigned));
          try { localStorage.setItem(cacheKey, JSON.stringify({ branches: list, branchModeEnabled: Boolean(data?.branch_mode_enabled) })); } catch { /* cache is best effort */ }
          setError(assigned ? "" : "Your assigned branch is unavailable. Contact the shop owner.");
          hasLoadedRef.current = true;
        })
        .catch((err) => {
          if (!active) return;
          try {
            const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
            const assigned = cached?.branches?.find((branch) => String(branch.id) === String(fixedBranchId));
            if (assigned) {
              setBranches([assigned]);
              setBranchIdState(String(assigned.id));
              setFixedBranchConfirmed(true);
              setBranchModeEnabled(Boolean(cached.branchModeEnabled));
              setError("Using the saved branch while offline. Confirm the branch after reconnecting.");
              return;
            }
          } catch { /* cache may be unavailable */ }
          setFixedBranchConfirmed(false);
          setError(err.message || "Your branch assignment could not be verified.");
        })
        .finally(() => { if (active) setLoading(false); });
      return () => { active = false; };
    }
    if (!isUnrestricted || !token) {
      // This branch clears persisted owner selection when an account has no stock scope.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBranchIdState("");
      setBranches([]);
      setFixedBranchConfirmed(false);
      setLoading(false);
      return;
    }

    let active = true;
    // only show the loading state the first time, not on background refreshes
    if (!hasLoadedRef.current) setLoading(true);
    apiService.getBranches(token)
      .then((data) => {
        if (!active) return;
        const list = (data?.branches ?? data ?? []).filter((branch) => branch.is_active !== false && branch.is_active !== 0);
        setBranchModeEnabled(Boolean(data?.branch_mode_enabled));
        setBranches(list);
        try { localStorage.setItem(cacheKey, JSON.stringify({ branches: list, branchModeEnabled: Boolean(data?.branch_mode_enabled) })); } catch { /* cache is best effort */ }
        let saved;
        try { saved = localStorage.getItem(storageKey); } catch { saved = null; }
        const selected = list.find((branch) => String(branch.id) === saved);
        if (selected) setBranchIdState(String(selected.id));
        else if (list.length > 0) {
          setBranchIdState(String(list[0].id));
          try { localStorage.setItem(storageKey, String(list[0].id)); } catch { /* preference is best effort */ }
        } else setBranchIdState("");
        setError("");
        hasLoadedRef.current = true;
      })
      .catch((err) => {
        if (!active) return;
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
          if (Array.isArray(cached?.branches)) {
            setBranches(cached.branches);
            setBranchModeEnabled(Boolean(cached.branchModeEnabled));
            const selected = cached.branches.find((branch) => String(branch.id) === String(localStorage.getItem(storageKey)));
            if (selected) setBranchIdState(String(selected.id));
            setError("Using saved branches while offline. Recheck branch availability after reconnecting.");
            return;
          }
        } catch { /* cache may be unavailable */ }
        setBranches([]);
        setBranchModeEnabled(false);
        setBranchIdState("");
        setError(err.message || "Branches could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [token, isFixed, fixedBranchId, isUnrestricted, storageKey, cacheKey]);

  const setBranchId = useCallback((value) => {
    const next = value ? String(value) : "";
    setBranchIdState(next);
    try {
      if (next) localStorage.setItem(storageKey, next);
      else localStorage.removeItem(storageKey);
    } catch { /* preference is best effort */ }
  }, [storageKey]);

  const branch = useMemo(() => branches.find((item) => String(item.id) === String(branchId)), [branches, branchId]);
  const valid = isBranchHead
    ? hasValidBranchContext && fixedBranchConfirmed
    : (isFixed ? fixedBranchConfirmed : (!branchModeEnabled || Boolean(branchId && branches.some((item) => String(item.id) === String(branchId)))));

  return {
    branches,
    branchModeEnabled,
    branchId: branchId || null,
    setBranchId,
    branchName: branch?.name ?? user?.branch?.name ?? "",
    loading,
    error,
    isFixed,
    valid,
    needsSelection: !loading && branches.length > 1 && !branchId,
  };
}
