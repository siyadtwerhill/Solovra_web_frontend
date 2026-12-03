import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Lock, Mail, Store, User } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import ShoppilotLoader from "../components/ShoppilotLoader";
import AuthLayout, { AuthField, PasswordToggle } from "../components/AuthLayout";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.88 2.7-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.95v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.95 10.7A5.4 5.4 0 0 1 3.67 9c0-.59.1-1.17.28-1.7V4.97H.95A9 9 0 0 0 0 9c0 1.45.35 2.83.95 4.03l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .95 4.97l3 2.33C4.66 5.17 6.65 3.58 9 3.58z" />
    </svg>
  );
}

function getPasswordStrength(password) {
  if (!password) return { label: "", score: 0 };
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return { label: "Weak", score: 1 };
  if (score <= 3) return { label: "Okay", score: 2 };
  return { label: "Strong", score: 3 };
}

const STRENGTH_COLOR = { 1: "bg-coral", 2: "bg-warn", 3: "bg-olive" };

export default function SignupPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [ownerName, setOwnerName] = useState("");
  const [shopName, setShopName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [loaderVisible, setLoaderVisible] = useState(false);

  const strength = getPasswordStrength(password);
  const { register } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!agreed) {
      setError("Please agree to the Terms and Privacy Policy to continue.");
      return;
    }

    setSubmitting(true);
    setLoaderVisible(true);
    try {
      const userData = {
        owner_name: ownerName,
        shop_name: shopName,
        email,
        password,
      };

      const result = await register(userData);

      if (result.success) {
        // Fade out loader before navigation
        setLoaderVisible(false);
        setTimeout(() => {
          navigate(`/${result.accountCode}/v1`);
        }, 200);
      } else {
        setLoaderVisible(false);
        setError(result.error || "Couldn't create your account. Please try again.");
      }
    } catch (err) {
      setLoaderVisible(false);
      console.error("SIGNUP THREW:", err);
      setError("Couldn't create your account. Please try again.");
    } finally {
      setTimeout(() => {
        setSubmitting(false);
      }, 200);
    }
  }

  return (
    <>
      {/* Loading overlay with smooth transitions */}
      {submitting && (
        <div className={`loading-overlay ${loaderVisible ? "opacity-100" : "opacity-0"}`}>
          <ShoppilotLoader size={120} duration={1800} label="Creating your account..." fullscreen />
        </div>
      )}

      <AuthLayout
        title="Create your shop account"
        subtitle="Start tracking sales in a few minutes"
        quote={{
          text: "Set up took ten minutes. By the afternoon we were already spotting our slow-moving stock.",
          author: "Golden Leaf Mart, new shop",
        }}
        footer={
          <>
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-olive-dark hover:text-olive">
              Log in
            </Link>
          </>
        }
      >
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          {error && (
            <div role="alert" className="rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
              {error}
            </div>
          )}

          <AuthField
            id="ownerName"
            label="Owner name"
            icon={User}
            type="text"
            autoComplete="name"
            required
            placeholder="John Doe"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
          />

          <AuthField
            id="shopName"
            label="Shop name"
            icon={Store}
            type="text"
            autoComplete="organization"
            required
            placeholder="Coffee Corner"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
          />

          <AuthField
            id="email"
            label="Email"
            icon={Mail}
            type="email"
            autoComplete="email"
            required
            placeholder="you@yourshop.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <div>
            <AuthField
              id="password"
              label="Password"
              icon={Lock}
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              trailing={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
            />

            {password && (
              <div className="mt-2.5 flex items-center gap-2.5" aria-live="polite">
                <div className="flex h-1.5 flex-1 gap-1">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`h-full flex-1 rounded-full transition-colors ${
                        strength.score >= step ? STRENGTH_COLOR[strength.score] : "bg-charcoal/10"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-semibold text-charcoal/60">{strength.label}</span>
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 pt-1">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 cursor-pointer accent-olive"
            />
            <span className="text-xs leading-relaxed text-charcoal/60">
              I agree to Solvera Retail's{" "}
              <a href="/terms" className="font-medium text-charcoal hover:text-olive">
                Terms
              </a>{" "}
              and{" "}
              <a href="/privacy" className="font-medium text-charcoal hover:text-olive">
                Privacy Policy
              </a>
              .
            </span>
          </label>

          <button type="submit" disabled={submitting} className="btn-primary h-11 w-full text-[15px]">
            {submitting ? "Creating account…" : "Create account"}
          </button>

          <div className="flex items-center gap-4 py-0.5">
            <span className="h-px flex-1 bg-charcoal/10" />
            <span className="text-xs font-medium text-charcoal/40">OR</span>
            <span className="h-px flex-1 bg-charcoal/10" />
          </div>

          <button type="button" className="btn-secondary h-11 w-full">
            <GoogleIcon />
            Continue with Google
          </button>
        </form>
      </AuthLayout>
    </>
  );
}