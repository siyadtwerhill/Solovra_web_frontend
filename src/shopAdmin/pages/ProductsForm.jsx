import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import { ArrowRight, Camera, Package, Trash2 } from "lucide-react";
import apiService, { API_BASE_URL } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import ShoppilotLoader from "../../components/ShoppilotLoader";

const STORAGE_BASE = `${API_BASE_URL.replace(/\/api\/?$/, "")}/storage/`;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // backend: image|max:2048 (KB)

function toList(res, key) {
  const d = res?.[key] ?? res?.data ?? res;
  if (Array.isArray(d)) return d;
  return Array.isArray(d?.data) ? d.data : [];
}

/**
 * One form for both routes:
 *   /v1/products/create      → create (optionally ?barcode=... from the scanner)
 *   /v1/products/:id/edit    → edit
 */
export default function ProductFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const scannedBarcode = !isEdit ? searchParams.get("barcode") : null;
  const { token } = useAuth();
  const { pathname } = useLocation();
  const accountCode = pathname.split('/')[1];

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [description, setDescription] = useState("");

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null); // object URL for a newly chosen file
  const [existingImage, setExistingImage] = useState(null); // saved image (edit mode)
  const [removeImage, setRemoveImage] = useState(false);

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const fileInputRef = useRef(null);

  // categories + brands (+ the product itself in edit mode)
  useEffect(() => {
    if (!token) return;
    let active = true;

    async function init() {
      setLoading(true);
      try {
        const [c, b, p] = await Promise.all([
          apiService.getCategories(token),
          apiService.getBrands(token),
          isEdit ? apiService.getProduct(token, id) : Promise.resolve(null),
        ]);
        if (!active) return;
        setCategories(toList(c, "categories"));
        setBrands(toList(b, "brands"));

        if (p) {
          const product = p.product;
          setName(product.name ?? "");
          setCategoryId(product.category_id ? String(product.category_id) : "");
          setBrandId(product.brand_id ? String(product.brand_id) : "");
          setDescription(product.description ?? "");
          setExistingImage(
            product.image_url ?? (product.image_path ? STORAGE_BASE + product.image_path : null)
          );
        }
        setError(null);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [token, id, isEdit]);

  // free the object URL when the preview changes / unmounts
  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Image must be 2 MB or smaller.");
      return;
    }
    setError(null);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setRemoveImage(false);
  }

  function handleRemoveImage() {
    setImageFile(null);
    setImagePreview(null);
    if (existingImage) setRemoveImage(true);
  }

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setError("Product name is required.");
    if (!categoryId) return setError("Please choose a category.");

    setSaving(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("category_id", categoryId);
      fd.append("brand_id", brandId); // "" → null on the server, which also clears the brand
      fd.append("description", description);
      if (imageFile) fd.append("image", imageFile);
      if (isEdit && removeImage && !imageFile) fd.append("remove_image", "1");
      if (!isEdit && scannedBarcode) fd.append("scanned_barcode", scannedBarcode);

      const data = isEdit
        ? await apiService.updateProduct(token, id, fd)
        : await apiService.createProduct(token, fd);

      navigate(`/${accountCode}/v1/products/${data.product.id}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  const shownImage = imagePreview ?? (removeImage ? null : existingImage);
  const canRemove = Boolean(imagePreview || (existingImage && !removeImage));

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <ShoppilotLoader size={60} duration={1800} label="Loading..." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-2xl font-semibold text-charcoal">
        {isEdit ? "Edit Product" : "Add Product"}
      </h1>

      {scannedBarcode && (
        <div className="mt-4 rounded-field border border-olive/30 bg-softlime/20 px-4 py-3 text-sm text-charcoal">
          Barcode <span className="font-semibold">{scannedBarcode}</span> from the scanner will be
          attached to this product.
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}

      <form onSubmit={submit} className="mt-6">
        <div className="grid gap-6 md:grid-cols-[15rem_1fr]">
          {/* Image */}
          <div className="self-start rounded-card border border-charcoal/10 bg-ivory p-4">
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-field bg-warmcream">
              {shownImage ? (
                <img src={shownImage} alt="Product" className="h-full w-full object-cover" />
              ) : (
                <Package size={40} className="text-charcoal/30" />
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFile}
              className="hidden"
            />

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary w-full py-2"
              >
                <Camera size={16} />
                {shownImage ? "Change Image" : "Add Image"}
              </button>
              <button
                type="button"
                onClick={handleRemoveImage}
                disabled={!canRemove}
                className="flex w-full items-center justify-center gap-2 rounded-field px-5 py-2 text-sm font-medium text-charcoal/60 transition hover:bg-charcoal/5 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Trash2 size={16} />
                Remove
              </button>
            </div>
            <p className="mt-3 text-center text-xs text-charcoal/50">JPG or PNG, up to 2 MB</p>
          </div>

          {/* Basic information */}
          <div className="rounded-card border border-charcoal/10 bg-ivory p-6">
            <h2 className="font-display text-lg font-semibold text-charcoal">Basic Information</h2>

            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="name" className="field-label">
                  Product Name <span className="text-coral">*</span>
                </label>
                <input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={255}
                  required
                  className="field-input"
                />
              </div>

              <div>
                <label htmlFor="category" className="field-label">
                  Category <span className="text-coral">*</span>
                </label>
                <select
                  id="category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  required
                  className="field-input cursor-pointer"
                >
                  <option value="">Select a category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {categories.length === 0 && (
                  <p className="mt-1.5 text-xs text-charcoal/50">
                    No categories yet.{" "}
                    <Link to={`/${accountCode}/v1/products/categories`} className="font-semibold text-olive-dark hover:underline">
                      Create one
                    </Link>
                    .
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="brand" className="field-label">
                  Brand
                </label>
                <select
                  id="brand"
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  className="field-input cursor-pointer"
                >
                  <option value="">No brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="description" className="field-label">
                  Description
                </label>
                <textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={5}
                  className="field-input resize-y"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate(isEdit ? `/${accountCode}/v1/products/${id}` : `/${accountCode}/v1/products`)}
            disabled={saving}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
            {saving ? "Saving…" : isEdit ? "Save Changes" : "Next"}
            {!saving && !isEdit && <ArrowRight size={16} />}
          </button>
        </div>
      </form>
    </div>
  );
}