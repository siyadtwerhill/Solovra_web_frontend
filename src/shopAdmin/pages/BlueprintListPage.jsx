import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Copy, Archive, Eye, Edit, MoreVertical, Search, Filter } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { CAPABILITIES } from "../config/blueprintConfig";
import { useDialog } from "../../contexts/DialogContext";

export default function BlueprintListPage() {
  const { token } = useAuth();
  const { alert, confirm } = useDialog();
  const navigate = useNavigate();
  const [blueprints, setBlueprints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [menuOpen, setMenuOpen] = useState(null);

  useEffect(() => {
    fetchBlueprints();
  }, []);

  const fetchBlueprints = async () => {
    try {
      const response = await apiService.getBlueprints(token);
      setBlueprints(response.blueprints);
    } catch (error) {
      console.error("Failed to fetch blueprints:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicate = async (blueprintId) => {
    try {
      await apiService.duplicateBlueprint(token, blueprintId);
      fetchBlueprints();
      setMenuOpen(null);
    } catch (error) {
      console.error("Failed to duplicate blueprint:", error);
    }
  };

  const handleArchive = async (blueprintId) => {
    if (!await confirm("Are you sure you want to archive this blueprint?", { title: "Archive blueprint", danger: true, confirmLabel: "Archive" })) return;
    try {
      await apiService.updateBlueprint(token, blueprintId, { status: 'archived' });
      fetchBlueprints();
      setMenuOpen(null);
    } catch (error) {
      console.error("Failed to archive blueprint:", error);
    }
  };

  const handleRestore = async (blueprintId) => {
    try {
      await apiService.updateBlueprint(token, blueprintId, { status: 'active' });
      fetchBlueprints();
      setMenuOpen(null);
    } catch (error) {
      console.error("Failed to restore blueprint:", error);
    }
  };

  const handleDelete = async (blueprintId) => {
    if (!await confirm("Are you sure you want to delete this blueprint? This cannot be undone.", { title: "Delete blueprint", danger: true, confirmLabel: "Delete" })) return;
    try {
      await apiService.deleteBlueprint(token, blueprintId);
      fetchBlueprints();
      setMenuOpen(null);
    } catch (error) {
      console.error("Failed to delete blueprint:", error);
      await alert(error.message || "Failed to delete blueprint", { title: "Could not delete blueprint" });
    }
  };

  const filteredBlueprints = blueprints.filter(bp => {
    const matchesSearch = bp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (bp.preset_key && bp.preset_key.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesArchive = showArchived || bp.status !== 'archived';
    return matchesSearch && matchesArchive;
  });

  const getStatusBadge = (status) => {
    const styles = {
      active: "bg-softlime/50 text-charcoal",
      draft: "bg-amber-200/50 text-charcoal",
      archived: "bg-charcoal/20 text-charcoal/60",
    };
    return (
      <span className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-medium ${styles[status] || styles.draft}`}>
        {status?.charAt(0).toUpperCase() + status?.slice(1) || 'Draft'}
      </span>
    );
  };

  const toggleMenu = (id) => {
    setMenuOpen(menuOpen === id ? null : id);
  };

  useEffect(() => {
    const handleClickOutside = () => setMenuOpen(null);
    if (menuOpen) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [menuOpen]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="text-charcoal/50">Loading blueprints...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Product Types</h1>
          <p className="mt-1 text-sm text-charcoal/60">
            Manage product type configurations and custom fields
          </p>
        </div>
        <button
          onClick={() => navigate("/v1/blueprints/create")}
          className="flex items-center gap-2 rounded-lg bg-olive px-4 py-2 text-sm font-medium text-ivory transition hover:bg-olive/90"
        >
          <Plus size={18} />
          Create Type
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/40" />
          <input
            type="text"
            placeholder="Search blueprints..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-lg border border-charcoal/10 bg-ivory pl-10 pr-4 py-2 text-sm text-charcoal placeholder:text-charcoal/40 focus:border-olive focus:outline-none focus:ring-1 focus:ring-olive"
          />
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-charcoal/20 text-olive focus:ring-olive"
          />
          <span className="text-sm text-charcoal/70">Show archived</span>
        </label>
      </div>

      {/* Blueprint List */}
      {filteredBlueprints.length === 0 ? (
        <div className="rounded-card border border-dashed border-charcoal/15 bg-ivory p-12 text-center">
          <p className="text-charcoal/50">
            {searchTerm ? "No blueprints match your search." : "No blueprints yet. Create your first blueprint!"}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {filteredBlueprints.map((blueprint) => (
            <div
              key={blueprint.id}
              className="rounded-card border border-charcoal/10 bg-ivory p-5 transition hover:border-charcoal/20"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <h3 className="font-display text-lg font-semibold text-charcoal">{blueprint.name}</h3>
                    {getStatusBadge(blueprint.status)}
                    {blueprint.is_default && (
                      <span className="inline-flex items-center rounded-full bg-olive/20 px-2 py-1 text-xs font-medium text-olive">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-charcoal/60">
                    {blueprint.preset_key ? `Preset: ${blueprint.preset_key}` : 'Custom blueprint'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {CAPABILITIES.filter(c => blueprint.capabilities?.[c.key]).map(({ key, label }) => (
                      <span key={key} className="rounded-md bg-charcoal/5 px-2 py-1 text-xs text-charcoal/70">{label}</span>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-charcoal/40">
                    Version {blueprint.version} • {blueprint.fields_count || 0} fields
                  </p>
                </div>

                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleMenu(blueprint.id);
                    }}
                    className="rounded-lg p-2 text-charcoal/50 transition hover:bg-charcoal/5 hover:text-charcoal"
                  >
                    <MoreVertical size={18} />
                  </button>

                  {menuOpen === blueprint.id && (
                    <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded-lg border border-charcoal/10 bg-ivory shadow-lg" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => {
                          navigate(`/v1/blueprints/${blueprint.id}`);
                          setMenuOpen(null);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-sm text-charcoal hover:bg-charcoal/5"
                      >
                        <Eye size={16} />
                        View Details
                      </button>
                      <button
                        onClick={() => {
                          navigate(`/v1/blueprints/${blueprint.id}/edit`);
                          setMenuOpen(null);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-sm text-charcoal hover:bg-charcoal/5"
                      >
                        <Edit size={16} />
                        Edit
                      </button>
                      <button
                        onClick={() => handleDuplicate(blueprint.id)}
                        className="flex w-full items-center gap-2 px-4 py-2 text-sm text-charcoal hover:bg-charcoal/5"
                      >
                        <Copy size={16} />
                        Duplicate
                      </button>
                      {blueprint.status === 'archived' ? (
                        <button
                          onClick={() => handleRestore(blueprint.id)}
                          className="flex w-full items-center gap-2 px-4 py-2 text-sm text-softlime hover:bg-charcoal/5"
                        >
                          Restore
                        </button>
                      ) : (
                        <button
                          onClick={() => handleArchive(blueprint.id)}
                          className="flex w-full items-center gap-2 px-4 py-2 text-sm text-charcoal/60 hover:bg-charcoal/5"
                        >
                          <Archive size={16} />
                          Archive
                        </button>
                      )}
                      {!blueprint.is_default && (
                        <button
                          onClick={() => handleDelete(blueprint.id)}
                          className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
