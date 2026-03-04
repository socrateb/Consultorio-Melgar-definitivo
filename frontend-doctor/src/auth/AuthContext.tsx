import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch, clearToken, getToken, setToken } from "../api/http";
import { AuthContext } from "./context";
import type { AuthContextType, UsuarioAuth } from "./context";

type LoginResponse = {
  ok: boolean;
  token: string;
  user: UsuarioAuth;
};

type MeResponse = {
  ok: boolean;
  user: UsuarioAuth;
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UsuarioAuth | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const reloadMe = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const me = await apiFetch<MeResponse>("/auth/me");
      setUser(me.user);
    } catch {
      clearToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadMe();
  }, [reloadMe]);

  async function login(usuario: string, password: string) {
    const resp = await apiFetch<LoginResponse>("/auth/login", {
      method: "POST",
      body: { usuario, password },
    });

    setToken(resp.token);
    setUser(resp.user);
  }

  function logout() {
    clearToken();
    setUser(null);
  }

  const value = useMemo<AuthContextType>(
    () => ({ user, loading, login, logout, reloadMe }),
    [user, loading, reloadMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
