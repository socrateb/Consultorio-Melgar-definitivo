import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  cerrarConsulta,
  listarConsultasRecientes,
  listarConsultasPorPaciente,
  obtenerConsulta,
} from "../api/consultas";
import type { ConsultaDetalle, ConsultaReciente, ConsultaResumen } from "../api/consultas";
import { listarPacientesPorBusqueda, obtenerPaciente } from "../api/pacientes";
import type { Paciente } from "../api/pacientes";
import { subscribeRealtime } from "../realtime/ws";
import { setPreferredPaciente } from "../utils/preferredPaciente";

function formatDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

function toInt(value: string | null): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function payloadId(payload?: Record<string, unknown>): number | null {
  const raw = Number(payload?.id);
  return Number.isInteger(raw) && raw > 0 ? raw : null;
}

function payloadPacienteId(payload?: Record<string, unknown>): number | null {
  const raw = Number(payload?.paciente_id);
  return Number.isInteger(raw) && raw > 0 ? raw : null;
}

export default function ConsultasList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const pacienteInicial = useMemo(() => toInt(searchParams.get("paciente_id")), [searchParams]);

  const [q, setQ] = useState("");
  const [pid, setPid] = useState<number | null>(pacienteInicial);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState<Paciente | null>(null);
  const [loadingPacientes, setLoadingPacientes] = useState(false);
  const [items, setItems] = useState<ConsultaResumen[]>([]);
  const [selected, setSelected] = useState<ConsultaDetalle | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingDetalleId, setLoadingDetalleId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [ultimasConsultas, setUltimasConsultas] = useState<ConsultaReciente[]>([]);
  const [loadingUltimasConsultas, setLoadingUltimasConsultas] = useState(false);
  const [errorUltimasConsultas, setErrorUltimasConsultas] = useState("");

  const load = useCallback(
    async (id: number) => {
      setLoading(true);
      setError("");
      setSelected(null);
      try {
        const data = await listarConsultasPorPaciente(id);
        setItems(data);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "No se pudo cargar consultas");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const loadRecent = useCallback(async () => {
    setLoadingUltimasConsultas(true);
    setErrorUltimasConsultas("");
    try {
      const data = await listarConsultasRecientes(12);
      setUltimasConsultas(data);
    } catch (err: unknown) {
      setUltimasConsultas([]);
      setErrorUltimasConsultas(
        err instanceof Error ? err.message : "No se pudieron cargar las ultimas consultas"
      );
    } finally {
      setLoadingUltimasConsultas(false);
    }
  }, []);

  useEffect(() => {
    const pacienteId = pid;
    if (!pacienteId) {
      setItems([]);
      setSelected(null);
      setPacienteSeleccionado(null);
      return;
    }
    void load(pacienteId);
  }, [pid, load]);

  useEffect(() => {
    const pacienteId = pid;
    if (!pacienteId) return;
    if (pacienteSeleccionado?.id === pacienteId) return;
    let cancelled = false;

    async function loadPaciente() {
      try {
        const data = await obtenerPaciente(pacienteId!);
        if (cancelled) return;
        setPacienteSeleccionado(data.paciente);
        setPreferredPaciente(data.paciente);
      } catch {
        if (cancelled) return;
        setPacienteSeleccionado(null);
      }
    }

    void loadPaciente();
    return () => {
      cancelled = true;
    };
  }, [pid, pacienteSeleccionado?.id]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  useEffect(() => {
    return subscribeRealtime((event) => {
      if (!event.type.startsWith("consulta.")) return;
      void loadRecent();
      if (!pid) return;
      const changedPacienteId = payloadPacienteId(event.payload);
      if (changedPacienteId && changedPacienteId !== pid) return;

      void load(pid);
      const changedId = payloadId(event.payload);
      if (selected?.id && changedId === selected.id) {
        void obtenerConsulta(selected.id)
          .then(setSelected)
          .catch(() => {});
      }
    });
  }, [load, loadRecent, pid, selected?.id]);

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) {
      setError("Ingresa nombre, apellido o documento para buscar");
      setPacientes([]);
      setPid(null);
      setItems([]);
      setSelected(null);
      return;
    }
    setLoadingPacientes(true);
    setError("");
    try {
      const data = await listarPacientesPorBusqueda(query);
      setPacientes(data);
      if (data.length === 1) {
        const only = data[0];
        setPid(only.id);
        setPacienteSeleccionado(only);
        setPreferredPaciente(only);
        setQ(`${only.nombres} ${only.apellidos} - ${only.tipo_documento} ${only.numero_documento}`);
        setSearchParams({ paciente_id: String(only.id) });
      } else {
        setPid(null);
        setPacienteSeleccionado(null);
        setItems([]);
        setSelected(null);
        setSearchParams({});
      }
      if (!data.length) {
        setError("No se encontraron pacientes con esa busqueda");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo buscar pacientes");
    } finally {
      setLoadingPacientes(false);
    }
  }

  function seleccionarPaciente(p: Paciente) {
    setPid(p.id);
    setPacienteSeleccionado(p);
    setPreferredPaciente(p);
    setQ(`${p.nombres} ${p.apellidos} - ${p.tipo_documento} ${p.numero_documento}`);
    setError("");
    setSearchParams({ paciente_id: String(p.id) });
  }

  function usarPacienteDeReciente(c: ConsultaReciente) {
    const paciente: Paciente = {
      id: c.paciente_id,
      nombres: String(c.paciente_nombres || "").trim() || "Paciente",
      apellidos: String(c.paciente_apellidos || "").trim(),
      tipo_documento: String(c.paciente_tipo_documento || "-"),
      numero_documento: String(c.paciente_numero_documento || "-"),
    };
    seleccionarPaciente(paciente);
  }

  async function verDetalle(consultaId: number) {
    setLoadingDetalleId(consultaId);
    setError("");
    try {
      const data = await obtenerConsulta(consultaId);
      setSelected(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar detalle");
    } finally {
      setLoadingDetalleId(null);
    }
  }

  async function onCerrar(consultaId: number) {
    if (!window.confirm("Deseas cerrar esta consulta?")) return;
    try {
      await cerrarConsulta(consultaId);
      if (pid) await load(pid);
      await loadRecent();
      if (selected?.id === consultaId) {
        const detalle = await obtenerConsulta(consultaId);
        setSelected(detalle);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cerrar la consulta");
    }
  }

  const pacienteTitulo = pacienteSeleccionado
    ? `${pacienteSeleccionado.nombres} ${pacienteSeleccionado.apellidos}`.trim()
    : pid
      ? `Paciente #${pid}`
      : "-";

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Consultas</div>
          <div className="muted">Historial clinico por paciente.</div>
        </div>
        <div className="actions-row">
          <Link className="btn btn-outline" to={`/recetas/nueva${pid ? `?paciente_id=${pid}` : ""}`}>
            Nueva receta
          </Link>
          <Link className="btn" to={`/consultas/nueva${pid ? `?paciente_id=${pid}` : ""}`}>
            Nueva consulta
          </Link>
        </div>
      </div>

      <form className="card" style={{ padding: 14 }} onSubmit={onSearch}>
        <div className="actions-row">
          <input
            placeholder="Buscar por nombre o documento..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ maxWidth: 360 }}
          />
          <button className="btn" type="submit" disabled={loadingPacientes}>
            {loadingPacientes ? "Buscando..." : "Buscar"}
          </button>
          {pid ? (
            <Link className="btn btn-outline" to={`/pacientes/${pid}`}>
              Ver ficha
            </Link>
          ) : null}
        </div>
      </form>

      {error ? <div className="alert alert-danger">{error}</div> : null}

      {pid && pacienteSeleccionado ? (
        <div className="card" style={{ padding: 14, display: "grid", gap: 8 }}>
          <div className="muted">Paciente seleccionado</div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>
            {pacienteSeleccionado.nombres} {pacienteSeleccionado.apellidos}
          </div>
          <div className="muted">
            {pacienteSeleccionado.tipo_documento} {pacienteSeleccionado.numero_documento}
          </div>
        </div>
      ) : null}

      <div className="card" style={{ padding: 14 }}>
        <div className="actions-row" style={{ justifyContent: "space-between" }}>
          <div className="h2">Ultimas consultas</div>
          <button
            className="btn btn-outline"
            type="button"
            onClick={() => void loadRecent()}
            disabled={loadingUltimasConsultas}
          >
            {loadingUltimasConsultas ? "Actualizando..." : "Recargar"}
          </button>
        </div>
        <div className="divider" />
        {errorUltimasConsultas ? <div className="alert alert-danger">{errorUltimasConsultas}</div> : null}
        {loadingUltimasConsultas ? (
          <div className="muted">Cargando ultimas consultas...</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Paciente</th>
                  <th>Documento</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {ultimasConsultas.map((c) => {
                  const nombre = `${c.paciente_nombres || ""} ${c.paciente_apellidos || ""}`.trim();
                  const documento = `${c.paciente_tipo_documento || ""} ${c.paciente_numero_documento || ""}`.trim();
                  return (
                    <tr key={`recent-${c.id}`}>
                      <td>{formatDateTime(c.fecha_consulta)}</td>
                      <td>{nombre || `Paciente #${c.paciente_id}`}</td>
                      <td>{documento || "-"}</td>
                      <td>{c.estado}</td>
                      <td>
                        <div className="actions-row">
                          <button className="btn btn-outline" type="button" onClick={() => void verDetalle(c.id)}>
                            Ver detalle
                          </button>
                          <button
                            className="btn btn-outline"
                            type="button"
                            onClick={() => usarPacienteDeReciente(c)}
                          >
                            Usar paciente
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!ultimasConsultas.length ? (
                  <tr>
                    <td colSpan={5}>
                      <span className="muted">No hay consultas recientes para mostrar.</span>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pacientes.length > 1 && !pid ? (
        <div className="card" style={{ padding: 14 }}>
          <div className="muted" style={{ marginBottom: 8 }}>
            Se encontraron {pacientes.length} pacientes. Selecciona uno para ver sus consultas.
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>Documento</th>
                  <th>Accion</th>
                </tr>
              </thead>
              <tbody>
                {pacientes.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.nombres} {p.apellidos}
                    </td>
                    <td>
                      {p.tipo_documento} {p.numero_documento}
                    </td>
                    <td>
                      <button className="btn btn-outline" type="button" onClick={() => seleccionarPaciente(p)}>
                        Seleccionar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {false ? (
        <div className="card" style={{ padding: 14 }}>
          {loading ? (
            <div className="muted">Cargando consultas...</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Motivo</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => (
                    <tr key={c.id}>
                      <td>{formatDateTime(c.fecha_consulta)}</td>
                      <td>{c.motivo || "-"}</td>
                      <td>
                        <span className="badge">{c.estado}</span>
                      </td>
                      <td>
                        <div className="actions-row">
                          <button
                            className="btn btn-outline"
                            type="button"
                            onClick={() => verDetalle(c.id)}
                            disabled={loadingDetalleId === c.id}
                          >
                            {loadingDetalleId === c.id ? "Cargando..." : "Ver"}
                          </button>
                          <Link
                            className="btn btn-outline"
                            to={`/recetas/nueva?paciente_id=${c.paciente_id}&consulta_id=${c.id}`}
                          >
                            Recetar
                          </Link>
                          {c.estado === "abierta" ? (
                            <button
                              className="btn btn-outline"
                              type="button"
                              onClick={() => onCerrar(c.id)}
                            >
                              Cerrar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!items.length ? (
                    <tr>
                      <td colSpan={4}>
                        <span className="muted">
                          {pid
                            ? "No hay consultas para este paciente."
                            : "Busca por nombre o documento para ver consultas."}
                        </span>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {selected ? (
        <div className="card" style={{ padding: 16 }}>
          <div className="h2">Detalle consulta de {pacienteTitulo}</div>
          <div className="muted" style={{ marginTop: 4 }}>
            Consulta #{selected.id}
          </div>
          <div className="divider" />
          <div className="info-grid-2">
            <Info label="Paciente" value={pacienteTitulo} />
            <Info label="Fecha" value={formatDateTime(selected.fecha_consulta)} />
            <Info label="Estado" value={selected.estado} />
            <Info label="Motivo" value={selected.motivo || "-"} />
            <Info label="Presion arterial" value={selected.presion_arterial || "-"} />
            <Info label="Frecuencia cardiaca" value={String(selected.frecuencia_cardiaca || "-")} />
            <Info label="Peso (kg)" value={String(selected.peso_kg || "-")} />
            <Info label="Estatura (m)" value={String(selected.estatura_m || "-")} />
            <Info label="Doctor ID" value={String(selected.doctor_id)} />
          </div>
          <div className="divider" />
          <Info label="Anamnesis" value={selected.anamnesis || "-"} multiline />
          <Info label="Examen fisico" value={selected.examen_fisico || "-"} multiline />
          <Info label="Evaluacion" value={selected.evaluacion || "-"} multiline />
          <Info label="Plan" value={selected.plan || "-"} multiline />
        </div>
      ) : null}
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
    <div>
      <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontWeight: 700, whiteSpace: multiline ? "pre-wrap" : "normal" }}>{value}</div>
    </div>
  );
}
