import { apiFetch } from "./http";
import { enqueueSyncJob } from "../sync/outbox";

export type Paciente = {
  id: number;
  tipo_documento: string;
  numero_documento: string;
  nombres: string;
  apellidos: string;
  fecha_nacimiento?: string | null;
  sexo?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  contacto_emergencia_nombre?: string | null;
  contacto_emergencia_tel?: string | null;
  seguro?: string | null;
  notas?: string | null;
  creado_en?: string;
};

type PacientesListResponse = {
  ok: boolean;
  data: Paciente[];
};

type ListarPacientesOptions = {
  conConsultas?: boolean;
};

export async function listarPacientes(): Promise<Paciente[]> {
  const resp = await apiFetch<PacientesListResponse>("/pacientes");
  return resp?.data ?? [];
}

export type CrearPacienteInput = {
  tipo_documento: string;
  numero_documento: string;
  nombres: string;
  apellidos: string;
  fecha_nacimiento?: string | null;
  sexo?: string | null;
  telefono?: string | null;
  email?: string | null;
  direccion?: string | null;
  contacto_emergencia_nombre?: string | null;
  contacto_emergencia_tel?: string | null;
  seguro?: string | null;
  notas?: string | null;
};

type CrearPacienteResponse = {
  ok: boolean;
  id: number;
};

export async function crearPaciente(payload: CrearPacienteInput): Promise<number> {
  const resp = await apiFetch<CrearPacienteResponse>("/pacientes", {
    method: "POST",
    body: payload,
  });
  enqueueSyncJob({ path: "/pacientes", method: "POST", body: payload });
  return resp.id;
}

type PacienteGetResponse = {
  ok: boolean;
  data: {
    paciente: Paciente;
    antecedentes: Record<string, unknown> | null;
  };
};

export async function obtenerPaciente(id: number): Promise<PacienteGetResponse["data"]> {
  const resp = await apiFetch<PacienteGetResponse>(`/pacientes/${id}`);
  return resp.data;
}

export async function listarPacientesPorBusqueda(
  q: string,
  options: ListarPacientesOptions = {}
): Promise<Paciente[]> {
  const query = q.trim();
  const qs: string[] = [];
  if (query) {
    qs.push(`q=${encodeURIComponent(query)}`);
  }
  if (options.conConsultas) {
    qs.push("con_consultas=1");
  }
  const path = qs.length > 0 ? `/pacientes?${qs.join("&")}` : "/pacientes";
  const resp = await apiFetch<PacientesListResponse>(path);
  return resp?.data ?? [];
}

export async function obtenerUltimoPaciente(): Promise<Paciente | null> {
  const resp = await apiFetch<PacientesListResponse>("/pacientes?latest=1&limit=1");
  const first = resp?.data?.[0];
  return first ?? null;
}

type PacientesStatsResponse = {
  ok: boolean;
  data: {
    total: number;
  };
};

export async function obtenerTotalPacientes(): Promise<number> {
  const resp = await apiFetch<PacientesStatsResponse>("/pacientes/stats");
  return Number(resp?.data?.total || 0);
}
