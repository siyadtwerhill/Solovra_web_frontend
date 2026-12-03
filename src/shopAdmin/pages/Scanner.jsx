import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Check, Package, Plus, RefreshCw, Search } from "lucide-react";
import apiService, { API_BASE_URL } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";

const STORAGE_BASE = `${API_BASE_URL.replace(/\/api\/?$/, "")}/storage/`;

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];
// Native BarcodeDetector is inexpensive enough to sample at ~8 frames/sec,
// which feels much more responsive than waiting 300 ms between attempts.
const SCAN_INTERVAL_MS = 120;

/**
 * Called when the cashier taps "Add to Cart" on a scanned product.
 * There is no POS page yet, so this hands the product to the POS route via
 * router state. Replace the body once the POS cart exists.
 */
function addToCart(navigate, accountCode, product) {
  navigate(`/${accountCode}/v1/sales/pos`, { state: { scannedProduct: product } });
}

function Corner({ className }) {
  return <span className={`absolute h-9 w-9 border-softlime ${className}`} />;
}

export default function ScannerPage() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const accountCode = pathname.split('/')[1];

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const timerRef = useRef(null);
  const busyRef = useRef(false);
  const startLoopRef = useRef(null);

  // starting | scanning | looking | found | notfound | unavailable
  const [phase, setPhase] = useState("starting");
  const [message, setMessage] = useState(null); // camera / lookup problems
  const [result, setResult] = useState(null); // { barcode, product }
  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState("");

  /* ---------------- camera + detection ---------------- */
  const stopLoop = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const stopCamera = useCallback(() => {
    stopLoop();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, [stopLoop]);

  const lookup = useCallback(
    async (code) => {
      setPhase("looking");
      setMessage(null);
      try {
        const res = await apiService.lookupBarcode(token, code);
        if (res.found) {
          setResult({ barcode: code, product: res.product });
          setPhase("found");
        } else {
          setResult({ barcode: code, product: null });
          setPhase("notfound");
        }
      } catch (err) {
        setMessage(err.message);
        setPhase(streamRef.current ? "scanning" : "unavailable");
        busyRef.current = false;
        if (streamRef.current) startLoopRef.current?.();
      }
    },
    [token]
  );

  const startLoop = useCallback(() => {
    stopLoop();
    busyRef.current = false;
    videoRef.current?.play?.().catch(() => {});
    timerRef.current = setInterval(async () => {
      const video = videoRef.current;
      const detector = detectorRef.current;
      if (busyRef.current || !video || !detector || video.readyState < 2) return;
      try {
        const codes = await detector.detect(video);
        if (codes.length && !busyRef.current) {
          busyRef.current = true;
          stopLoop();
          video.pause(); // freeze the frame behind the result card
          lookup(codes[0].rawValue);
        }
      } catch {
        /* a failed frame is fine; try the next one */
      }
    }, SCAN_INTERVAL_MS);
  }, [lookup, stopLoop]);

  useEffect(() => {
    startLoopRef.current = startLoop;
    return () => { startLoopRef.current = null; };
  }, [startLoop]);

  const startCamera = useCallback(async () => {
    setResult(null);
    setMessage(null);
    setPhase("starting");

    if (!("BarcodeDetector" in window)) {
      setMessage(
        "This browser can't scan barcodes. Use Chrome on Android or desktop, or enter the barcode manually."
      );
      setPhase("unavailable");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage("Camera access needs a secure (HTTPS) connection. You can enter the barcode manually.");
      setPhase("unavailable");
      return;
    }

    try {
      if (!streamRef.current) {
        streamRef.current = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30, max: 30 },
          },
          audio: false,
        });
        const videoTrack = streamRef.current.getVideoTracks()[0];
        const capabilities = videoTrack?.getCapabilities?.();
        if (capabilities?.focusMode?.includes("continuous")) {
          videoTrack.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        }
      }
      if (!detectorRef.current) {
        try {
          detectorRef.current = new window.BarcodeDetector({ formats: FORMATS });
        } catch {
          detectorRef.current = new window.BarcodeDetector();
        }
      }
      if (videoRef.current) videoRef.current.srcObject = streamRef.current;
      setPhase("scanning");
      startLoop();
    } catch (err) {
      setMessage(
        err?.name === "NotAllowedError"
          ? "Camera permission was denied. Allow camera access in your browser, or enter the barcode manually."
          : "Couldn't start the camera. You can enter the barcode manually."
      );
      setPhase("unavailable");
    }
  }, [startLoop]);

  useEffect(() => {
    if (!token) return;
    // Start/stop the camera as an external browser resource for the active session.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startCamera();
    return stopCamera;
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  function scanAgain() {
    setResult(null);
    setMessage(null);
    setManualOpen(false);
    if (streamRef.current) {
      setPhase("scanning");
      startLoop();
    } else {
      startCamera();
    }
  }

  function submitManual(e) {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    stopLoop();
    videoRef.current?.pause?.();
    busyRef.current = true;
    lookup(code);
  }

  /* ---------------- render ---------------- */
  const product = result?.product;
  const productImage = product
    ? product.image_url ?? (product.image_path ? STORAGE_BASE + product.image_path : null)
    : null;
  const showViewfinder = phase === "starting" || phase === "scanning" || phase === "looking";

  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="font-display text-2xl font-semibold text-charcoal">Scan Product</h1>
      <p className="mt-1 text-sm text-charcoal/60">Point the camera at a product barcode.</p>

      {/* Viewfinder */}
      <div className="relative mt-5 aspect-[3/4] overflow-hidden rounded-card bg-charcoal">
        <video ref={videoRef} muted playsInline className="h-full w-full object-cover" />

        {showViewfinder && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2">
            <Corner className="left-0 top-0 rounded-tl-2xl border-l-4 border-t-4" />
            <Corner className="right-0 top-0 rounded-tr-2xl border-r-4 border-t-4" />
            <Corner className="bottom-0 left-0 rounded-bl-2xl border-b-4 border-l-4" />
            <Corner className="bottom-0 right-0 rounded-br-2xl border-b-4 border-r-4" />
          </div>
        )}

        {phase === "looking" && (
          <div className="absolute inset-0 flex items-center justify-center bg-charcoal/60">
            <ShoppilotLoader size={60} duration={1800} label="Looking up product..." />
          </div>
        )}

        {phase === "unavailable" && (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
            <p className="text-sm text-ivory/80">{message}</p>
          </div>
        )}
      </div>

      {message && phase !== "unavailable" && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {message}
        </div>
      )}

      {/* Result card */}
      <div className="mt-4 rounded-card border border-charcoal/10 bg-ivory p-5 shadow-sm">
        {phase === "found" && product && (
          <>
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-olive text-ivory">
                <Check size={16} strokeWidth={3} />
              </span>
              <h2 className="font-display text-lg font-semibold text-charcoal">Product Found</h2>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-field border border-charcoal/10 bg-warmcream">
                {productImage ? (
                  <img src={productImage} alt={product.name} className="h-full w-full object-cover" />
                ) : (
                  <Package size={24} className="text-charcoal/30" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold text-charcoal">{product.name}</p>
                <p className="text-sm text-charcoal/60">SKU: {product.sku}</p>
                <p className="text-sm text-charcoal/60">Barcode: {result.barcode}</p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => addToCart(navigate, accountCode, product)}
                className="btn-primary w-full"
              >
                Add to Cart
              </button>
              <Link to={`/${accountCode}/v1/products/${product.id}`} className="btn-secondary w-full">
                View Product
              </Link>
            </div>
          </>
        )}

        {phase === "notfound" && (
          <>
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-charcoal/10 text-charcoal/60">
                <Package size={16} />
              </span>
              <h2 className="font-display text-lg font-semibold text-charcoal">No product found</h2>
            </div>
            <p className="mt-3 text-sm text-charcoal/70">
              Nothing in your catalog uses barcode{" "}
              <span className="font-semibold text-charcoal">{result?.barcode}</span>.
            </p>
            <div className="mt-5 space-y-2.5">
              {can("products.create") && (
                <Link
                  to={`/${accountCode}/v1/products/create?barcode=${encodeURIComponent(result.barcode)}`}
                  className="btn-primary flex w-full items-center justify-center gap-2"
                >
                  <Plus size={16} />
                  Create Product
                </Link>
              )}
            </div>
          </>
        )}

        {(phase === "starting" || phase === "scanning" || phase === "looking") && (
          <p className="text-center text-sm text-charcoal/60">
            {phase === "looking" ? "Checking your catalog…" : "Hold the barcode inside the frame."}
          </p>
        )}

        {phase === "unavailable" && (
          <p className="text-center text-sm text-charcoal/60">Camera scanning isn&rsquo;t available.</p>
        )}

        {/* Secondary actions (always available) */}
        <div className={phase === "found" || phase === "notfound" ? "mt-2.5 space-y-2.5" : "mt-4 space-y-2.5"}>
          {!manualOpen ? (
            <button type="button" onClick={() => setManualOpen(true)} className="btn-secondary w-full">
              <Search size={16} />
              Search Manually
            </button>
          ) : (
            <form onSubmit={submitManual} className="flex gap-2">
              <input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Type or paste a barcode"
                aria-label="Barcode"
                inputMode="numeric"
                autoFocus
                className="field-input"
              />
              <button type="submit" disabled={!manualCode.trim() || phase === "looking"} className="btn-primary">
                Search
              </button>
            </form>
          )}

          {(phase === "found" || phase === "notfound") && (
            <button
              type="button"
              onClick={scanAgain}
              className="flex w-full items-center justify-center gap-2 rounded-field px-5 py-2 text-sm font-medium text-charcoal/60 transition hover:bg-charcoal/5"
            >
              <RefreshCw size={15} />
              Scan another
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
