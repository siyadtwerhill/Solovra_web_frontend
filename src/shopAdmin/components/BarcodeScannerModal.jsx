import { useState, useEffect, useRef } from "react";
import { X, Camera, Loader2 } from "lucide-react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";

const NATIVE_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];
const FALLBACK_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.QR_CODE,
];

export default function BarcodeScannerModal({ isOpen, onClose, onScan }) {
  const [status, setStatus] = useState("idle"); // idle | starting | scanning | done | error
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [session, setSession] = useState(0);
  const [nativeMode, setNativeMode] = useState(false);
  const onScanRef = useRef(onScan);
  const videoRef = useRef(null);
  const lastStopRef = useRef(Promise.resolve());

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!isOpen) return undefined;

    let cancelled = false;
    let handled = false;
    let stopPromise = null;
    let startPromise = Promise.resolve();
    let scanner = null;
    let stream = null;
    let scanTimer = null;

    // Reset UI state when the user opens/restarts the scanner session.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus("starting");
    setError(null);
    setResult(null);
    setNativeMode(false);

    const stop = () => {
      if (!stopPromise) {
        stopPromise = startPromise.then(async () => {
          if (scanTimer !== null) window.clearTimeout(scanTimer);
          scanTimer = null;
          stream?.getTracks().forEach((track) => track.stop());
          stream = null;
          if (videoRef.current) videoRef.current.srcObject = null;
          try {
            if (scanner?.isScanning) await scanner.stop();
          } catch {
            // Camera may already have been released by the browser.
          }
          try {
            scanner?.clear();
          } catch {
            // A failed start has nothing to clear.
          }
        });
        lastStopRef.current = stopPromise;
      }
      return stopPromise;
    };

    const onDecoded = (code) => {
      if (handled || cancelled || !code) return;
      handled = true;
      setResult(code);
      setStatus("done");
      stop();
      onScanRef.current?.(code);
    };

    startPromise = lastStopRef.current
      .then(async () => {
        if (cancelled) return;

        const Detector = window.BarcodeDetector;
        if (Detector && navigator.mediaDevices?.getUserMedia) {
          let detector = null;
          try {
            const supported = typeof Detector.getSupportedFormats === "function"
              ? await Detector.getSupportedFormats()
              : NATIVE_FORMATS;
            const formats = NATIVE_FORMATS.filter((format) => supported.includes(format));
            if (formats.length) detector = new Detector({ formats });
          } catch {
            // Fall back to html5-qrcode if native decoding isn't available for these formats.
          }

          if (detector) {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: {
                facingMode: { ideal: "environment" },
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 30, max: 30 },
              },
            });
            const videoTrack = stream.getVideoTracks()[0];
            const capabilities = videoTrack?.getCapabilities?.();
            if (capabilities?.focusMode?.includes("continuous")) {
              videoTrack.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
            }

            const video = videoRef.current;
            if (cancelled || !video) {
              stream.getTracks().forEach((track) => track.stop());
              stream = null;
              return;
            }

            video.srcObject = stream;
            await video.play();
            if (cancelled) return;

            setNativeMode(true);
            setStatus("scanning");
            const scanFrame = async () => {
              if (cancelled || handled) return;
              if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
                try {
                  const codes = await detector.detect(video);
                  if (codes.length) {
                    onDecoded(codes[0].rawValue);
                    return;
                  }
                } catch {
                  // Ignore a frame while autofocus or exposure is settling.
                }
              }
              scanTimer = window.setTimeout(scanFrame, 60);
            };
            scanFrame();
            return;
          }
        }

        if (cancelled) return;
        scanner = new Html5Qrcode("reader", {
          formatsToSupport: FALLBACK_FORMATS,
          verbose: false,
        });
        await scanner.start(
          { facingMode: "environment" },
          { fps: 12, qrbox: { width: 320, height: 180 } },
          onDecoded,
          () => {} // Ignore expected per-frame no-match events.
        );
      })
      .then(() => {
        if (!cancelled && !handled) setStatus("scanning");
      })
      .catch(() => {
        if (!cancelled) {
          setError("Camera access denied or not available");
          setStatus("error");
        }
      });

    return () => {
      cancelled = true;
      stop();
    };
  }, [isOpen, session]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/80 backdrop-blur-sm">
      <div className="card w-full max-w-md p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-charcoal">
            <Camera size={20} className="text-olive-dark" />
            Scan Barcode
          </h3>
          <button type="button" onClick={onClose} className="text-charcoal/40 transition hover:text-charcoal">
            <X size={20} />
          </button>
        </div>

        <div className="relative h-64 w-full overflow-hidden rounded-field bg-charcoal/5">
          <video ref={videoRef} muted playsInline className={`h-full w-full object-cover ${nativeMode ? "" : "hidden"}`} />
          {/* Html5Qrcode owns this element only when native BarcodeDetector isn't supported. */}
          <div id="reader" className={`h-full w-full ${nativeMode ? "hidden" : ""}`} />

          {status === "starting" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-charcoal/50">
              <Loader2 className="animate-spin" size={24} />
              <span className="text-sm">Initializing camera...</span>
            </div>
          )}
          {status === "error" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-ivory p-4 text-center">
              <p className="mb-2 text-sm text-coral">{error}</p>
              <p className="text-xs text-charcoal/50">Allow camera access and use HTTPS or localhost.</p>
            </div>
          )}
          {status === "done" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-ivory p-4 text-center">
              <p className="mb-2 text-sm font-medium text-charcoal">Barcode detected</p>
              <p className="font-mono text-base text-olive-dark">{result}</p>
              <p className="mt-2 text-xs text-charcoal/60">
                The barcode was read. Check the POS message to confirm the product was added; a stock warning means this branch has no available stock.
              </p>
              <button type="button" onClick={onClose} className="btn-primary mt-3 text-sm">
                Back to POS
              </button>
              <button type="button" onClick={() => setSession((value) => value + 1)} className="btn-secondary mt-3 text-sm">
                Scan again
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 text-center">
          <p className="text-xs text-charcoal/50">Point your camera at a product barcode to scan it</p>
        </div>
      </div>
    </div>
  );
}
