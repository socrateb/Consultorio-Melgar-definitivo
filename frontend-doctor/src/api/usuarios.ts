import { apiFetch } from "./http";
import { enqueueSyncJob } from "../sync/outbox";

export type Usuario = {
  id: number;
  usuario: string;
  nombre_completo: string;
  rol: "admin" | "doctor" | "asistente" | "solo_lectura";
  activo: number | boolean;
  ultimo_login?: string | null;
  creado_en?: string;
};

export type CrearUsuarioInput = {
  usuario: string;
  password: string;
  nombre_completo: string;
  rol: "admin" | "doctor" | "asistente" | "solo_lectura";
  activo?: boolean;
};

export type ActualizarUsuarioInput = {
  usuario: string;
  nombre_completo: string;
  rol: "admin" | "doctor" | "asistente" | "solo_lectura";
  activo?: boolean;
  password?: string;
};

type UsuariosListResponse = {
  ok: boolean;
  data: Usuario[];
};

type CrearUsuarioResponse = {
  ok: boolean;
  id: number;
};

type ActualizarUsuarioResponse = {
  ok: boolean;
};

type EliminarUsuarioResponse = {
  ok: boolean;
};

export async function listarUsuarios(): Promise<Usuario[]> {
  const resp = await apiFetch<UsuariosListResponse>("/usuarios");
  return resp?.data ?? [];
}

export async function crearUsuario(payload: CrearUsuarioInput): Promise<number> {
  const resp = await apiFetch<CrearUsuarioResponse>("/usuarios", {
    method: "POST",
    body: payload,
  });

  enqueueSyncJob({
    path: "/usuarios",
    method: "POST",
    body: payload,
  });

  return resp.id;
}

export async function actualizarUsuario(id: number, payload: ActualizarUsuarioInput): Promise<void> {
  await apiFetch<ActualizarUsuarioResponse>(`/usuarios/${id}`, {
    method: "PUT",
    body: payload,
  });

  enqueueSyncJob({
    path: `/usuarios/${id}`,
    method: "PUT",
    body: payload,
  });
}

export async function eliminarUsuario(id: number): Promise<void> {
  await apiFetch<EliminarUsuarioResponse>(`/usuarios/${id}`, {
    method: "DELETE",
  });

  enqueueSyncJob({
    path: `/usuarios/${id}`,
    method: "DELETE",
  });
}
