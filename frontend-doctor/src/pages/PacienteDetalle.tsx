import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { listarPacientesPorBusqueda, obtenerPaciente } from "../api/pacientes";
import type { Paciente } from "../api/pacientes";
import "../styles/paciente.css";

type Antecedente = Record<string, unknown> | null;

function formatFecha(fecha?: string | null): string {
  if (!fecha) return "-";
  const ymd = String(fecha).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const [y, m, d] = ymd.split("-");
    return `${d}-${m}-${y}`;
  }
  return String(fecha);
}

export default function PacienteDetalle() {
  const nav = useNavigate();
  const { id } = useParams();
  const routeValue = useMemo(() => String(id || "").trim(), [id]);

  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [antecedentes, setAntecedentes] = useState<Antecedente>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const parsedId = Number(routeValue);
      const hasNumericId = Number.isInteger(parsedId) && parsedId > 0;

      if (hasNumericId) {
        try {
          const data = await obtenerPaciente(parsedId);
          setPaciente(data.paciente);
          setAntecedentes(data.antecedentes);
          return;
        } catch {
          // fallback por numero_documento cuando la URL trae documento numerico
        }
      }

      if (!routeValue) {
        throw new Error("ID invalido");
      }

      const candidatos = await listarPacientesPorBusqueda(routeValue);
      const exacto =
        candidatos.find(
          (p) => String(p.numero_documento || "").trim().toLowerCase() === routeValue.toLowerCase()
        ) ?? (candidatos.length === 1 ? candidatos[0] : null);

      if (!exacto) {
        throw new Error("Paciente no existe");
      }

      const data = await obtenerPaciente(exacto.id);
      setPaciente(data.paciente);
      setAntecedentes(data.antecedentes);
    } catch (errorLoad: unknown) {
      setError(errorLoad instanceof Error ? errorLoad.message : "Error cargando paciente");
    } finally {
      setLoading(false);
    }
  }, [routeValue]);

  useEffect(() => {
    if (!routeValue) {
      setError("ID invalido");
      setLoading(false);
      return;
    }
    load();
  }, [load, routeValue]);

  if (loading) return <div className="muted">Cargando ficha...</div>;

  if (error) {
    return (
      <div className="card" style={{ padding: 16 }}>
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Error</div>
        <div className="muted">{error}</div>
        <div style={{ marginTop: 12 }}>
          <button className="btn btn-outline" onClick={() => nav("/pacientes")}>
            Volver
          </button>
        </div>
      </div>
    );
  }

  if (!paciente) return null;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">
            {paciente.nombres} {paciente.apellidos}
          </div>
          <div className="muted">
            {paciente.tipo_documento} {paciente.numero_documento} - ID {paciente.id}
          </div>
        </div>

        <div className="actions-row">
          <button className="btn btn-outline" onClick={() => nav("/pacientes")}>
            Volver
          </button>
          <Link className="btn btn-outline" to={`/consultas?paciente_id=${paciente.id}`}>
            Historial consultas
          </Link>
          <Link className="btn btn-outline" to={`/recetas?paciente_id=${paciente.id}`}>
            Historial recetas
          </Link>
          <Link className="btn" to={`/consultas/nueva?paciente_id=${paciente.id}`}>
            Nueva consulta
          </Link>
          <Link className="btn btn-outline" to={`/recetas/nueva?paciente_id=${paciente.id}`}>
            Nueva receta
          </Link>
        </div>
      </div>

      <div className="card" style={{ padding: 16, display: "grid", gap: 10 }}>
        <div className="patient-info">
          <Info label="Fecha nacimiento" value={formatFecha(paciente.fecha_nacimiento)} />
          <Info label="Sexo" value={paciente.sexo || "-"} />
          <Info label="Telefono" value={paciente.telefono || "-"} />
          <Info label="Email" value={paciente.email || "-"} />
          <Info label="Direccion" value={paciente.direccion || "-"} />
          <Info label="Seguro" value={paciente.seguro || "-"} />
        </div>

        <div className="divider" />

        <div className="patient-info">
          <Info label="Contacto emergencia" value={paciente.contacto_emergencia_nombre || "-"} />
          <Info label="Tel emergencia" value={paciente.contacto_emergencia_tel || "-"} />
        </div>

        <div className="divider" />
        <Info label="Notas" value={paciente.notas || "-"} multiline />
      </div>

      <div className="card" style={{ padding: 16 }}>
        <div className="h2">Antecedentes medicos</div>
        <div className="page-note" style={{ marginTop: 8 }}>
          {antecedentes ? JSON.stringify(antecedentes) : "Sin antecedentes registrados."}
        </div>
      </div>
    </div>
  );
}

function Info({
  label,
  value,
  multiline,
}: {
  label: string;
  value: string;
  multiline?: boolean;
}) {
  return (
    <div className="patient-info-item">
      <div className="muted">{label}</div>
      <strong style={{ whiteSpace: multiline ? "pre-wrap" : "nowrap" }}>{value}</strong>
    </div>
  );
}
