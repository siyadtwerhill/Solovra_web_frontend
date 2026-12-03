import { useState, useEffect } from "react";
import { Building2, Check } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";

export default function BranchSelectionModal({ isOpen, onClose, onSelect, title = "Select Branch Scope" }) {
  const { token } = useAuth();
  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState(null);
  const [selectAll, setSelectAll] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      apiService.getBranches(token)
        .then((data) => {
          setBranches(data.branches ?? data);
          setSelectAll(true);
          setSelectedBranchId(null);
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen, token]);

  function handleConfirm() {
    if (selectAll) {
      onSelect(null); // null means all branches
    } else {
      onSelect(selectedBranchId);
    }
    onClose();
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50/80 backdrop-blur-sm">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-lg font-semibold text-charcoal flex items-center gap-2">
            <Building2 size={20} className="text-olive-dark" />
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-charcoal/40 hover:text-charcoal transition"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M15 5L5 15M5 5L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-charcoal/50">Loading branches…</div>
        ) : (
          <>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => { setSelectAll(true); setSelectedBranchId(null); }}
                className={`flex w-full items-center justify-between rounded-field border px-4 py-3 text-left transition ${
                  selectAll ? "border-olive bg-softlime/15" : "border-charcoal/10 hover:border-charcoal/20"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`flex h-5 w-5 items-center justify-center rounded-full ${
                    selectAll ? "bg-olive text-ivory" : "bg-charcoal/10 text-charcoal/40"
                  }`}>
                    {selectAll && <Check size={12} />}
                  </div>
                  <span className="font-medium text-charcoal">All Branches</span>
                </div>
              </button>

              {branches.map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => { setSelectAll(false); setSelectedBranchId(branch.id); }}
                  className={`flex w-full items-center justify-between rounded-field border px-4 py-3 text-left transition ${
                    !selectAll && selectedBranchId === branch.id ? "border-olive bg-softlime/15" : "border-charcoal/10 hover:border-charcoal/20"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`flex h-5 w-5 items-center justify-center rounded-full ${
                      !selectAll && selectedBranchId === branch.id ? "bg-olive text-ivory" : "bg-charcoal/10 text-charcoal/40"
                    }`}>
                      {!selectAll && selectedBranchId === branch.id && <Check size={12} />}
                    </div>
                    <span className="font-medium text-charcoal">{branch.name}</span>
                  </div>
                  <span className="text-sm text-charcoal/50">{branch.address}</span>
                </button>
              ))}
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn-primary" onClick={handleConfirm}>
                Confirm
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
