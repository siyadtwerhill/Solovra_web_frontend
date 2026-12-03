import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Edit, Copy, Archive, Settings } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { CAPABILITIES, sectionLabel } from "../config/blueprintConfig";
import { useDialog } from "../../contexts/DialogContext";

export default function BlueprintDetailPage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const navigate = useNavigate();
  const { id } = useParams();
  const [blueprint, setBlueprint] = useState(null);
  const [schema, setSchema] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchBlueprint();
  }, [id]);

  const fetchBlueprint = async () => {
    try {
      const [blueprintRes, schemaRes] = await Promise.allSettled([
        apiService.getBlueprint(token, id),
        apiService.getBlueprintSchema(token, id),
      ]);

      if (blueprintRes.status === 'fulfilled') {
        setBlueprint(blueprintRes.value.blueprint);
      }

      if (schemaRes.status === 'fulfilled') {
        setSchema(schemaRes.value.schema);
      }

      if (blueprintRes.status === 'rejected' && schemaRes.status === 'rejected') {
        console.error("Failed to fetch blueprint:", blueprintRes.reason);
      }
    } catch (error) {
      console.error("Failed to fetch blueprint:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicate = async () => {
    try {
      const response = await apiService.duplicateBlueprint(token, id);
      navigate(`/v1/blueprints/${response.blueprint.id}`);
    } catch (error) {
      console.error("Failed to duplicate blueprint:", error);
    }
  };

  const handleArchive = async () => {
    if (!await confirm("Are you sure you want to archive this blueprint?", { title: "Archive blueprint", danger: true, confirmLabel: "Archive" })) return;
    try {
      await apiService.updateBlueprint(token, id, { status: 'archived' });
      fetchBlueprint();
    } catch (error) {
      console.error("Failed to archive blueprint:", error);
    }
  };

  const handleRestore = async () => {
    try {
      await apiService.updateBlueprint(token, id, { status: 'active' });
      fetchBlueprint();
    } catch (error) {
      console.error("Failed to restore blueprint:", error);
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      active: "bg-softlime/20 text-softlime",
      draft: "bg-amber-200/20 text-amber-600",
      archived: "bg-charcoal/20 text-charcoal/60",
    };
    return (
      <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${styles[status] || styles.draft}`}>
        {status?.charAt(0).toUpperCase() + status?.slice(1) || 'Draft'}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="text-charcoal/50">Loading blueprint details...</div>
      </div>
    );
  }

  if (!blueprint) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="text-charcoal/50">Blueprint not found</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/v1/blueprints")}
          className="flex items-center gap-2 text-sm text-charcoal/60 transition hover:text-charcoal"
        >
          <ArrowLeft size={18} />
          Back to Blueprints
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDuplicate}
            className="flex items-center gap-2 rounded-lg border border-charcoal/10 bg-ivory px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-charcoal/5"
          >
            <Copy size={18} />
            Duplicate
          </button>
          {blueprint.status === 'archived' ? (
            <button
              onClick={handleRestore}
              className="flex items-center gap-2 rounded-lg border border-charcoal/10 bg-ivory px-4 py-2 text-sm font-medium text-softlime transition hover:bg-charcoal/5"
            >
              Restore
            </button>
          ) : (
            <button
              onClick={handleArchive}
              className="flex items-center gap-2 rounded-lg border border-charcoal/10 bg-ivory px-4 py-2 text-sm font-medium text-charcoal/60 transition hover:bg-charcoal/5"
            >
              <Archive size={18} />
              Archive
            </button>
          )}
          <button
            onClick={() => navigate(`/v1/blueprints/${id}/edit`)}
            className="flex items-center gap-2 rounded-lg bg-olive px-4 py-2 text-sm font-medium text-ivory transition hover:bg-olive/90"
          >
            <Edit size={18} />
            Edit Blueprint
          </button>
        </div>
      </div>

      {/* Blueprint Info */}
      <div className="rounded-card border border-charcoal/10 bg-ivory p-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-display text-2xl font-semibold text-charcoal">{blueprint.name}</h1>
              {getStatusBadge(blueprint.status)}
              {blueprint.is_default && (
                <span className="inline-flex items-center rounded-full bg-olive/20 px-2 py-1 text-xs font-medium text-olive">
                  Default Blueprint
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-charcoal/60">
              {blueprint.preset_key ? `Based on ${blueprint.preset_key} preset` : 'Custom blueprint'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-charcoal/40">Version</p>
            <p className="font-display text-lg font-semibold text-charcoal">{blueprint.version}</p>
          </div>
        </div>

        {blueprint.description && (
          <p className="mt-4 text-sm text-charcoal/70">{blueprint.description}</p>
        )}
      </div>

      {/* Capabilities */}
      <div className="rounded-card border border-charcoal/10 bg-ivory p-6">
        <h2 className="font-display text-lg font-semibold text-charcoal flex items-center gap-2">
          <Settings size={20} />
          Features
        </h2>
        <div className="mt-4 grid grid-cols-2 gap-4">
          {CAPABILITIES.map(({ key, label, icon: Icon }) => (
            <div key={key} className="flex items-center gap-3">
              <div className={`rounded-lg p-2 ${blueprint.capabilities?.[key] ? 'bg-softlime/20 text-softlime' : 'bg-charcoal/5 text-charcoal/40'}`}>
                <Icon size={20} />
              </div>
              <div>
                <p className="text-sm font-medium text-charcoal">{label}</p>
                <p className="text-xs text-charcoal/50">
                  {blueprint.capabilities?.[key] ? 'Enabled' : 'Disabled'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pricing Policy */}
      {blueprint.pricing_policy && (
        <div className="rounded-card border border-charcoal/10 bg-ivory p-6">
          <h2 className="font-display text-lg font-semibold text-charcoal">Pricing Policy</h2>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Allowed Modes</span>
              <div className="flex gap-2">
                {blueprint.pricing_policy.allowed_modes?.map(mode => (
                  <span key={mode} className="rounded-full bg-olive/10 px-2 py-1 text-xs text-olive">
                    {sectionLabel(mode)}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Default Mode</span>
              <span className="text-sm font-medium text-charcoal">{sectionLabel(blueprint.pricing_policy.default_mode)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Min Margin</span>
              <span className="text-sm font-medium text-charcoal">
                {blueprint.pricing_policy.min_margin_percent != null ? `${blueprint.pricing_policy.min_margin_percent}%` : 'Not set'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Cost Required</span>
              <span className={`text-sm font-medium ${blueprint.pricing_policy.cost_required ? 'text-softlime' : 'text-charcoal/60'}`}>
                {blueprint.pricing_policy.cost_required ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Block Below Margin</span>
              <span className={`text-sm font-medium ${blueprint.pricing_policy.block_below_margin ? 'text-coral' : 'text-charcoal/60'}`}>
                {blueprint.pricing_policy.block_below_margin ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">POS Price Override</span>
              <span className={`text-sm font-medium ${blueprint.pricing_policy.pos_price_override ? 'text-softlime' : 'text-charcoal/60'}`}>
                {blueprint.pricing_policy.pos_price_override ? 'Allowed' : 'Blocked'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Unit Policy */}
      {blueprint.unit_policy && (
        <div className="rounded-card border border-charcoal/10 bg-ivory p-6">
          <h2 className="font-display text-lg font-semibold text-charcoal">Unit Policy</h2>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Price Per Unit</span>
              <span className={`text-sm font-medium ${blueprint.unit_policy.price_per_unit ? 'text-softlime' : 'text-charcoal/60'}`}>
                {blueprint.unit_policy.price_per_unit ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Barcode Per Unit</span>
              <span className={`text-sm font-medium ${blueprint.unit_policy.barcode_per_unit ? 'text-softlime' : 'text-charcoal/60'}`}>
                {blueprint.unit_policy.barcode_per_unit ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-charcoal/70">Buy/Sell Different Units</span>
              <span className={`text-sm font-medium ${blueprint.unit_policy.buy_sell_different_units ? 'text-softlime' : 'text-charcoal/60'}`}>
                {blueprint.unit_policy.buy_sell_different_units ? 'Yes' : 'No'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Fields by Section */}
      {schema && (
        <div className="space-y-6">
          {schema.sections?.map((section) => (
            <div key={section.key} className="rounded-card border border-charcoal/10 bg-ivory p-6">
              <h2 className="font-display text-lg font-semibold text-charcoal">{sectionLabel(section.key)}</h2>
              <div className="mt-4 space-y-3">
                {section.fields?.map((field) => (
                  <div
                    key={field.key}
                    className="flex items-center justify-between rounded-lg border border-charcoal/5 bg-warmcream/30 p-4"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-charcoal">{field.label}</p>
                        {field.required && (
                          <span className="text-xs text-red-500">*</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-charcoal/50">
                        {field.type} • {field.key}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      {field.is_variant_axis && (
                        <span className="rounded-md bg-olive/20 px-2 py-1 text-xs text-olive">Variant Axis</span>
                      )}
                      {field.show_in_list && (
                        <span className="rounded-md bg-charcoal/5 px-2 py-1 text-xs text-charcoal/60">List</span>
                      )}
                      {field.show_in_pos && (
                        <span className="rounded-md bg-charcoal/5 px-2 py-1 text-xs text-charcoal/60">POS</span>
                      )}
                      {field.show_on_label && (
                        <span className="rounded-md bg-charcoal/5 px-2 py-1 text-xs text-charcoal/60">Label</span>
                      )}
                    </div>
                  </div>
                ))}
                {(!section.fields || section.fields.length === 0) && (
                  <p className="text-sm text-charcoal/50">No fields in this section</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* No Schema Available */}
      {!schema && (
        <div className="rounded-card border border-dashed border-charcoal/15 bg-ivory p-8 text-center">
          <p className="text-charcoal/50">Schema not available for this blueprint</p>
        </div>
      )}
    </div>
  );
}
