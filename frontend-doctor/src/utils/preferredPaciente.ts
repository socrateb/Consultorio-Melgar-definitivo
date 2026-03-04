export type PreferredPaciente = {
  id: number;
  nombres?: string;
  apellidos?: string;
  tipo_documento?: string;
  numero_documento?: string;
};

const KEY = "consulta_preferred_paciente_v1";

function toPositiveInt(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function getPreferredPaciente(): PreferredPaciente | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as PreferredPaciente;
    const id = toPositiveInt(data?.id);
    if (!id) return null;
    return {
      id,
      nombres: typeof data.nombres === "string" ? data.nombres : undefined,
      apellidos: typeof data.apellidos === "string" ? data.apellidos : undefined,
      tipo_documento: typeof data.tipo_documento === "string" ? data.tipo_documento : undefined,
      numero_documento: typeof data.numero_documento === "string" ? data.numero_documento : undefined,
    };
  } catch {
    return null;
  }
}

export function getPreferredPacienteId(): number | null {
  return getPreferredPaciente()?.id ?? null;
}

export function setPreferredPaciente(paciente: PreferredPaciente): void {
  const id = toPositiveInt(paciente?.id);
  if (!id) return;
  const safe: PreferredPaciente = {
    id,
    nombres: typeof paciente.nombres === "string" ? paciente.nombres : undefined,
    apellidos: typeof paciente.apellidos === "string" ? paciente.apellidos : undefined,
    tipo_documento: typeof paciente.tipo_documento === "string" ? paciente.tipo_documento : undefined,
    numero_documento: typeof paciente.numero_documento === "string" ? paciente.numero_documento : undefined,
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(safe));
  } catch {
    // Ignore quota/storage errors to avoid blocking user flow.
  }
}

