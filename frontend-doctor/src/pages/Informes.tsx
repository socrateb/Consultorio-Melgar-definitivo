import { useEffect, useState } from "react";
import { listarPacientesPorBusqueda, obtenerPaciente } from "../api/pacientes";
import type { Paciente } from "../api/pacientes";
import { crearInforme, listarInformes } from "../api/informes";
import type { Informe } from "../api/informes";
import { getPreferredPaciente, setPreferredPaciente } from "../utils/preferredPaciente";
import { imprimirInformePaciente } from "../utils/informePrint";

function pacienteNombre(paciente: Pick<Paciente, "nombres" | "apellidos">): string {
  return `${paciente.nombres} ${paciente.apellidos}`.trim();
}

function pacienteDocumento(
  paciente: Pick<Paciente, "tipo_documento" | "numero_documento">
): string {
  return `${paciente.tipo_documento} ${paciente.numero_documento}`.trim();
}

function formatDate(value?: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function resumenContenido(value: string, max = 120): string {
  const text = value.trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}...`;
}

export default function Informes() {
  const [q, setQ] = useState("");
  const [qInformes, setQInformes] = useState("");
  const [loadingPacientes, setLoadingPacientes] = useState(false);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState<Paciente | null>(null);
  const [contenido, setContenido] = useState("");
  const [error, setError] = useState("");
  const [errorInformes, setErrorInformes] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [loadingInformes, setLoadingInformes] = useState(false);
  const [informes, setInformes] = useState<Informe[]>([]);

  async function cargarInformesGuardados(options?: {
    pacienteId?: number;
    q?: string;
  }) {
    setLoadingInformes(true);
    setErrorInformes("");
    try {
      const query = (options?.q || "").trim();
      const data = await listarInformes({
        paciente_id: options?.pacienteId,
        q: query || undefined,
        limit: 100,
      });
      setInformes(data);
    } catch (err: unknown) {
      setErrorInformes(err instanceof Error ? err.message : "No se pudo cargar historial de informes");
      setInformes([]);
    } finally {
      setLoadingInformes(false);
    }
  }

  useEffect(() => {
    const preferredId = getPreferredPaciente()?.id;
    if (!preferredId) return;
    const pacienteId: number = preferredId;
    let cancelled = false;

    async function loadPreferredPaciente() {
      try {
        const data = await obtenerPaciente(pacienteId);
        if (cancelled) return;
        setPacienteSeleccionado(data.paciente);
        await cargarInformesGuardados({ pacienteId: data.paciente.id });
      } catch {
        if (cancelled) return;
        setPacienteSeleccionado(null);
        setInformes([]);
      }
    }

    void loadPreferredPaciente();

    return () => {
      cancelled = true;
    };
  }, []);

  async function onBuscarPaciente(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) {
      setError("Ingresa nombre, apellido o documento para buscar");
      setPacientes([]);
      return;
    }

    setLoadingPacientes(true);
    setError("");

    try {
      const data = await listarPacientesPorBusqueda(query);
      setPacientes(data);

      if (data.length === 1) {
        seleccionarPaciente(data[0]);
      } else if (!data.length) {
        setError("No se encontraron pacientes con esa busqueda");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo buscar pacientes");
      setPacientes([]);
    } finally {
      setLoadingPacientes(false);
    }
  }

  function seleccionarPaciente(paciente: Paciente) {
    setPacienteSeleccionado(paciente);
    setPreferredPaciente(paciente);
    setError("");
    setErrorInformes("");
    setQ(`${pacienteNombre(paciente)} - ${pacienteDocumento(paciente)}`);
    if (qInformes.trim()) {
      void cargarInformesGuardados({ q: qInformes.trim() });
      return;
    }
    void cargarInformesGuardados({ pacienteId: paciente.id });
  }

  async function onBuscarInformes(e: React.FormEvent) {
    e.preventDefault();
    const query = qInformes.trim();
    if (query) {
      await cargarInformesGuardados({ q: query });
      return;
    }

    if (pacienteSeleccionado) {
      await cargarInformesGuardados({ pacienteId: pacienteSeleccionado.id });
      return;
    }

    await cargarInformesGuardados({});
  }

  async function onLimpiarBusquedaInformes() {
    setQInformes("");
    if (pacienteSeleccionado) {
      await cargarInformesGuardados({ pacienteId: pacienteSeleccionado.id });
      return;
    }
    await cargarInformesGuardados({});
  }

  async function onImprimir() {
    if (!pacienteSeleccionado) {
      setError("Selecciona un paciente antes de imprimir el informe");
      return;
    }

    const texto = contenido.trim();
    if (!texto) {
      setError("Escribe el informe antes de imprimir");
      return;
    }

    try {
      setGuardando(true);
      setError("");

      const created = await crearInforme({
        paciente_id: pacienteSeleccionado.id,
        contenido: texto,
      });
      await cargarInformesGuardados({
        pacienteId: pacienteSeleccionado.id,
        q: qInformes.trim() || undefined,
      });

      imprimirInformePaciente(
        {
          pacienteNombre: pacienteNombre(pacienteSeleccionado),
          pacienteDocumento: pacienteDocumento(pacienteSeleccionado),
          contenido: texto,
          emitidoEn: created.emitido_en || new Date(),
          informeId: created.id > 0 ? created.id : undefined,
        },
        {
          onError: (message) => setError(message),
        }
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el informe");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Informes</div>
          <div className="muted">Selecciona un paciente, redacta y luego imprime el informe.</div>
        </div>
      </div>

      <form className="card" style={{ padding: 14 }} onSubmit={onBuscarPaciente}>
        <div className="actions-row">
          <input
            placeholder="Buscar paciente por nombre o documento..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ maxWidth: 420 }}
          />
          <button className="btn" type="submit" disabled={loadingPacientes}>
            {loadingPacientes ? "Buscando..." : "Buscar paciente"}
          </button>
        </div>
      </form>

      {error ? <div className="alert alert-danger">{error}</div> : null}

      {pacienteSeleccionado ? (
        <div className="card" style={{ padding: 14, display: "grid", gap: 8 }}>
          <div className="muted">Paciente seleccionado</div>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{pacienteNombre(pacienteSeleccionado)}</div>
          <div className="muted">{pacienteDocumento(pacienteSeleccionado)}</div>
        </div>
      ) : (
        <div className="card" style={{ padding: 14 }}>
          <span className="muted">Aun no hay paciente seleccionado.</span>
        </div>
      )}

      <section className="card informe-editor-card">
        <div className="h2">Contenido del informe</div>
        <div className="muted">Redacta el texto que saldra en la hoja de impresion y se guardara en la BD.</div>
        <div className="divider" />
        <textarea
          className="informe-textarea"
          placeholder="Escribe aqui el informe clinico..."
          value={contenido}
          onChange={(e) => setContenido(e.target.value)}
        />
        <div className="actions-row">
          <button className="btn" type="button" onClick={() => void onImprimir()} disabled={guardando}>
            {guardando ? "Guardando..." : "Imprimir"}
          </button>
          <button
            className="btn btn-outline"
            type="button"
            onClick={() => setContenido("")}
            disabled={guardando}
          >
            Limpiar
          </button>
        </div>
      </section>

      <section className="card" style={{ padding: 14 }}>
        <div className="h2">Informes guardados</div>
        <div className="muted">
          Historial persistido en base de datos. Puedes filtrar por cédula o nombre/apellido.
        </div>
        <div className="divider" />

        <form className="actions-row" onSubmit={onBuscarInformes} style={{ marginBottom: 10 }}>
          <input
            placeholder="Buscar informes por cedula o nombre..."
            value={qInformes}
            onChange={(e) => setQInformes(e.target.value)}
            style={{ maxWidth: 420 }}
          />
          <button className="btn btn-outline" type="submit" disabled={loadingInformes}>
            Buscar
          </button>
          <button
            className="btn btn-outline"
            type="button"
            onClick={() => void onLimpiarBusquedaInformes()}
            disabled={loadingInformes}
          >
            Limpiar filtro
          </button>
        </form>

        {loadingInformes ? (
          <div className="muted">Cargando informes guardados...</div>
        ) : errorInformes ? (
          <div className="alert alert-danger">{errorInformes}</div>
        ) : informes.length === 0 ? (
          <div className="muted">No hay informes para el filtro actual.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>ID</th>
                  <th>Paciente</th>
                  <th>Resumen</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {informes.map((informe) => (
                  <tr key={informe.id}>
                    <td>{formatDate(informe.emitido_en)}</td>
                    <td>{informe.id}</td>
                    <td>{`${informe.paciente_nombres || ""} ${informe.paciente_apellidos || ""}`.trim()}</td>
                    <td>{resumenContenido(informe.contenido)}</td>
                    <td>
                      <div className="actions-row">
                        <button
                          className="btn btn-outline"
                          type="button"
                          onClick={() => setContenido(informe.contenido)}
                        >
                          Cargar texto
                        </button>
                        <button
                          className="btn btn-outline"
                          type="button"
                          onClick={() => {
                            if (!pacienteSeleccionado) return;
                            imprimirInformePaciente(
                              {
                                pacienteNombre: pacienteNombre(pacienteSeleccionado),
                                pacienteDocumento: pacienteDocumento(pacienteSeleccionado),
                                contenido: informe.contenido,
                                emitidoEn: informe.emitido_en,
                                informeId: informe.id,
                              },
                              {
                                onError: (message) => setError(message),
                              }
                            );
                          }}
                        >
                          Reimprimir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {pacientes.length > 1 ? (
        <div className="card" style={{ padding: 14 }}>
          <div className="muted" style={{ marginBottom: 8 }}>
            Se encontraron {pacientes.length} pacientes. Selecciona uno para continuar.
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
                {pacientes.map((paciente) => (
                  <tr key={paciente.id}>
                    <td>{pacienteNombre(paciente)}</td>
                    <td>{pacienteDocumento(paciente)}</td>
                    <td>
                      <button
                        className="btn btn-outline"
                        type="button"
                        onClick={() => seleccionarPaciente(paciente)}
                      >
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
    </div>
  );
}
