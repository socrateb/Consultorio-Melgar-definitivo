import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "./useAuth";
import type { RolUsuario } from "./context";

type Props = {
  children: React.ReactNode;
  allowRoles?: RolUsuario[];
};

export default function ProtectedRoute({ children, allowRoles }: Props) {
  const { user, loading } = useAuth();

  if (loading) return <div style={{ padding: 20 }}>Cargando...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (allowRoles && !allowRoles.includes(user.rol)) return <Navigate to="/" replace />;

  return <>{children}</>;
}
