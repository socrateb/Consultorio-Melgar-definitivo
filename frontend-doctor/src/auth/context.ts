import { createContext } from "react";

export type RolUsuario = "admin" | "doctor" | "asistente" | "solo_lectura";

export type UsuarioAuth = {
  id: number;
  usuario: string;
  rol: RolUsuario;
  nombre_completo: string;
};

export type AuthContextType = {
  user: UsuarioAuth | null;
  loading: boolean;
  login: (usuario: string, password: string) => Promise<void>;
  logout: () => void;
  reloadMe: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextType | null>(null);
