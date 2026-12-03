import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock, Mail } from "lucide-react";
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

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [loaderVisible, setLoaderVisible] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    setLoaderVisible(true);

    try {
      // One call. The backend reads role off the user row itself —
      // no more guessing which endpoint to try first.
      const result = await login(email, password);

      if (result.success) {
        // Fade out loader before navigation
        setLoaderVisible(false);
        setTimeout(() => {
          const returnTo = location.state?.returnTo;
          const safeReturnTo = typeof returnTo === "string" && returnTo.startsWith("/") && !returnTo.startsWith("//")
            ? returnTo
            : null;
          navigate(result.role === "superadmin" ? "/admin" : safeReturnTo || `/${result.accountCode}/v1`);
        }, 200);
      } else {
        setLoaderVisible(false);
        setError(result.error || "Couldn't log you in. Check your email and password and try again.");
      }
    } catch {
      setLoaderVisible(false);
      setError("Couldn't log you in. Check your email and password and try again.");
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
          <ShoppilotLoader size={120} duration={1800} label="Authenticating..." fullscreen />
        </div>
      )}

      <AuthLayout
        title="Welcome back"
        subtitle="Log in to your shop dashboard"
        quote={{
          text: "Our beverage sales were up 31% this week — I never would have caught that myself.",
          author: "Coffee Corner, main shop",
        }}
        footer={
          <>
            New to Solvera Retail?{" "}
            <Link to="/register" className="font-semibold text-olive-dark hover:text-olive">
              Create your shop account
            </Link>
          </>
        }
      >
        <form className="space-y-5" onSubmit={handleSubmit} noValidate>
          {error && (
            <div role="alert" className="rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
              {error}
            </div>
          )}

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
              autoComplete="current-password"
              required
              placeholder="••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              trailing={<PasswordToggle shown={showPassword} onToggle={() => setShowPassword((v) => !v)} />}
            />
            <div className="mt-2 text-right">
              <a href="/forgot-password" className="text-xs font-medium text-charcoal/50 hover:text-olive">
                Forgot password?
              </a>
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary h-11 w-full text-[15px]">
            {submitting ? "Logging in…" : "Log in"}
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
