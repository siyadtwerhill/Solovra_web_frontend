import { useEffect, useMemo, useState } from "react";
import {
  Camera,
  Check,
  Pencil,
  X,
} from "lucide-react";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";

/*
|--------------------------------------------------------------------------
| Section configuration
|--------------------------------------------------------------------------
*/

const SECTION_FIELDS = {
  personal: ["name", "email", "phone", "profile_photo"],
  shop: ["shop_name", "location", "address", "shop_phone"],
  business: ["business_type", "tax_id", "description", "website"],
};

const EMPTY_PROFILE = {
  name: "",
  email: "",
  phone: "",
  profile_photo: null,

  shop_name: "",
  location: "",
  address: "",
  shop_phone: "",

  business_type: "",
  tax_id: "",
  description: "",
  website: "",

  plan_name: "",
};

/*
|--------------------------------------------------------------------------
| Helpers
|--------------------------------------------------------------------------
*/

const cloneProfile = (profile) => ({
  ...profile,
});

const pickFields = (source, fields) =>
  fields.reduce((result, field) => {
    result[field] = source[field];
    return result;
  }, {});

const buildProfileData = (userData) => ({
  name: userData?.name || "",
  email: userData?.email || "",
  phone: userData?.phone || "",
  profile_photo: userData?.profile_photo || null,

  shop_name: userData?.shop_owner?.shop_name || "",
  location: userData?.shop_owner?.location || "",
  address: userData?.shop_owner?.address || "",
  shop_phone: userData?.shop_owner?.phone || "",

  business_type: userData?.shop_owner?.business_type || "",
  tax_id: userData?.shop_owner?.tax_id || "",
  description: userData?.shop_owner?.description || "",
  website: userData?.shop_owner?.website || "",

  // Read-only — plans are managed via billing/subscription, not this form.
  plan_name: userData?.shop_owner?.plan?.name || "",
});

/*
|--------------------------------------------------------------------------
| Reusable field
|--------------------------------------------------------------------------
*/

function ProfileField({
  label,
  value,
  editing,
  placeholder = "",
  type = "text",
  as = "input",
  required = false,
  rows = 4,
  onChange,
}) {
  return (
    <div>
      <label className="field-label">
        {label}
        {required && (
          <span className="ml-1 text-coral" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {editing ? (
        as === "textarea" ? (
          <textarea
            value={value || ""}
            placeholder={placeholder}
            required={required}
            rows={rows}
            onChange={onChange}
            className="field-input min-h-[100px] resize-y"
          />
        ) : (
          <input
            type={type}
            value={value || ""}
            placeholder={placeholder}
            required={required}
            onChange={onChange}
            className="field-input"
          />
        )
      ) : (
        <p className="min-h-[40px] px-1 py-2 text-sm leading-6 text-charcoal">
          {value ? (
            value
          ) : (
            <span className="text-charcoal/40">Not set</span>
          )}
        </p>
      )}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| Card header — the edit trigger is a labeled pill (icon + text) rather
| than a bare icon circle, so it reads as a proper control with its own
| footprint instead of a mark floating in the corner.
|--------------------------------------------------------------------------
*/

function CardHeader({
  title,
  subtitle,
  editing,
  saving,
  onEdit,
  onCancel,
  badge,
}) {
  return (
    <div className="mb-8 flex items-center justify-between gap-4 border-b border-charcoal/10 pb-5">
      <div>
        <div className="flex items-center gap-2.5">
          <h2 className="font-display text-lg font-semibold text-charcoal">
            {title}
          </h2>

          {badge && (
            <span className="rounded-full bg-olive/10 px-2.5 py-0.5 text-xs font-medium text-olive">
              {badge}
            </span>
          )}
        </div>

        <p className="mt-1.5 text-sm text-charcoal/60">{subtitle}</p>
      </div>

      <button
        type="button"
        onClick={editing ? onCancel : onEdit}
        disabled={saving}
        aria-label={editing ? `Cancel ${title}` : `Edit ${title}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-charcoal/10 px-3.5 py-1.5 text-xs font-semibold text-charcoal/70 transition hover:border-olive hover:text-olive disabled:cursor-not-allowed disabled:opacity-50"
      >
        {editing ? <X size={14} /> : <Pencil size={14} />}
        {editing ? "Cancel" : "Edit"}
      </button>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| Save bar
|--------------------------------------------------------------------------
*/

function SaveBar({ saving, onCancel }) {
  return (
    <div className="mt-8 flex items-center justify-end gap-3 border-t border-charcoal/10 pt-5">
      <button
        type="button"
        onClick={onCancel}
        disabled={saving}
        className="btn-secondary disabled:cursor-not-allowed disabled:opacity-50"
      >
        Cancel
      </button>

      <button
        type="submit"
        disabled={saving}
        className="btn-primary inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {saving ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Saving...
          </>
        ) : (
          <>
            <Check size={16} />
            Save changes
          </>
        )}
      </button>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| Profile page
|--------------------------------------------------------------------------
*/

export default function ProfilePage() {
  const [loading, setLoading] = useState(true);

  const [profile, setProfile] = useState(EMPTY_PROFILE);

  /*
   * `originalProfile` represents the last successfully saved server state.
   * It is used by Cancel.
   */
  const [originalProfile, setOriginalProfile] = useState(EMPTY_PROFILE);

  const [editing, setEditing] = useState({
    personal: false,
    shop: false,
    business: false,
  });

  /*
   * Saving is tracked per section so one section doesn't unnecessarily
   * disable unrelated sections.
   */
  const [saving, setSaving] = useState({
    personal: false,
    shop: false,
    business: false,
  });

  const [previewUrl, setPreviewUrl] = useState(null);

  const [message, setMessage] = useState({
    type: "",
    text: "",
  });

  /*
   * Prevent object URL memory leaks.
   */
  useEffect(() => {
    return () => {
      if (previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  /*
   |--------------------------------------------------------------------------
   | Load profile
   |--------------------------------------------------------------------------
   */

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    setLoading(true);

    try {
      const token = localStorage.getItem("auth_token");

      if (!token) {
        throw new Error("Authentication token not found.");
      }

      const userData = await apiService.getUser(token);
      const nextProfile = buildProfileData(userData);

      setProfile(nextProfile);
      setOriginalProfile(cloneProfile(nextProfile));

      setPreviewUrl(nextProfile.profile_photo || null);

      setEditing({
        personal: false,
        shop: false,
        business: false,
      });

      setMessage({
        type: "",
        text: "",
      });
    } catch (error) {
      console.error("Failed to load profile:", error);

      setMessage({
        type: "error",
        text:
          error?.response?.data?.message ||
          error?.message ||
          "Failed to load your profile. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  /*
   |--------------------------------------------------------------------------
   | Update a single field
   |--------------------------------------------------------------------------
   */

  const updateField = (field, value) => {
    setProfile((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  /*
   |--------------------------------------------------------------------------
   | Start editing
   |--------------------------------------------------------------------------
   */

  const startEdit = (section) => {
    setMessage({
      type: "",
      text: "",
    });

    setEditing((previous) => ({
      ...previous,
      [section]: true,
    }));
  };

  /*
   |--------------------------------------------------------------------------
   | Cancel editing
   |--------------------------------------------------------------------------
   */

  const cancelEdit = (section) => {
    const fields = SECTION_FIELDS[section];

    if (!fields) return;

    setProfile((previous) => ({
      ...previous,
      ...pickFields(originalProfile, fields),
    }));

    /*
     * Restore the last saved profile photo.
     */
    if (section === "personal") {
      setPreviewUrl(originalProfile.profile_photo || null);
    }

    setEditing((previous) => ({
      ...previous,
      [section]: false,
    }));

    setMessage({
      type: "",
      text: "",
    });
  };

  /*
   |--------------------------------------------------------------------------
   | Handle profile photo
   |--------------------------------------------------------------------------
   */

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    /*
     * Client-side validation.
     */
    if (!file.type.startsWith("image/")) {
      setMessage({
        type: "error",
        text: "Please select a valid image file.",
      });

      event.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setMessage({
        type: "error",
        text: "Profile photo must be smaller than 2MB.",
      });

      event.target.value = "";
      return;
    }

    /*
     * Revoke the previous temporary object URL.
     */
    if (previewUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }

    const objectUrl = URL.createObjectURL(file);

    updateField("profile_photo", file);
    setPreviewUrl(objectUrl);

    setMessage({
      type: "",
      text: "",
    });
  };

  /*
   |--------------------------------------------------------------------------
   | Build FormData
   |--------------------------------------------------------------------------
   |
   | Only fields belonging to the edited section are sent.
   |
   */

  const buildFormData = (section) => {
    const formData = new FormData();
    const fields = SECTION_FIELDS[section];

    fields.forEach((field) => {
      const value = profile[field];

      /*
       * Don't send the existing image URL as a file.
       */
      if (field === "profile_photo") {
        if (value instanceof File) {
          formData.append("profile_photo", value);
        }

        return;
      }

      /*
       * Always send text fields, including empty strings,
       * so the backend can clear a previously saved value.
       */
      formData.append(field, value ?? "");
    });

    /*
     * If your Laravel endpoint requires method spoofing for a POST
     * multipart request, uncomment:
     *
     * formData.append("_method", "PUT");
     */

    return formData;
  };

  /*
   |--------------------------------------------------------------------------
   | Save section
   |--------------------------------------------------------------------------
   */

  const saveSection = async (section) => {
    if (!SECTION_FIELDS[section]) return;

    setMessage({
      type: "",
      text: "",
    });

    setSaving((previous) => ({
      ...previous,
      [section]: true,
    }));

    try {
      const token = localStorage.getItem("auth_token");

      if (!token) {
        throw new Error("Authentication token not found.");
      }

      const formData = buildFormData(section);

      await apiService.updateProfile(token, formData);

      /*
       * IMPORTANT:
       * Reload the profile from the backend after saving.
       *
       * This prevents React state from becoming the source of truth
       * when the backend transforms/normalizes uploaded or saved data.
       */
      const userData = await apiService.getUser(token);
      const nextProfile = buildProfileData(userData);

      setProfile(nextProfile);
      setOriginalProfile(cloneProfile(nextProfile));

      /*
       * Replace temporary photo preview with the actual server photo.
       */
      if (section === "personal") {
        if (previewUrl?.startsWith("blob:")) {
          URL.revokeObjectURL(previewUrl);
        }

        setPreviewUrl(nextProfile.profile_photo || null);
      }

      /*
       * Keep auth_user synchronized if your app uses it elsewhere.
       */
      localStorage.setItem("auth_user", JSON.stringify(userData));

      setEditing((previous) => ({
        ...previous,
        [section]: false,
      }));

      setMessage({
        type: "success",
        text: `${getSectionLabel(section)} updated successfully.`,
      });
    } catch (error) {
      console.error(`Failed to save ${section} profile:`, error);

      /*
       * Laravel validation errors are commonly returned as:
       * response.data.errors
       */
      const validationErrors = error?.response?.data?.errors;

      let errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        `Failed to update ${getSectionLabel(section).toLowerCase()}.`;

      if (validationErrors) {
        const firstError = Object.values(validationErrors)
          .flat()
          .find(Boolean);

        if (firstError) {
          errorMessage = firstError;
        }
      }

      setMessage({
        type: "error",
        text: errorMessage,
      });
    } finally {
      setSaving((previous) => ({
        ...previous,
        [section]: false,
      }));
    }
  };

  /*
   |--------------------------------------------------------------------------
   | Section labels
   |--------------------------------------------------------------------------
   */

  const getSectionLabel = (section) => {
    const labels = {
      personal: "Personal information",
      shop: "Shop information",
      business: "Business details",
    };

    return labels[section] || "Profile";
  };

  /*
   |--------------------------------------------------------------------------
   | Derived state
   |--------------------------------------------------------------------------
   */

  const profileInitial = useMemo(() => {
    const name = profile.name?.trim();

    return name ? name.charAt(0).toUpperCase() : "?";
  }, [profile.name]);

  /*
   |--------------------------------------------------------------------------
   | Loading state
   |--------------------------------------------------------------------------
   */

  if (loading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <ShoppilotLoader size={60} label="Loading profile..." />
      </div>
    );
  }

  /*
   |--------------------------------------------------------------------------
   | Render
   |--------------------------------------------------------------------------
   */

  return (
    <div className="max-w-4xl pb-10">
      {/* Page heading */}
      <div className="mb-10">
        <h1 className="font-display text-2xl font-semibold text-charcoal">
          Profile
        </h1>

        <p className="mt-1.5 text-sm text-charcoal/60">
          Manage your account settings and shop information
        </p>
      </div>

      {/* Global feedback */}
      {message.text && (
        <div
          role="alert"
          className={`mb-8 rounded-field border px-4 py-3 text-sm ${
            message.type === "success"
              ? "border-softlime/40 bg-softlime/20 text-charcoal"
              : "border-coral/30 bg-coral/10 text-coral"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="space-y-8">
        {/* ================================================================
            PERSONAL INFORMATION — photo sits beside the fields instead of
            stacked above them, so the card reads as one composed unit
            instead of two disconnected rows.
        ================================================================= */}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveSection("personal");
          }}
          className="card p-6 shadow-sm sm:p-8"
        >
          <CardHeader
            title="Personal Information"
            subtitle="Update your personal details"
            editing={editing.personal}
            saving={saving.personal}
            onEdit={() => startEdit("personal")}
            onCancel={() => cancelEdit("personal")}
          />

          <div className="flex flex-col gap-8 sm:flex-row sm:items-start">
            {/* Photo column */}
            <div className="flex items-center gap-5 sm:w-52 sm:flex-shrink-0 sm:flex-col sm:items-start sm:gap-4">
              <div className="relative shrink-0">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Profile"
                    className="h-24 w-24 rounded-full border-2 border-charcoal/10 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full bg-olive/15 text-3xl font-semibold text-olive">
                    {profileInitial}
                  </div>
                )}

                {editing.personal && (
                  <label
                    htmlFor="profile_photo"
                    title="Change profile photo"
                    className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-olive text-ivory shadow-sm transition hover:bg-olive-dark"
                  >
                    <Camera size={16} />

                    <input
                      id="profile_photo"
                      name="profile_photo"
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <h3 className="font-medium text-charcoal">Profile Photo</h3>

                <p className="mt-1 text-sm text-charcoal/60">
                  {editing.personal
                    ? "JPG, PNG, GIF or WebP. Max 2MB."
                    : "Click edit to change your photo."}
                </p>
              </div>
            </div>

            {/* Fields */}
            <div className="grid flex-1 gap-6 sm:grid-cols-3">
              <ProfileField
                label="Full Name"
                value={profile.name}
                editing={editing.personal}
                type="text"
                required
                onChange={(event) =>
                  updateField("name", event.target.value)
                }
              />

              <ProfileField
                label="Email Address"
                value={profile.email}
                editing={editing.personal}
                type="email"
                required
                onChange={(event) =>
                  updateField("email", event.target.value)
                }
              />

              <ProfileField
                label="Phone Number"
                value={profile.phone}
                editing={editing.personal}
                type="tel"
                placeholder="Enter your phone number"
                onChange={(event) =>
                  updateField("phone", event.target.value)
                }
              />
            </div>
          </div>

          {editing.personal && (
            <SaveBar
              saving={saving.personal}
              onCancel={() => cancelEdit("personal")}
            />
          )}
        </form>

        {/* ================================================================
            SHOP INFORMATION
        ================================================================= */}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveSection("shop");
          }}
          className="card p-6 shadow-sm sm:p-8"
        >
          <CardHeader
            title="Shop Information"
            subtitle="Update your shop details"
            editing={editing.shop}
            saving={saving.shop}
            onEdit={() => startEdit("shop")}
            onCancel={() => cancelEdit("shop")}
            badge={profile.plan_name ? `${profile.plan_name} Plan` : null}
          />

          <div className="grid gap-6 sm:grid-cols-3">
            <ProfileField
              label="Shop Name"
              value={profile.shop_name}
              editing={editing.shop}
              type="text"
              placeholder="Enter your shop name"
              onChange={(event) =>
                updateField("shop_name", event.target.value)
              }
            />

            <ProfileField
              label="Location"
              value={profile.location}
              editing={editing.shop}
              type="text"
              placeholder="City, State/Province"
              onChange={(event) =>
                updateField("location", event.target.value)
              }
            />

            <ProfileField
              label="Shop Phone"
              value={profile.shop_phone}
              editing={editing.shop}
              type="tel"
              placeholder="Shop contact number"
              onChange={(event) =>
                updateField("shop_phone", event.target.value)
              }
            />
          </div>

          {/* Separated from the short-field row above so the long field
              doesn't just trail off the grid with no visual break. */}
          <div className="mt-6 border-t border-charcoal/5 pt-6">
            <ProfileField
              label="Address"
              value={profile.address}
              editing={editing.shop}
              type="text"
              placeholder="Street address"
              onChange={(event) =>
                updateField("address", event.target.value)
              }
            />
          </div>

          {editing.shop && (
            <SaveBar
              saving={saving.shop}
              onCancel={() => cancelEdit("shop")}
            />
          )}
        </form>

        {/* ================================================================
            BUSINESS DETAILS
        ================================================================= */}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveSection("business");
          }}
          className="card p-6 shadow-sm sm:p-8"
        >
          <CardHeader
            title="Business Details"
            subtitle="Additional information about your business"
            editing={editing.business}
            saving={saving.business}
            onEdit={() => startEdit("business")}
            onCancel={() => cancelEdit("business")}
          />

          <div className="grid gap-6 sm:grid-cols-3">
            <ProfileField
              label="Business Type"
              value={profile.business_type}
              editing={editing.business}
              type="text"
              placeholder="e.g. Retail, Restaurant, Service"
              onChange={(event) =>
                updateField("business_type", event.target.value)
              }
            />

            <ProfileField
              label="Tax ID"
              value={profile.tax_id}
              editing={editing.business}
              type="text"
              placeholder="Business tax identification number"
              onChange={(event) =>
                updateField("tax_id", event.target.value)
              }
            />

            <ProfileField
              label="Website"
              value={profile.website}
              editing={editing.business}
              type="url"
              placeholder="https://yourwebsite.com"
              onChange={(event) =>
                updateField("website", event.target.value)
              }
            />
          </div>

          <div className="mt-6 border-t border-charcoal/5 pt-6">
            <ProfileField
              label="Description"
              value={profile.description}
              editing={editing.business}
              as="textarea"
              rows={4}
              placeholder="Brief description of your business"
              onChange={(event) =>
                updateField("description", event.target.value)
              }
            />
          </div>

          {editing.business && (
            <SaveBar
              saving={saving.business}
              onCancel={() => cancelEdit("business")}
            />
          )}
        </form>
      </div>
    </div>
  );
}