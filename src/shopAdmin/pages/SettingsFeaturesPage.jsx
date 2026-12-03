import { useState, useEffect } from "react";
import { RotateCcw, CreditCard, CheckCircle } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";

// Individual feature toggle row
function FeatureRow({ icon: Icon, title, description, checked, onChange, saving }) {
  return (
    <div className="flex items-start justify-between gap-6 py-5 border-b border-charcoal/10 last:border-0">
      <div className="flex items-start gap-4">
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-field bg-charcoal/5 text-charcoal/60">
          <Icon size={20} />
        </div>
        <div>
          <p className="font-medium text-charcoal">{title}</p>
          <p className="mt-0.5 text-sm text-charcoal/50">{description}</p>
        </div>
      </div>

      {/* Toggle */}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={saving}
        onClick={() => onChange(!checked)}
        className={`relative mt-1 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-olive focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60
          ${checked ? "bg-olive" : "bg-charcoal/20"}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200
            ${checked ? "translate-x-6" : "translate-x-1"}`}
        />
      </button>
    </div>
  );
}

const FEATURES = [
  {
    key: "returns",
    icon: RotateCcw,
    title: "Product Returns",
    description:
      "Allow staff to create and process product return requests. Enables the Returns section in the navigation and unlocks the returns API endpoints.",
  },
  {
    key: "cash_register",
    icon: CreditCard,
    title: "Cash Registers",
    description:
      "Enable cash register management for your shop. Staff can open and close registers, record payouts, drops, and track cash balances per branch.",
  },
];

export default function SettingsFeaturesPage() {
  const { token, user, refreshUser } = useAuth();

  const [features, setFeatures] = useState({
    returns: false,
    cash_register: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [savedKey, setSavedKey] = useState(null); // which key just flashed saved

  // Load current state from the API on mount
  useEffect(() => {
    let active = true;
    apiService
      .getShopSettings(token)
      .then((data) => {
        if (active) setFeatures(data.features ?? {});
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load settings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  const handleToggle = async (key, value) => {
    // Optimistic update
    const prev = features[key];
    setFeatures((f) => ({ ...f, [key]: value }));
    setSaving(true);
    setError(null);

    try {
      const updated = { ...features, [key]: value };
      const result = await apiService.updateFeatureSettings(token, {
        returns: updated.returns,
        cash_register: updated.cash_register,
      });

      // Persist the server's confirmed state
      setFeatures(result.features);

      // Refresh the user context so FeatureGate / sidebar update immediately
      await refreshUser(token);

      // Brief "saved" flash on the row
      setSavedKey(key);
      setTimeout(() => setSavedKey(null), 2000);
    } catch (err) {
      // Roll back on failure
      setFeatures((f) => ({ ...f, [key]: prev }));
      setError(err.message || "Failed to save setting");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-charcoal/50">Loading settings…</div>
    );
  }

  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Features</h1>
        <p className="mt-1 text-sm text-charcoal/50">
          Turn optional features on or off for your shop. Changes take effect immediately.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-coral/10 text-coral rounded-field text-sm">
          {error}
        </div>
      )}

      <div className="rounded-card border border-charcoal/10 bg-warmcream/50 px-6">
        {FEATURES.map((f) => (
          <div key={f.key} className="relative">
            <FeatureRow
              icon={f.icon}
              title={f.title}
              description={f.description}
              checked={!!features[f.key]}
              onChange={(val) => handleToggle(f.key, val)}
              saving={saving}
            />
            {savedKey === f.key && (
              <span className="absolute right-14 top-1/2 -translate-y-1/2 flex items-center gap-1 text-xs font-medium text-olive">
                <CheckCircle size={13} /> Saved
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
