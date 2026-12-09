"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as api from "@/lib/api";
import type { AdminTier, Me } from "@/lib/api";

type Status = "loading" | "anonymous" | "authenticated";

interface AuthState {
  status: Status;
  me: Me | null;
  tier: AdminTier | null;
  signIn: (email: string, password: string, code?: string) => Promise<void>;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
  /** Whether the current tier may use an action. super_admin may do everything. */
  can: (...tiers: AdminTier[]) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<Me | null>(null);

  const load = useCallback(async () => {
    if (!api.hasSession()) {
      setStatus("anonymous");
      return;
    }
    try {
      const profile = await api.getMe();
      if (profile.role !== "admin") throw new Error("not an admin");
      setMe(profile);
      setStatus("authenticated");
    } catch {
      api.clearTokens();
      setMe(null);
      setStatus("anonymous");
    }
  }, []);

  useEffect(() => {
    // The session lives in localStorage, which only exists in the browser, so it is restored after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const onLogout = () => { setMe(null); setStatus("anonymous"); };
    window.addEventListener(api.LOGOUT_EVENT, onLogout);
    return () => window.removeEventListener(api.LOGOUT_EVENT, onLogout);
  }, [load]);

  const value = useMemo<AuthState>(() => {
    const tier = me?.adminProfile?.permissionTier ?? null;
    return {
      status,
      me,
      tier,
      signIn: async (email, password, code) => {
        await api.login(email, password, code);
        await load();
      },
      signOut: async () => {
        await api.logout();
        setMe(null);
        setStatus("anonymous");
      },
      reload: load,
      can: (...tiers) => tier === "super_admin" || (!!tier && tiers.includes(tier)),
    };
  }, [status, me, load]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export const TIER_LABEL: Record<AdminTier, string> = {
  super_admin: "Super Admin",
  finance: "Finance",
  moderator: "Moderator",
  support_agent: "Support Agent",
};
