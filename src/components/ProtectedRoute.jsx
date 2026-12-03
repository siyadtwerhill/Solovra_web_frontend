import { Navigate, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

function hasValidBranchContext(user) {
  const branchId = Number(user?.branch?.id);
  return Number.isSafeInteger(branchId) && branchId > 0
    && typeof user.branch.name === "string" && user.branch.name.trim().length > 0;
}

// Shown briefly while AuthContext restores the session from localStorage
// on first load. Without this, routes can make a wrong redirect decision
// on the very first render, before `user`/`role` have been set.
function AuthLoading() {
  return (
    <div className="flex h-screen items-center justify-center bg-warmcream">
      <p className="text-sm text-charcoal/50">Loading…</p>
    </div>
  );
}

function AccountCodeUnavailable({ onLogout }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-warmcream p-6">
      <div role="alert" className="max-w-md rounded-card border border-charcoal/10 bg-ivory p-8 text-center">
        <h1 className="font-display text-xl font-semibold text-charcoal">Account link is not ready</h1>
        <p className="mt-2 text-sm text-charcoal/60">
          This account does not have an account code yet. Ask your administrator to run the account-code database migration, then sign in again.
        </p>
        <button type="button" onClick={onLogout} className="btn-secondary mt-5">Log out</button>
      </div>
    </div>
  );
}

function safeReturnTo(path) {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
    ? path
    : null;
}

/**
 * Wrap any route that requires a logged-in user.
 * Pass requiredRole to also restrict it to one specific role
 * (e.g. requiredRole="superadmin" for /admin routes).
 */
export default function ProtectedRoute({ children, requiredRole }) {
  const { user, role, loading, logout } = useAuth();
  const { accountCode } = useParams();
  const location = useLocation();

  // Wait for the session restore to finish before deciding anything —
  // this is the #1 cause of "login works but redirect doesn't stick."
  if (loading) return <AuthLoading />;

  if (!user) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ returnTo }} />;
  }

  if (accountCode !== undefined) {
    if (role === "superadmin") return <Navigate to="/admin" replace />;
    if (!user.account_code) return <AccountCodeUnavailable onLogout={logout} />;
    if (accountCode !== user.account_code) {
      return <Navigate to={`/${user.account_code}${location.pathname.slice(String(accountCode).length + 1)}${location.search}${location.hash}`} replace />;
    }
  }

  if (user.is_branch_head === true && !hasValidBranchContext(user)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warmcream p-6">
        <div role="alert" className="max-w-md rounded-card border border-charcoal/10 bg-ivory p-8 text-center">
          <h1 className="font-display text-xl font-semibold text-charcoal">Branch assignment unavailable</h1>
          <p className="mt-2 text-sm text-charcoal/60">
            ShopPilot could not verify your assigned branch. Contact your shop owner before continuing.
          </p>
          <button type="button" onClick={logout} className="btn-secondary mt-5">Log out</button>
        </div>
      </div>
    );
  }

  if (requiredRole && role !== requiredRole) {
    // Logged in, but wrong role for this route — send them somewhere
    // they're actually allowed, not back to /login (which would just
    // bounce them in a loop since they ARE authenticated).
    return <Navigate to={role === "superadmin" ? "/admin" : `/${user.account_code}/v1`} replace />;
  }

  return children;
}

/**
 * Wrap /login and /register — if someone's already authenticated,
 * send them straight to the dashboard that matches their role instead
 * of showing the login form again.
 */
export function PublicRoute({ children }) {
  const { user, role, loading, logout } = useAuth();
  const location = useLocation();

  if (loading) return <AuthLoading />;

  if (user) {
    if (role === "superadmin") return <Navigate to="/admin" replace />;
    if (!user.account_code) return <AccountCodeUnavailable onLogout={logout} />;
    return <Navigate to={safeReturnTo(location.state?.returnTo) || `/${user.account_code}/v1`} replace />;
  }

  return children;
}
