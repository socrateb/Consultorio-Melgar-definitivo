import { apiFetch } from "./http";
import { enqueueSyncJob } from "../sync/outbox";

export type CrearInformeInput = {
  paciente_id: number;
  contenido: string;
};

export type Informe = {
  id: number;
  paciente_id: number;
  doctor_id: number;
  contenido: string;
  emitido_en: string;
  creado_en?: string;
  actualizado_en?: string;
  paciente_nombres?: string | null;
  paciente_apellidos?: string | null;
};

type CrearInformeResponse = {
  ok: boolean;
  id: number;
  data?: {
    id: number;
    paciente_id: number;
    doctor_id: number;
    contenido: string;
    emitido_en: string;
  };
};

type InformesListResponse = {
  ok: boolean;
  data: Informe[];
};

export async function crearInforme(payload: CrearInformeInput): Promise<{
  id: number;
  emitido_en: string | null;
}> {
  const resp = await apiFetch<CrearInformeResponse>("/informes", {
    method: "POST",
    body: payload,
  });

  enqueueSyncJob({ path: "/informes", method: "POST", body: payload });

  return {
    id: Number(resp?.id || 0),
    emitido_en: typeof resp?.data?.emitido_en === "string" ? resp.data.emitido_en : null,
  };
}

export async function listarInformes(params: {
  paciente_id?: number;
  limit?: number;
  q?: string;
} = {}): Promise<Informe[]> {
  const search = new URLSearchParams();

  if (typeof params.paciente_id === "number" && params.paciente_id > 0) {
    search.set("paciente_id", String(params.paciente_id));
  }

  if (typeof params.limit === "number" && Number.isFinite(params.limit)) {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(params.limit)));
    search.set("limit", String(safeLimit));
  }

  const q = (params.q || "").trim();
  if (q) {
    search.set("q", q);
  }

  const query = search.toString();
  const path = query ? `/informes?${query}` : "/informes";
  const resp = await apiFetch<InformesListResponse>(path);
  return resp?.data ?? [];
}
