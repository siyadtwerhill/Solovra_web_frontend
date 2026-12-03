import { createContext, useCallback, useContext, useState, useEffect } from "react";
import apiService from "../services/api"; // adjust path if yours differs

const AuthContext = createContext(null);

function normalizeUser(user, profile = {}) {
  if (!user || typeof user !== "object") return null;

  return {
    ...user,
    role: user.role || profile.role || null,
    shop_owner: user.shop_owner ?? profile.shop_owner,
    staff: user.staff ?? profile.staff,
    permissions: Array.isArray(user.permissions) ? user.permissions : [],
    is_branch_head: user.is_branch_head === true,
    branch: user.branch ?? null,
    inventory_logistics_enabled: user.inventory_logistics_enabled === true,
  };
}

function readStoredUser() {
  try {
    return normalizeUser(JSON.parse(localStorage.getItem("auth_user") || "null"));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("auth_token"));
  const [user, setUser] = useState(() => localStorage.getItem("auth_token") ? readStoredUser() : null);
  const [role, setRole] = useState(() => localStorage.getItem("auth_token") ? localStorage.getItem("auth_role") : null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("auth_token")));

  const clearSession = useCallback(() => {
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_user");
    localStorage.removeItem("auth_role");
    setToken(null);
    setUser(null);
    setRole(null);
  }, []);

  const refreshUser = useCallback(async (authToken) => {
    if (!authToken) return null;

    try {
      const userData = normalizeUser(await apiService.getUser(authToken));
      if (!userData?.role) {
        clearSession();
        return null;
      }

      setUser(userData);
      setRole(userData.role);
      localStorage.setItem("auth_user", JSON.stringify(userData));
      localStorage.setItem("auth_role", userData.role);

      return userData;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        clearSession();
      }
      return null;
    }
  }, [clearSession]);

  useEffect(() => {
    if (!token) {
      localStorage.removeItem("auth_user");
      localStorage.removeItem("auth_role");
      return;
    }

    let active = true;
    // Restoring the server session intentionally updates auth state after this request.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshUser(token).finally(() => {
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, [token, refreshUser]);

  useEffect(() => {
    if (!token) return undefined;

    function handleFocusRefresh() {
      if (document.visibilityState === "visible") {
        refreshUser(token);
      }
    }

    window.addEventListener("focus", handleFocusRefresh);
    document.addEventListener("visibilitychange", handleFocusRefresh);

    return () => {
      window.removeEventListener("focus", handleFocusRefresh);
      document.removeEventListener("visibilitychange", handleFocusRefresh);
    };
  }, [token, refreshUser]);

  function persistSession(data) {
    const userData = normalizeUser(data.user, data);
    const nextRole = userData?.role || data.role;
    if (!data.token || !userData || !userData.account_code || !nextRole) {
      throw new Error("This account link is not ready. Ask your administrator to run the account-code database migration.");
    }
    userData.role = nextRole;

    localStorage.setItem("auth_token", data.token);
    localStorage.setItem("auth_user", JSON.stringify(userData));
    localStorage.setItem("auth_role", nextRole);
    setToken(data.token);
    setUser(userData);
    setRole(nextRole);
    return userData;
  }

  // Single call for every role — the backend reads role off the user
  // row itself and returns it in the response.
  async function login(email, password) {
    try {
      const data = await apiService.login(email, password);
      const sessionUser = persistSession(data);
      return { success: true, role: sessionUser.role, accountCode: sessionUser.account_code };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // Only shop owner registration is public - staff are created by shop owners
  async function register({ owner_name, shop_name, email, password }) {
    try {
      const data = await apiService.shopOwnerRegister(owner_name, shop_name, email, password);
      const sessionUser = persistSession(data);
      return { success: true, role: sessionUser.role, accountCode: sessionUser.account_code };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  const logout = useCallback(async () => {
    try {
      if (token) await apiService.logout(token);
    } catch {
      // ignore — clear local session regardless of API result
    } finally {
      clearSession();
    }
  }, [token, clearSession]);

  return (
    <AuthContext.Provider
      value={{ user, role, token, loading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// The context hook is intentionally colocated with its provider.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
