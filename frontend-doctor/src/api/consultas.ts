import { apiFetch } from "./http";
import { enqueueSyncJob } from "../sync/outbox";

export type EstadoConsulta = "abierta" | "cerrada";

export type ConsultaResumen = {
  id: number;
  paciente_id: number;
  doctor_id: number;
  fecha_consulta: string;
  motivo: string | null;
  estado: EstadoConsulta;
};

export type ConsultaReciente = ConsultaResumen & {
  paciente_nombres?: string | null;
  paciente_apellidos?: string | null;
  paciente_tipo_documento?: string | null;
  paciente_numero_documento?: string | null;
};

export type ConsultaDetalle = ConsultaResumen & {
  anamnesis: string | null;
  examen_fisico: string | null;
  evaluacion: string | null;
  plan: string | null;
  presion_arterial: string | null;
  frecuencia_cardiaca: number | null;
  peso_kg: number | null;
  estatura_m: number | null;
};

export type ConsultaSemanaPunto = {
  fecha: string;
  pacientes_vistos: number;
  pacientes_operacion: number;
};

export type ConsultaMesPunto = {
  fecha: string;
  pacientes_vistos: number;
};

export type CrearConsultaInput = {
  paciente_id: number;
  fecha_consulta?: string | null;
  motivo?: string | null;
  anamnesis?: string | null;
  examen_fisico?: string | null;
  evaluacion?: string | null;
  plan?: string | null;
  presion_arterial?: string | null;
  frecuencia_cardiaca?: number | null;
  peso_kg?: number | null;
  estatura_m?: number | null;
};

type ConsultasListResponse = {
  ok: boolean;
  data: ConsultaResumen[];
};

type ConsultasRecentResponse = {
  ok: boolean;
  data: ConsultaReciente[];
};

type ConsultaGetResponse = {
  ok: boolean;
  data: ConsultaDetalle;
};

type CrearConsultaResponse = {
  ok: boolean;
  id: number;
};

type ApiOkResponse = {
  ok: boolean;
};

type ConsultasStatsResponse = {
  ok: boolean;
  data: {
    total_hoy: number;
    pacientes_atendidos_hoy?: number;
  };
};

type ConsultasSemanaStatsResponse = {
  ok: boolean;
  data: {
    days: ConsultaSemanaPunto[];
  };
};

type ConsultasMesStatsResponse = {
  ok: boolean;
  data: {
    days: ConsultaMesPunto[];
  };
};

export async function listarConsultasPorPaciente(pacienteId: number): Promise<ConsultaResumen[]> {
  const resp = await apiFetch<ConsultasListResponse>(`/consultas?paciente_id=${pacienteId}`);
  return resp?.data ?? [];
}

export async function listarConsultasRecientes(limit = 12): Promise<ConsultaReciente[]> {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.floor(limit))) : 12;
  const resp = await apiFetch<ConsultasRecentResponse>(`/consultas/recent?limit=${safeLimit}`);
  return resp?.data ?? [];
}

export async function obtenerConsulta(id: number): Promise<ConsultaDetalle> {
  const resp = await apiFetch<ConsultaGetResponse>(`/consultas/${id}`);
  return resp.data;
}

export async function crearConsulta(payload: CrearConsultaInput): Promise<number> {
  const resp = await apiFetch<CrearConsultaResponse>("/consultas", {
    method: "POST",
    body: payload,
  });
  enqueueSyncJob({ path: "/consultas", method: "POST", body: payload });
  return resp.id;
}

export async function cerrarConsulta(id: number): Promise<void> {
  await apiFetch<ApiOkResponse>(`/consultas/${id}/cerrar`, {
    method: "POST",
  });
  enqueueSyncJob({ path: `/consultas/${id}/cerrar`, method: "POST" });
}

export async function obtenerTotalConsultasHoy(): Promise<number> {
  const stats = await obtenerConsultasHoyStats();
  return stats.total_hoy;
}

export async function obtenerConsultasHoyStats(): Promise<{
  total_hoy: number;
  pacientes_atendidos_hoy: number;
}> {
  const resp = await apiFetch<ConsultasStatsResponse>("/consultas/stats");
  return {
    total_hoy: Number(resp?.data?.total_hoy || 0),
    pacientes_atendidos_hoy: Number(resp?.data?.pacientes_atendidos_hoy || 0),
  };
}

export async function obtenerConsultasSemanaStats(): Promise<ConsultaSemanaPunto[]> {
  const resp = await apiFetch<ConsultasSemanaStatsResponse>("/consultas/stats/weekly");
  return resp?.data?.days ?? [];
}

export async function obtenerConsultasMesStats(): Promise<ConsultaMesPunto[]> {
  const resp = await apiFetch<ConsultasMesStatsResponse>("/consultas/stats/monthly");
  return resp?.data?.days ?? [];
}
