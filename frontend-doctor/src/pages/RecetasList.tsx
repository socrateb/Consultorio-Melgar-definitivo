import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { anularReceta, listarRecetasPorPaciente, listarRecetasRecientes, obtenerReceta } from "../api/recetas";
import type { RecetaDetalle, RecetaReciente, RecetaResumen } from "../api/recetas";
import { listarPacientesPorBusqueda } from "../api/pacientes";
import type { Paciente } from "../api/pacientes";
import { obtenerPaciente } from "../api/pacientes";
import { obtenerConsulta } from "../api/consultas";
import { subscribeRealtime } from "../realtime/ws";
import { setPreferredPaciente } from "../utils/preferredPaciente";

type AnulacionInfo = {
  fecha: string | null;
  motivo: string | null;
};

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

function payloadNumber(
  payload: Record<string, unknown> | undefined,
  key: "id" | "paciente_id"
): number | null {
  const raw = Number(payload?.[key]);
  return Number.isInteger(raw) && raw > 0 ? raw : null;
}

function medicamentoLabel(
  nombre?: string | null,
  libre?: string | null,
  id?: number | null
): string {
  if (nombre) return nombre;
  if (libre) return libre;
  if (id) return `Medicamento #${id}`;
  return "Sin nombre";
}

function extraerAnulacion(notas?: string | null): AnulacionInfo {
  const txt = (notas || "").trim();
  if (!txt) return { fecha: null, motivo: null };

  const m = txt.match(/\[ANULADA ([^\]]+)\]\s*Motivo:\s*(.+)$/m);
  if (m) {
    return { fecha: m[1]?.trim() || null, motivo: m[2]?.trim() || null };
  }

  const m2 = txt.match(/\[ANULADA ([^\]]+)\]\s*(.+)$/m);
  if (m2) {
    return { fecha: m2[1]?.trim() || null, motivo: m2[2]?.trim() || null };
  }

  return { fecha: null, motivo: null };
}

function limpiarNotas(notas?: string | null): string {
  const txt = (notas || "").trim();
  if (!txt) return "";
  return txt.replace(/\[ANULADA [^\]]+\].*$/gm, "").trim();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function resolveLogoUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  return new URL(`${base}logo.png`, window.location.origin).toString();
}

function buildRecetaPrintableHtml(
  receta: RecetaDetalle,
  pacienteNombre: string,
  fechaConsulta: string | null,
  logoUrl: string
): string {
  const notasLimpias = limpiarNotas(receta.receta.notas || null);
  const anulacion = extraerAnulacion(receta.receta.notas || null);
  const fechaMostrada = fechaConsulta || receta.receta.emitida_en;
  const pacienteMostrado = pacienteNombre.trim() || `Paciente #${receta.receta.paciente_id}`;
  const filasItems = receta.items.length
    ? receta.items
        .map((it, idx) => {
          const medicamento = medicamentoLabel(
            it.medicamento_nombre ?? null,
            it.medicamento_libre,
            it.medicamento_id
          );
          return `
            <tr>
              <td>${idx + 1}</td>
              <td>${escapeHtml(medicamento)}</td>
              <td>${escapeHtml(it.dosis || "-")}</td>
              <td>${escapeHtml(it.frecuencia || "-")}</td>
              <td>${it.duracion_dias ? `${it.duracion_dias} dias` : "-"}</td>
              <td>${escapeHtml(it.instrucciones || "-")}</td>
            </tr>
          `;
        })
        .join("")
    : `
      <tr>
        <td colspan="6">Sin items registrados.</td>
      </tr>
    `;

  const estadoAnulada =
    receta.receta.estado === "anulada"
      ? `
      <div class="anulada-box">
        <strong>RECETA ANULADA</strong><br />
        Fecha: ${escapeHtml(anulacion.fecha || "-")}<br />
        Motivo: ${escapeHtml(anulacion.motivo || "-")}
      </div>
    `
      : "";

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Receta #${receta.receta.id}</title>
    <style>
      @page { size: A4; margin: 12mm; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "Segoe UI", Arial, sans-serif;
        color: #0f172a;
        background: #ffffff;
      }
      .sheet {
        width: 100%;
        max-width: 186mm;
        margin: 0 auto;
      }
      .membrete {
        width: 100%;
        margin-bottom: 10px;
      }
      .membrete img {
        width: 100%;
        max-height: 150px;
        object-fit: contain;
      }
      .membrete-texto {
        margin-top: 6px;
        text-align: center;
        color: #0f766e;
        font-size: 15px;
        line-height: 1.45;
      }
      .membrete-registro {
        margin-top: 8px;
        text-align: center;
        color: #334155;
        font-size: 13px;
        border-top: 1px solid #cbd5e1;
        padding-top: 8px;
      }
      .titulo {
        margin: 6px 0 2px;
        font-size: 24px;
        font-weight: 700;
      }
      .sub {
        margin: 0 0 12px;
        font-size: 13px;
        color: #334155;
      }
      .meta {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        margin-bottom: 10px;
      }
      .meta-box {
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 8px;
        font-size: 13px;
      }
      .meta-label {
        font-size: 11px;
        color: #64748b;
        margin-bottom: 2px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 8px;
      }
      th, td {
        border: 1px solid #cbd5e1;
        padding: 7px;
        text-align: left;
        vertical-align: top;
        font-size: 12px;
      }
      th {
        background: #f1f5f9;
        font-weight: 700;
      }
      .notas {
        margin-top: 10px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 10px;
        min-height: 56px;
        font-size: 13px;
        white-space: pre-wrap;
      }
      .firma {
        margin-top: 32px;
        display: flex;
        justify-content: flex-end;
      }
      .firma-box {
        width: 240px;
        text-align: center;
        border-top: 1px solid #0f172a;
        padding-top: 6px;
        font-size: 12px;
      }
      .anulada-box {
        margin-top: 10px;
        border: 1px solid #ef4444;
        color: #b91c1c;
        background: #fef2f2;
        border-radius: 6px;
        padding: 10px;
        font-size: 12px;
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <div class="membrete">
        <img src="${logoUrl}" alt="Membrete Dr. Melgar Bolivar" />
        <div class="membrete-texto">
          Litiasis Renal - Enfermedades Prostaticas -/PH - Varicocele<br />
          Hidroceles - Fimosis - Vasectomia - Infecciones Urinarias.
        </div>
        <div class="membrete-registro">
          RF: 081647476 - M.PPS 42.026 - CMA 1534
        </div>
      </div>

      <h1 class="titulo">Receta Medica</h1>
      <p class="sub">Generada desde el sistema clinico</p>

      <section class="meta">
        <div class="meta-box">
          <div class="meta-label">Fecha de consulta</div>
          <div>${escapeHtml(formatDateTime(fechaMostrada))}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Paciente</div>
          <div>${escapeHtml(pacienteMostrado)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Doctor</div>
          <div>Dr. Melgar Bolívar</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Consulta ID</div>
          <div>${receta.receta.consulta_id}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Estado</div>
          <div>${escapeHtml(String(receta.receta.estado))}</div>
        </div>
      </section>

      ${estadoAnulada}

      <table>
        <thead>
          <tr>
            <th style="width: 30px;">#</th>
            <th>Medicamento</th>
            <th>Dosis</th>
            <th>Frecuencia</th>
            <th>Duracion</th>
            <th>Instrucciones</th>
          </tr>
        </thead>
        <tbody>
          ${filasItems}
        </tbody>
      </table>

      <section class="notas">
        <strong>Notas:</strong><br />
        ${escapeHtml(notasLimpias || "-")}
      </section>

      <section class="firma">
        <div class="firma-box">
          Firma y sello medico
        </div>
      </section>
    </main>

  </body>
</html>`;
}

export default function RecetasList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const pacienteInicial = useMemo(() => toInt(searchParams.get("paciente_id")), [searchParams]);

  const [q, setQ] = useState("");
  const [pid, setPid] = useState<number | null>(pacienteInicial);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [loadingPacientes, setLoadingPacientes] = useState(false);
  const [items, setItems] = useState<RecetaResumen[]>([]);
  const [ultimasRecetas, setUltimasRecetas] = useState<RecetaReciente[]>([]);
  const [loadingUltimasRecetas, setLoadingUltimasRecetas] = useState(false);
  const [errorUltimasRecetas, setErrorUltimasRecetas] = useState("");
  const [selected, setSelected] = useState<RecetaDetalle | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingDetalleId, setLoadingDetalleId] = useState<number | null>(null);
  const [anularRecetaId, setAnularRecetaId] = useState<number | null>(null);
  const [anularMotivo, setAnularMotivo] = useState("");
  const [anularLoading, setAnularLoading] = useState(false);
  const [selectedPacienteNombre, setSelectedPacienteNombre] = useState("");
  const [selectedPacienteDocumento, setSelectedPacienteDocumento] = useState("");
  const [selectedFechaConsulta, setSelectedFechaConsulta] = useState<string | null>(null);
  const [pacienteTablaNombre, setPacienteTablaNombre] = useState("");
  const [pacienteTablaDocumento, setPacienteTablaDocumento] = useState("");
  const [error, setError] = useState("");
  const showPacienteColEnTabla = !pid;

  const load = useCallback(async (id: number) => {
    setLoading(true);
    setError("");
    setSelected(null);
    setSelectedPacienteNombre("");
    setSelectedPacienteDocumento("");
    setSelectedFechaConsulta(null);
    try {
      const data = await listarRecetasPorPaciente(id);
      setItems(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar recetas");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRecent = useCallback(async () => {
    setLoadingUltimasRecetas(true);
    setErrorUltimasRecetas("");
    try {
      const data = await listarRecetasRecientes(12);
      setUltimasRecetas(data);
    } catch (err: unknown) {
      setUltimasRecetas([]);
      setErrorUltimasRecetas(
        err instanceof Error ? err.message : "No se pudo cargar ultimas recetas"
      );
    } finally {
      setLoadingUltimasRecetas(false);
    }
  }, []);

  useEffect(() => {
    if (!pid) {
      setItems([]);
      setSelected(null);
      setPacienteTablaNombre("");
      setPacienteTablaDocumento("");
      return;
    }
    void load(pid);
  }, [pid, load]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent]);

  useEffect(() => {
    const pidValue = pid;
    if (!pidValue) {
      setPacienteTablaNombre("");
      setPacienteTablaDocumento("");
      return;
    }
    const pacienteId = pidValue;

    let cancelled = false;

    async function loadPacienteTabla() {
      try {
        const data = await obtenerPaciente(pacienteId);
        if (cancelled) return;
        const nombre = `${data.paciente.nombres || ""} ${data.paciente.apellidos || ""}`.trim();
        const documento = `${data.paciente.tipo_documento || ""} ${data.paciente.numero_documento || ""}`.trim();
        setPacienteTablaNombre(nombre || `Paciente #${pacienteId}`);
        setPacienteTablaDocumento(documento);
        setPreferredPaciente(data.paciente);
      } catch {
        if (!cancelled) {
          setPacienteTablaNombre(`Paciente #${pacienteId}`);
          setPacienteTablaDocumento("");
        }
      }
    }

    void loadPacienteTabla();

    return () => {
      cancelled = true;
    };
  }, [pid]);

  useEffect(() => {
    return subscribeRealtime((event) => {
      if (!event.type.startsWith("receta.")) return;
      void loadRecent();
      if (!pid) return;

      const changedPacienteId = payloadNumber(event.payload, "paciente_id");
      if (changedPacienteId && changedPacienteId !== pid) return;

      void load(pid);
      const changedId = payloadNumber(event.payload, "id");
      if (selected?.receta.id && changedId === selected.receta.id) {
        void obtenerReceta(selected.receta.id)
          .then(setSelected)
          .catch(() => {});
      }
    });
  }, [load, loadRecent, pid, selected?.receta.id]);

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
      const [data, pacientesConConsultas] = await Promise.all([
        listarPacientesPorBusqueda(query),
        listarPacientesPorBusqueda(query, { conConsultas: true }),
      ]);

      setPacientes(pacientesConConsultas);
      if (pacientesConConsultas.length === 1) {
        const only = pacientesConConsultas[0];
        setPid(only.id);
        setPacienteTablaNombre(`${only.nombres} ${only.apellidos}`.trim());
        setPacienteTablaDocumento(`${only.tipo_documento || ""} ${only.numero_documento || ""}`.trim());
        setPreferredPaciente(only);
        setSearchParams({ paciente_id: String(only.id) });
      } else {
        setPid(null);
        setPacienteTablaNombre("");
        setPacienteTablaDocumento("");
        setItems([]);
        setSelected(null);
        setSearchParams({});
      }
      if (!data.length) {
        setError("No se encontraron pacientes con esa busqueda");
      } else if (!pacientesConConsultas.length) {
        setError("No hay pacientes con consultas registradas para esa busqueda");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo buscar pacientes");
    } finally {
      setLoadingPacientes(false);
    }
  }

  function seleccionarPaciente(p: Paciente) {
    setPid(p.id);
    setPacienteTablaNombre(`${p.nombres} ${p.apellidos}`.trim());
    setPacienteTablaDocumento(`${p.tipo_documento || ""} ${p.numero_documento || ""}`.trim());
    setPreferredPaciente(p);
    setQ(`${p.nombres} ${p.apellidos} - ${p.tipo_documento} ${p.numero_documento}`);
    setError("");
    setSearchParams({ paciente_id: String(p.id) });
  }

  function usarPacienteDeReciente(receta: RecetaReciente) {
    const nombre = `${receta.paciente_nombres || ""} ${receta.paciente_apellidos || ""}`.trim();
    const documento = `${receta.paciente_tipo_documento || ""} ${receta.paciente_numero_documento || ""}`.trim();
    setPid(receta.paciente_id);
    setPacienteTablaNombre(nombre || `Paciente #${receta.paciente_id}`);
    setPacienteTablaDocumento(documento);
    setPreferredPaciente({
      id: receta.paciente_id,
      nombres: receta.paciente_nombres || "",
      apellidos: receta.paciente_apellidos || "",
      tipo_documento: receta.paciente_tipo_documento || "",
      numero_documento: receta.paciente_numero_documento || "",
    });
    setQ(documento ? `${nombre || `Paciente #${receta.paciente_id}`} - ${documento}` : nombre);
    setError("");
    setSearchParams({ paciente_id: String(receta.paciente_id) });
  }

  async function verDetalle(recetaId: number) {
    setLoadingDetalleId(recetaId);
    setError("");
    try {
      const data = await obtenerReceta(recetaId);
      setSelected(data);
      setSelectedPacienteNombre("");
      setSelectedPacienteDocumento("");
      setSelectedFechaConsulta(null);

      const [pacienteRes, consultaRes] = await Promise.allSettled([
        obtenerPaciente(data.receta.paciente_id),
        obtenerConsulta(data.receta.consulta_id),
      ]);

      if (pacienteRes.status === "fulfilled") {
        const p = pacienteRes.value?.paciente;
        const nombre = [p?.nombres || "", p?.apellidos || ""].join(" ").trim();
        const documento = [p?.tipo_documento || "", p?.numero_documento || ""].join(" ").trim();
        setSelectedPacienteNombre(nombre);
        setSelectedPacienteDocumento(documento);
      }
      if (consultaRes.status === "fulfilled") {
        setSelectedFechaConsulta(consultaRes.value?.fecha_consulta || null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar detalle");
    } finally {
      setLoadingDetalleId(null);
    }
  }

  function abrirModalAnular(recetaId: number) {
    setAnularRecetaId(recetaId);
    setAnularMotivo("");
  }

  function cerrarModalAnular() {
    if (anularLoading) return;
    setAnularRecetaId(null);
    setAnularMotivo("");
  }

  async function confirmarAnulacion() {
    if (!anularRecetaId) return;
    setAnularLoading(true);
    try {
      await anularReceta(anularRecetaId, anularMotivo.trim() || undefined);
      if (pid) await load(pid);
      if (selected?.receta.id === anularRecetaId) {
        const data = await obtenerReceta(anularRecetaId);
        setSelected(data);
        const [pacienteRes, consultaRes] = await Promise.allSettled([
          obtenerPaciente(data.receta.paciente_id),
          obtenerConsulta(data.receta.consulta_id),
        ]);
        if (pacienteRes.status === "fulfilled") {
          const p = pacienteRes.value?.paciente;
          const nombre = [p?.nombres || "", p?.apellidos || ""].join(" ").trim();
          const documento = [p?.tipo_documento || "", p?.numero_documento || ""].join(" ").trim();
          setSelectedPacienteNombre(nombre);
          setSelectedPacienteDocumento(documento);
        } else {
          setSelectedPacienteNombre("");
          setSelectedPacienteDocumento("");
        }
        if (consultaRes.status === "fulfilled") {
          setSelectedFechaConsulta(consultaRes.value?.fecha_consulta || null);
        } else {
          setSelectedFechaConsulta(null);
        }
      }
      cerrarModalAnular();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo anular la receta");
    } finally {
      setAnularLoading(false);
    }
  }

  const selectedAnulacion = useMemo(
    () => extraerAnulacion(selected?.receta?.notas || null),
    [selected?.receta?.notas]
  );
  const selectedNotasLimpias = useMemo(
    () => limpiarNotas(selected?.receta?.notas || null),
    [selected?.receta?.notas]
  );

  function imprimirRecetaPdf(receta: RecetaDetalle) {
    setError("");
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.setAttribute("aria-hidden", "true");
    document.body.appendChild(iframe);

    const html = buildRecetaPrintableHtml(
      receta,
      selectedPacienteNombre,
      selectedFechaConsulta,
      resolveLogoUrl()
    );
    const cleanup = () => {
      window.setTimeout(() => iframe.remove(), 1200);
    };

    iframe.onload = () => {
      try {
        const frameWindow = iframe.contentWindow;
        if (!frameWindow) throw new Error("Sin contexto de impresion");
        frameWindow.focus();
        frameWindow.print();
      } catch {
        setError("No se pudo iniciar la impresion en este navegador.");
      } finally {
        cleanup();
      }
    };

    iframe.srcdoc = html;
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Recetas</div>
          <div className="muted">Historial de recetas por paciente.</div>
        </div>
        <Link className="btn" to={`/recetas/nueva${pid ? `?paciente_id=${pid}` : ""}`}>
          Nueva receta
        </Link>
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

      {pid ? (
        <div className="card" style={{ padding: 14, display: "grid", gap: 6 }}>
          <div className="muted">Paciente seleccionado</div>
          <div style={{ fontWeight: 800 }}>{pacienteTablaNombre || `Paciente #${pid}`}</div>
          <div className="muted">{pacienteTablaDocumento || "-"}</div>
        </div>
      ) : null}

      <div className="card" style={{ padding: 14 }}>
        <div className="actions-row" style={{ justifyContent: "space-between" }}>
          <div className="h2">Ultimas recetas</div>
          <button className="btn btn-outline" type="button" onClick={() => void loadRecent()} disabled={loadingUltimasRecetas}>
            {loadingUltimasRecetas ? "Actualizando..." : "Recargar"}
          </button>
        </div>
        <div className="divider" />
        {errorUltimasRecetas ? <div className="alert alert-danger">{errorUltimasRecetas}</div> : null}
        {loadingUltimasRecetas ? (
          <div className="muted">Cargando ultimas recetas...</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha emision</th>
                  <th>Paciente</th>
                  <th>Documento</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {ultimasRecetas.map((r) => {
                  const nombre = `${r.paciente_nombres || ""} ${r.paciente_apellidos || ""}`.trim();
                  const documento = `${r.paciente_tipo_documento || ""} ${r.paciente_numero_documento || ""}`.trim();
                  return (
                    <tr key={`recent-${r.id}`}>
                      <td>{formatDateTime(r.emitida_en)}</td>
                      <td>{nombre || `Paciente #${r.paciente_id}`}</td>
                      <td>{documento || "-"}</td>
                      <td>{r.estado}</td>
                      <td>
                        <div className="actions-row">
                          <button className="btn btn-outline" type="button" onClick={() => void verDetalle(r.id)}>
                            Ver detalle
                          </button>
                          <button className="btn btn-outline" type="button" onClick={() => usarPacienteDeReciente(r)}>
                            Usar paciente
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!ultimasRecetas.length ? (
                  <tr>
                    <td colSpan={5}>
                      <span className="muted">No hay recetas recientes para mostrar.</span>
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
            Se encontraron {pacientes.length} pacientes. Selecciona uno para ver sus recetas.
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
          <div className="muted">Cargando recetas...</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha emision</th>
                  {showPacienteColEnTabla ? <th>Paciente</th> : null}
                  <th>Motivo anulacion</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => {
                  const anulacion = extraerAnulacion(r.notas || null);
                  return (
                    <tr key={r.id}>
                      <td>{formatDateTime(r.emitida_en)}</td>
                      {showPacienteColEnTabla ? (
                        <td>{pacienteTablaNombre || `Paciente #${r.paciente_id}`}</td>
                      ) : null}
                      <td>{r.estado === "anulada" ? anulacion.motivo || "-" : "-"}</td>
                      <td>
                        <div className="actions-row">
                          <button
                            className="btn btn-outline"
                            type="button"
                            onClick={() => verDetalle(r.id)}
                            disabled={loadingDetalleId === r.id}
                          >
                            {loadingDetalleId === r.id ? "Cargando..." : "Ver detalle"}
                          </button>
                          {r.estado === "activa" ? (
                            <>
                              <Link className="btn btn-outline" to={`/recetas/${r.id}/editar`}>
                                Editar
                              </Link>
                              <button
                                className="btn btn-outline"
                                type="button"
                                onClick={() => abrirModalAnular(r.id)}
                              >
                                Anular
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!items.length ? (
                  <tr>
                    <td colSpan={showPacienteColEnTabla ? 4 : 3}>
                      <span className="muted">
                        {pid
                          ? "No hay recetas para este paciente."
                          : "Busca por nombre o documento para ver recetas."}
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
        <div className="card" style={{ padding: 16, display: "grid", gap: 12 }}>
          <div className="actions-row" style={{ justifyContent: "space-between" }}>
            <div className="h2">Detalle receta #{selected.receta.id}</div>
            <button className="btn" type="button" onClick={() => imprimirRecetaPdf(selected)}>
              Imprimir PDF
            </button>
          </div>
          <div className="info-grid-2">
            <Info label="Emitida" value={formatDateTime(selected.receta.emitida_en)} />
            <Info label="Estado" value={selected.receta.estado} />
            <Info label="Paciente" value={selectedPacienteNombre || "-"} />
            <Info label="Documento" value={selectedPacienteDocumento || "-"} />
            <Info label="Notas" value={selectedNotasLimpias || "-"} multiline />
            <Info
              label="Anulada en"
              value={selected.receta.estado === "anulada" ? selectedAnulacion.fecha || "-" : "-"}
            />
            <Info
              label="Motivo anulacion"
              value={selected.receta.estado === "anulada" ? selectedAnulacion.motivo || "-" : "-"}
              multiline
            />
          </div>

          <div className="divider" />
          <div className="h2">Items</div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Medicamento</th>
                  <th>Dosis</th>
                  <th>Frecuencia</th>
                  <th>Duracion</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((it) => (
                  <tr key={it.id}>
                    <td>
                      {medicamentoLabel(
                        it.medicamento_nombre ?? null,
                        it.medicamento_libre,
                        it.medicamento_id
                      )}
                    </td>
                    <td>{it.dosis}</td>
                    <td>{it.frecuencia}</td>
                    <td>{it.duracion_dias} dias</td>
                  </tr>
                ))}
                {!selected.items.length ? (
                  <tr>
                    <td colSpan={4}>
                      <span className="muted">La receta no contiene items.</span>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {anularRecetaId ? (
        <div className="modal-overlay" onClick={cerrarModalAnular}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="h2">Anular receta #{anularRecetaId}</div>
            <div className="page-note" style={{ marginTop: 6 }}>
              Esta accion cambiara el estado a anulada. Puedes registrar el motivo.
            </div>

            <div style={{ marginTop: 12 }}>
              <label className="label">Motivo de anulacion (opcional)</label>
              <textarea
                className="textarea"
                rows={4}
                value={anularMotivo}
                onChange={(e) => setAnularMotivo(e.target.value)}
                placeholder="Ej: Error en dosis o paciente equivocado"
              />
            </div>

            <div className="actions-row" style={{ justifyContent: "flex-end", marginTop: 14 }}>
              <button className="btn btn-outline" type="button" onClick={cerrarModalAnular}>
                Cancelar
              </button>
              <button className="btn" type="button" onClick={confirmarAnulacion} disabled={anularLoading}>
                {anularLoading ? "Anulando..." : "Confirmar anulacion"}
              </button>
            </div>
          </div>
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
