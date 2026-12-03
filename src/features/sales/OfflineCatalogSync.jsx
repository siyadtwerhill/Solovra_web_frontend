import { useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { syncOfflineCatalog } from "./offlineModuleData";

export default function OfflineCatalogSync({ owner, branchId, onSynced, hasSnapshot = false }) {
  const { token } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  async function sync() {
    if (!online || !branchId) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const snapshot = await syncOfflineCatalog(apiService, token, owner, branchId);
      setMessage(`${snapshot.products.length} products saved for offline use.`);
      onSynced?.(snapshot);
    } catch (e) {
      setError(e.message || "Catalog sync failed. Your previous offline catalog is kept.");
    } finally { setBusy(false); }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={sync} disabled={busy || !online || !branchId}>
        {busy ? <RefreshCw size={16} className="animate-spin" /> : <Download size={16} />}
        {busy ? "Preparing offline catalog…" : hasSnapshot ? "Refresh offline catalog" : "Prepare POS for offline"}
      </button>
      {busy && <span className="h-1.5 w-28 overflow-hidden rounded-full bg-charcoal/10" aria-label="Catalog sync in progress"><span className="block h-full w-1/2 animate-pulse rounded-full bg-olive" /></span>}
      {message && <span role="status" className="text-xs text-olive">{message}</span>}
      {error && <span role="alert" className="text-xs text-coral">{error}</span>}
    </div>
  );
}
