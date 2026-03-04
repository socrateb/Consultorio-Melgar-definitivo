import { useContext } from "react";
import { AuthContext } from "./context";
import type { AuthContextType } from "./context";

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de <AuthProvider />");
  }
  return ctx;
}
