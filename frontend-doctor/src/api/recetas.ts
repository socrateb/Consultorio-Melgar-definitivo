import { apiFetch } from "./http";
import { enqueueSyncJob } from "../sync/outbox";

export type RecetaEstado = "activa" | "anulada" | "completada";

export type RecetaResumen = {
  id: number;
  consulta_id: number;
  paciente_id: number;
  doctor_id: number;
  emitida_en: string;
  estado: RecetaEstado | string;
  notas?: string | null;
};

export type RecetaReciente = RecetaResumen & {
  paciente_nombres?: string | null;
  paciente_apellidos?: string | null;
  paciente_tipo_documento?: string | null;
  paciente_numero_documento?: string | null;
};

export type RecetaItem = {
  id: number;
  receta_id: number;
  medicamento_id: number | null;
  medicamento_libre: string | null;
  medicamento_nombre?: string | null;
  dosis: string;
  via_administracion: string | null;
  frecuencia: string;
  horario: string | null;
  duracion_dias: number;
  fecha_inicio: string | null;
  instrucciones: string | null;
  cantidad: number | null;
  repeticiones: number | null;
};

export type Medicamento = {
  id: number;
  nombre: string;
};

export type RecetaDetalle = {
  receta: RecetaResumen & {
    notas: string | null;
  };
  items: RecetaItem[];
};

export type CrearRecetaItemInput = {
  medicamento_id?: number | null;
  medicamento_libre?: string | null;
  dosis: string;
  via_administracion?: string | null;
  frecuencia: string;
  horario?: string | null;
  duracion_dias: number;
  fecha_inicio?: string | null;
  instrucciones?: string | null;
  cantidad?: number | null;
  repeticiones?: number | null;
};

export type CrearRecetaInput = {
  consulta_id: number;
  paciente_id: number;
  notas?: string | null;
  items: CrearRecetaItemInput[];
};

type RecetasListResponse = {
  ok: boolean;
  data: RecetaResumen[];
};

type RecetasRecentResponse = {
  ok: boolean;
  data: RecetaReciente[];
};

type RecetaGetResponse = {
  ok: boolean;
  data: RecetaDetalle;
};

type CrearRecetaResponse = {
  ok: boolean;
  id: number;
};

type ApiOkResponse = {
  ok: boolean;
};

type MedicamentosListResponse = {
  ok: boolean;
  data: Medicamento[];
};

type RecetasStatsResponse = {
  ok: boolean;
  data: {
    total_hoy: number;
  };
};

function safeEnqueueSyncJob(input: { path: string; method: "POST" | "PUT"; body: unknown }): void {
  try {
    enqueueSyncJob(input);
  } catch {
    // El guardado principal ya fue exitoso; no bloquear por fallos de almacenamiento local de sync.
  }
}

export async function listarRecetasPorPaciente(pacienteId: number): Promise<RecetaResumen[]> {
  const resp = await apiFetch<RecetasListResponse>(`/recetas?paciente_id=${pacienteId}`);
  return resp?.data ?? [];
}

export async function listarRecetasRecientes(limit = 12): Promise<RecetaReciente[]> {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.floor(limit))) : 12;
  const resp = await apiFetch<RecetasRecentResponse>(`/recetas/recent?limit=${safeLimit}`);
  return resp?.data ?? [];
}

export async function obtenerReceta(id: number): Promise<RecetaDetalle> {
  const resp = await apiFetch<RecetaGetResponse>(`/recetas/${id}`);
  return resp.data;
}

export async function crearReceta(payload: CrearRecetaInput): Promise<number> {
  const resp = await apiFetch<CrearRecetaResponse>("/recetas", {
    method: "POST",
    body: payload,
  });
  safeEnqueueSyncJob({ path: "/recetas", method: "POST", body: payload });
  return resp.id;
}

export async function actualizarReceta(id: number, payload: CrearRecetaInput): Promise<void> {
  await apiFetch<ApiOkResponse>(`/recetas/${id}`, {
    method: "PUT",
    body: payload,
  });
  safeEnqueueSyncJob({ path: `/recetas/${id}`, method: "PUT", body: payload });
}

export async function anularReceta(id: number, motivo?: string): Promise<void> {
  const body = { motivo: motivo || null };
  await apiFetch<ApiOkResponse>(`/recetas/${id}/anular`, {
    method: "POST",
    body,
  });
  safeEnqueueSyncJob({ path: `/recetas/${id}/anular`, method: "POST", body });
}

export async function buscarMedicamentos(q: string): Promise<Medicamento[]> {
  const search = q.trim();
  const path = search
    ? `/recetas/medicamentos?q=${encodeURIComponent(search)}`
    : "/recetas/medicamentos";
  const resp = await apiFetch<MedicamentosListResponse>(path);
  return resp?.data ?? [];
}

export async function obtenerTotalRecetasHoy(): Promise<number> {
  const resp = await apiFetch<RecetasStatsResponse>("/recetas/stats");
  return Number(resp?.data?.total_hoy || 0);
}
