import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import ShoppilotLoader from '../../components/ShoppilotLoader';
import { attendanceApi } from './attendanceApi';
import { apiError, extractToken, fmtTime } from './attendanceUtils';

const LABEL = { clock_in: 'Clock in', clock_out: 'Clock out' };

function makeIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export default function ClockFlow({ initialToken = null, onClose, onDone }) {
  const { token: authToken } = useAuth();
  const [step, setStep] = useState(initialToken ? 'loading' : 'scan');
  const [token, setToken] = useState(initialToken);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [cameraReady, setCameraReady] = useState(false);
  const videoRef = useRef(null);
  const handled = useRef(false);
  const saving = useRef(false);
  const idemKey = useRef(null);

  async function validate(qrToken) {
    setStep('loading');
    setError(null);
    saving.current = false;
    try {
      const value = await attendanceApi.validate(authToken, qrToken);
      if (!value.proposed_action) {
        setError({ code: 'blocked', message: value.blocked_reason || 'Attendance is not available right now.' });
        setStep('error');
        return;
      }
      idemKey.current = makeIdempotencyKey();
      setPreview(value);
      setStep('confirm');
    } catch (requestError) {
      setError(apiError(requestError));
      setStep('error');
    }
  }

  async function confirm() {
    if (saving.current || !preview || !idemKey.current) return;
    saving.current = true;
    setStep('saving');
    try {
      const value = await attendanceApi.record(authToken, {
        token,
        idempotency_key: idemKey.current,
        expected_action: preview.proposed_action,
      });
      setResult(value);
      setStep('success');
      onDone?.();
    } catch (requestError) {
      setError(apiError(requestError));
      setStep('error');
      saving.current = false;
    }
  }

  useEffect(() => {
    // Deep-link validation updates the modal when its initial token is checked.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialToken) validate(initialToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step !== 'scan') return undefined;
    handled.current = false;
    let controls;
    let cancelled = false;

    import('@zxing/browser').then(({ BrowserQRCodeReader }) => {
      if (cancelled) return null;
      return new BrowserQRCodeReader().decodeFromConstraints({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
          frameRate: { ideal: 24, max: 30 },
        },
      }, videoRef.current, (decoded) => {
        if (!decoded || handled.current) return;
        const qrToken = extractToken(decoded.getText());
        if (!qrToken) return;
        handled.current = true;
        controls?.stop();
        setToken(qrToken);
        validate(qrToken);
      });
    }).then((cameraControls) => {
      if (!cameraControls) return;
      if (cancelled) cameraControls.stop();
      else controls = cameraControls;
    }).catch(() => {
      setError({ code: 'camera', message: 'Camera unavailable. Allow camera access and open this page over HTTPS.' });
      setStep('error');
    });

    return () => { cancelled = true; controls?.stop(); };
    // Scanner is restarted only when the scan step is entered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const retrySameKey = error?.code === 'network' && preview;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/70 p-3 sm:items-center sm:p-6">
      <section role="dialog" aria-modal="true" aria-labelledby="attendance-title" className="w-full max-w-md overflow-hidden rounded-card border border-charcoal/10 bg-ivory shadow-soft">
        <header className="flex items-center justify-between border-b border-charcoal/10 px-5 py-4">
          <h2 id="attendance-title" className="font-display text-lg font-semibold text-charcoal">Attendance</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-charcoal/60 hover:bg-warmcream" aria-label="Close attendance">✕</button>
        </header>

        <div className="p-5">
          {step === 'scan' && (
            <>
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-field bg-[#07130f]">
                <video
                  ref={videoRef}
                  aria-label="QR code scanner"
                  onLoadedData={() => setCameraReady(true)}
                  className="absolute inset-0 h-full w-full object-cover"
                  muted
                  playsInline
                />
                {!cameraReady && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#07130f] text-white/75" role="status">
                    <ShoppilotLoader size={54} duration={1500} label="Starting camera…" />
                  </div>
                )}
                {cameraReady && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
                    <div className="relative h-2/3 w-2/3 rounded-2xl border-2 border-emerald-300/90 shadow-[0_0_0_999px_rgba(0,0,0,0.24)]">
                      <span className="absolute -left-0.5 -top-0.5 h-7 w-7 rounded-tl-xl border-l-4 border-t-4 border-emerald-300" />
                      <span className="absolute -right-0.5 -top-0.5 h-7 w-7 rounded-tr-xl border-r-4 border-t-4 border-emerald-300" />
                      <span className="absolute -bottom-0.5 -left-0.5 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-emerald-300" />
                      <span className="absolute -bottom-0.5 -right-0.5 h-7 w-7 rounded-br-xl border-b-4 border-r-4 border-emerald-300" />
                    </div>
                  </div>
                )}
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
                  {cameraReady ? 'Align the QR code in the frame' : 'Preparing scanner'}
                </span>
              </div>
              <p className="mt-3 text-center text-sm text-charcoal/60">Point the camera at your branch’s attendance QR code.</p>
            </>
          )}

          {(step === 'loading' || step === 'saving') && (
            <div className="flex min-h-40 items-center justify-center">
              <ShoppilotLoader size={56} duration={1500} label={step === 'saving' ? 'Recording attendance…' : 'Checking QR code…'} />
            </div>
          )}

          {step === 'confirm' && preview && (
            <div className="space-y-4 text-center">
              <p className="text-sm text-charcoal/55">{preview.branch.name}</p>
              <p className="font-display text-2xl font-semibold text-charcoal">{LABEL[preview.proposed_action]}?</p>
              <p className="text-sm text-charcoal/70">Time now: {fmtTime(preview.server_time)}</p>
              <p className="text-xs text-charcoal/45">The recorded time is set by the server when you confirm.</p>
              <button type="button" onClick={confirm} className="btn-primary w-full py-3">
                Confirm {LABEL[preview.proposed_action].toLowerCase()}
              </button>
            </div>
          )}

          {step === 'success' && result && (
            <div className="space-y-3 text-center">
              <div className="text-4xl" aria-hidden="true">✓</div>
              <p className="font-display text-xl font-semibold text-charcoal">
                {result.action === 'clock_in' ? 'Clocked in' : 'Clocked out'} at {fmtTime(result.occurred_at)}
              </p>
              <p className="text-sm text-charcoal/60">{result.branch.name}</p>
              <button type="button" onClick={onClose} className="btn-primary w-full py-3">Done</button>
            </div>
          )}

          {step === 'error' && (
            <div className="space-y-4 text-center">
              <div className="text-3xl text-warn" aria-hidden="true">!</div>
              <p role="alert" className="text-sm text-charcoal/75">{error?.message}</p>
              {retrySameKey ? (
                <button type="button" onClick={confirm} className="btn-primary w-full py-3">Try again</button>
              ) : error?.code !== 'blocked' && (
                <button type="button" onClick={() => { setError(null); setCameraReady(false); setStep('scan'); }} className="btn-primary w-full py-3">Scan again</button>
              )}
              <button type="button" onClick={onClose} className="btn-secondary w-full py-3">Close</button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
