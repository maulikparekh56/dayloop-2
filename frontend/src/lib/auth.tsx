import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, apiGet, apiPatch, apiPost } from "@/lib/api";
import { currentDbName, deleteLocalDatabase, setDbOwner } from "@/lib/db";
import { queryClient } from "@/lib/queryClient";
import { syncNow, pendingChanges } from "@/lib/sync";

export interface AuthUser { id: string; email: string; name: string }
export type AuthMode = "signup" | "login";
interface AuthValue {
  user: AuthUser | null;
  sessionExpired: boolean;
  justSignedIn: AuthMode | null;
  clearJustSignedIn: () => void;
  signup: (email: string, password: string, name: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<boolean>;
  updateName: (name: string) => Promise<void>;
  changePassword: (current: string, next: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  markExpired: () => void;
}

const CACHE_KEY = "planner-auth-user";
const AuthContext = createContext<AuthValue | null>(null);

const readCached = (): AuthUser | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as AuthUser) : null;
    return parsed?.id ? parsed : null;
  } catch { return null; }
};
const writeCached = (user: AuthUser | null) => {
  try { if (user) localStorage.setItem(CACHE_KEY, JSON.stringify(user)); else localStorage.removeItem(CACHE_KEY); } catch { /* storage unavailable */ }
};

// Decide which local database to open BEFORE the planner mounts, so a signed-in person never briefly sees the guest planner.
const initialUser = readCached();
setDbOwner(initialUser?.id ?? null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [justSignedIn, setJustSignedIn] = useState<AuthMode | null>(null);

  const adopt = useCallback((next: AuthUser | null) => {
    setDbOwner(next?.id ?? null);
    writeCached(next);
    queryClient.clear();
    setUser(next);
  }, []);

  // Confirm the saved session in the background. Offline? Keep going with the cached account.
  useEffect(() => {
    apiGet<AuthUser>("/auth/me")
      .then((fresh) => { if (initialUser) { writeCached(fresh); setUser(fresh); } else adopt(fresh); })
      .catch((error) => { if (error instanceof ApiError && error.status === 401 && initialUser) { adopt(null); setSessionExpired(true); } });
  }, [adopt]);

  const signup = useCallback(async (email: string, password: string, name: string) => {
    const created = await apiPost<AuthUser>("/auth/signup", { email, password, name });
    setSessionExpired(false);
    setJustSignedIn("signup");
    adopt(created);
  }, [adopt]);

  const login = useCallback(async (email: string, password: string) => {
    const found = await apiPost<AuthUser>("/auth/login", { email, password });
    setSessionExpired(false);
    setJustSignedIn("login");
    adopt(found);
  }, [adopt]);

  const logout = useCallback(async () => {
    await syncNow();
    if ((await pendingChanges()) > 0 && !window.confirm("Some changes have not synced yet. If you sign out now they will be lost. Sign out anyway?")) return false;
    try { await apiPost("/auth/logout"); } catch { /* the cookie also expires on its own */ }
    const database = currentDbName();
    adopt(null); // switches to the guest planner; the signed-in copy is removed below so the next person on this device never sees it
    await deleteLocalDatabase(database);
    return true;
  }, [adopt]);

  const updateName = useCallback(async (name: string) => {
    const updated = await apiPatch<AuthUser>("/auth/me", { name });
    writeCached(updated);
    setUser(updated);
  }, []);

  const changePassword = useCallback(async (current: string, next: string) => {
    await apiPost("/auth/password", { current_password: current, new_password: next });
  }, []);

  const deleteAccount = useCallback(async (password: string) => {
    await apiPost("/auth/delete", { password });
    const database = currentDbName();
    adopt(null);
    await deleteLocalDatabase(database);
  }, [adopt]);

  const value = useMemo<AuthValue>(() => ({
    user, sessionExpired, justSignedIn,
    clearJustSignedIn: () => setJustSignedIn(null),
    signup, login, logout, updateName, changePassword, deleteAccount,
    markExpired: () => { if (user) { adopt(null); setSessionExpired(true); } },
  }), [user, sessionExpired, justSignedIn, signup, login, logout, updateName, changePassword, deleteAccount, adopt]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
