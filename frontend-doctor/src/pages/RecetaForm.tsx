import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  actualizarReceta,
  buscarMedicamentos,
  crearReceta,
  obtenerReceta,
} from "../api/recetas";
import { listarConsultasPorPaciente, obtenerConsulta } from "../api/consultas";
import { obtenerPaciente } from "../api/pacientes";
import type { Paciente } from "../api/pacientes";
import type { CrearRecetaInput, CrearRecetaItemInput, Medicamento, RecetaEstado } from "../api/recetas";
import { imprimirRecetaPdf } from "../utils/recetaPrint";
import { getPreferredPacienteId, setPreferredPaciente } from "../utils/preferredPaciente";
import "../styles/paciente.css";

type ItemForm = {
  medicamento_id: string;
  medicamento_libre: string;
  medicamento_busqueda: string;
  dosis: string;
  via_administracion: string;
  frecuencia: string;
  horario: string;
  duracion_dias: string;
  fecha_inicio: string;
  instrucciones: string;
  cantidad: string;
  repeticiones: string;
};

type FormState = {
  consulta_id: string;
  paciente_id: string;
  notas: string;
  items: ItemForm[];
};

const emptyItem = (): ItemForm => ({
  medicamento_id: "",
  medicamento_libre: "",
  medicamento_busqueda: "",
  dosis: "",
  via_administracion: "",
  frecuencia: "",
  horario: "",
  duracion_dias: "",
  fecha_inicio: "",
  instrucciones: "",
  cantidad: "",
  repeticiones: "",
});

function toNullableText(value: string): string | null {
  const v = value.trim();
  return v ? v : null;
}

function toNullableNumber(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toPositiveInt(value: string): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function parseItem(item: ItemForm): CrearRecetaItemInput | null {
  const medicamento_id = toPositiveInt(item.medicamento_id);
  const medicamento_libre = toNullableText(item.medicamento_libre);
  const dosis = item.dosis.trim();
  const frecuencia = item.frecuencia.trim();
  const duracion_dias = toPositiveInt(item.duracion_dias);

  if (!dosis || !frecuencia || !duracion_dias) return null;
  if (!medicamento_id && !medicamento_libre) return null;

  return {
    medicamento_id,
    medicamento_libre,
    dosis,
    via_administracion: toNullableText(item.via_administracion),
    frecuencia,
    horario: toNullableText(item.horario),
    duracion_dias,
    fecha_inicio: toNullableText(item.fecha_inicio),
    instrucciones: toNullableText(item.instrucciones),
    cantidad: toNullableNumber(item.cantidad),
    repeticiones: toNullableNumber(item.repeticiones),
  };
}

function recetaItemToForm(it: {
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
}): ItemForm {
  return {
    medicamento_id: it.medicamento_id ? String(it.medicamento_id) : "",
    medicamento_libre: it.medicamento_libre || "",
    medicamento_busqueda: it.medicamento_nombre || it.medicamento_libre || "",
    dosis: it.dosis || "",
    via_administracion: it.via_administracion || "",
    frecuencia: it.frecuencia || "",
    horario: it.horario || "",
    duracion_dias: String(it.duracion_dias || ""),
    fecha_inicio: it.fecha_inicio ? String(it.fecha_inicio).slice(0, 10) : "",
    instrucciones: it.instrucciones || "",
    cantidad: it.cantidad !== null && it.cantidad !== undefined ? String(it.cantidad) : "",
    repeticiones: it.repeticiones !== null && it.repeticiones !== undefined ? String(it.repeticiones) : "",
  };
}

export default function RecetaForm() {
  const nav = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();
  const pacienteParam = params.get("paciente_id") || "";
  const consultaParam = params.get("consulta_id") || "";
  const preferredPacienteId = useMemo(() => getPreferredPacienteId(), []);
  const initialPacienteId = pacienteParam || (preferredPacienteId ? String(preferredPacienteId) : "");
  const initialPacienteParamId = useMemo(() => toPositiveInt(pacienteParam), [pacienteParam]);
  const initialConsultaParamId = useMemo(() => toPositiveInt(consultaParam), [consultaParam]);

  const recetaId = useMemo(() => toPositiveInt(id || ""), [id]);
  const isEdit = !!recetaId;

  const [f, setF] = useState<FormState>({
    consulta_id: consultaParam,
    paciente_id: initialPacienteId,
    notas: "",
    items: [emptyItem()],
  });
  const [saving, setSaving] = useState(false);
  const [loadingReceta, setLoadingReceta] = useState(false);
  const [estadoReceta, setEstadoReceta] = useState<RecetaEstado | string>("activa");
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [pacienteSeleccionado, setPacienteSeleccionado] = useState<Paciente | null>(null);
  const [latestConsultaId, setLatestConsultaId] = useState<number | null>(initialConsultaParamId);
  const [medSuggestions, setMedSuggestions] = useState<Record<number, Medicamento[]>>({});
  const [medLoading, setMedLoading] = useState<Record<number, boolean>>({});
  const searchTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const consultaId = useMemo(() => toPositiveInt(f.consulta_id), [f.consulta_id]);
  const pacienteId = useMemo(() => toPositiveInt(f.paciente_id), [f.paciente_id]);

  useEffect(() => {
    if (!isEdit || !recetaId) return;
    const recetaIdValue = recetaId;
    let cancelled = false;

    async function loadReceta() {
      setLoadingReceta(true);
      setError("");
      try {
        const data = await obtenerReceta(recetaIdValue);
        if (cancelled) return;
        setEstadoReceta(data.receta.estado || "activa");
        setF({
          consulta_id: String(data.receta.consulta_id || ""),
          paciente_id: String(data.receta.paciente_id || ""),
          notas: data.receta.notas || "",
          items: data.items.length ? data.items.map(recetaItemToForm) : [emptyItem()],
        });
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar la receta");
        }
      } finally {
        if (!cancelled) setLoadingReceta(false);
      }
    }

    void loadReceta();

    return () => {
      cancelled = true;
    };
  }, [isEdit, recetaId]);

  useEffect(() => {
    const pid = pacienteId;
    if (!pid) {
      setPacienteSeleccionado(null);
      return;
    }
    let cancelled = false;

    async function loadPaciente() {
      try {
        const data = await obtenerPaciente(pid!);
        if (!cancelled) {
          setPacienteSeleccionado(data.paciente);
          setPreferredPaciente(data.paciente);
        }
      } catch {
        if (!cancelled) setPacienteSeleccionado(null);
      }
    }

    void loadPaciente();
    return () => {
      cancelled = true;
    };
  }, [pacienteId]);

  useEffect(() => {
    if (isEdit) return;

    const pid = pacienteId;
    if (!pid) {
      setLatestConsultaId(initialConsultaParamId);
      return;
    }

    const keepConsultaFromQuery =
      !!initialConsultaParamId && !!initialPacienteParamId && pid === initialPacienteParamId;
    if (keepConsultaFromQuery) {
      setLatestConsultaId(initialConsultaParamId);
      return;
    }

    let cancelled = false;

    async function loadLatestConsultaForPaciente(pacienteIdValue: number) {
      try {
        const consultas = await listarConsultasPorPaciente(pacienteIdValue);
        if (cancelled) return;

        const latestId = consultas.length > 0 ? Number(consultas[0].id) : null;
        const safeLatestId = Number.isInteger(latestId) && (latestId || 0) > 0 ? latestId : null;
        setLatestConsultaId(safeLatestId);

        setF((prev) => ({
          ...prev,
          consulta_id: safeLatestId ? String(safeLatestId) : "",
        }));
      } catch {
        if (!cancelled) {
          setLatestConsultaId(null);
        }
      }
    }

    void loadLatestConsultaForPaciente(pid);

    return () => {
      cancelled = true;
    };
  }, [isEdit, pacienteId, initialConsultaParamId, initialPacienteParamId]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setF((prev) => ({ ...prev, [key]: value }));
  }

  function scheduleSearch(index: number, term: string) {
    if (searchTimers.current[index]) {
      clearTimeout(searchTimers.current[index]);
    }

    const query = term.trim();
    if (query.length < 2) {
      setMedSuggestions((prev) => ({ ...prev, [index]: [] }));
      setMedLoading((prev) => ({ ...prev, [index]: false }));
      return;
    }

    setMedLoading((prev) => ({ ...prev, [index]: true }));
    searchTimers.current[index] = setTimeout(async () => {
      try {
        const data = await buscarMedicamentos(query);
        setMedSuggestions((prev) => ({ ...prev, [index]: data }));
      } catch {
        setMedSuggestions((prev) => ({ ...prev, [index]: [] }));
      } finally {
        setMedLoading((prev) => ({ ...prev, [index]: false }));
      }
    }, 280);
  }

  function setItem(index: number, key: keyof ItemForm, value: string) {
    setF((prev) => {
      const items = [...prev.items];
      items[index] = { ...items[index], [key]: value };
      if (key === "medicamento_busqueda") {
        items[index].medicamento_id = "";
      }
      return { ...prev, items };
    });

    if (key === "medicamento_busqueda") {
      scheduleSearch(index, value);
    }
  }

  function selectMedicamento(index: number, med: Medicamento) {
    setF((prev) => {
      const items = [...prev.items];
      items[index] = {
        ...items[index],
        medicamento_id: String(med.id),
        medicamento_busqueda: med.nombre,
        medicamento_libre: "",
      };
      return { ...prev, items };
    });
    setMedSuggestions((prev) => ({ ...prev, [index]: [] }));
  }

  function addItem() {
    setF((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }));
  }

  function removeItem(index: number) {
    setF((prev) => {
      if (prev.items.length === 1) return prev;
      const items = prev.items.filter((_, i) => i !== index);
      return { ...prev, items };
    });
    setMedSuggestions({});
    setMedLoading({});
  }

  const canSave = useMemo(() => estadoReceta !== "anulada", [estadoReceta]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");

    if (!consultaId) {
      setError("consulta_id es obligatorio y debe ser entero positivo.");
      return;
    }
    if (!pacienteId) {
      setError("paciente_id es obligatorio y debe ser entero positivo.");
      return;
    }
    if (estadoReceta === "anulada") {
      setError("No se puede editar una receta anulada.");
      return;
    }

    const parsedItems = f.items.map(parseItem);
    if (parsedItems.some((x) => !x)) {
      setError(
        "Cada item debe tener dosis, frecuencia, duracion_dias (>0) y medicamento_id o medicamento libre."
      );
      return;
    }

    const payload: CrearRecetaInput = {
      consulta_id: consultaId,
      paciente_id: pacienteId,
      notas: toNullableText(f.notas),
      items: parsedItems as CrearRecetaItemInput[],
    };

    setSaving(true);
    try {
      let savedRecetaId: number;

      if (isEdit && recetaId) {
        await actualizarReceta(recetaId, payload);
        savedRecetaId = recetaId;
      } else {
        savedRecetaId = await crearReceta(payload);
      }

      setOkMsg("Receta guardada correctamente. Abriendo PDF para imprimir...");

      const [recetaRes, pacienteRes, consultaRes] = await Promise.allSettled([
        obtenerReceta(savedRecetaId),
        obtenerPaciente(pacienteId),
        obtenerConsulta(consultaId),
      ]);

      if (recetaRes.status === "fulfilled") {
        const pacienteNombre =
          pacienteRes.status === "fulfilled"
            ? `${pacienteRes.value.paciente.nombres} ${pacienteRes.value.paciente.apellidos}`.trim()
            : "";
        const fechaConsulta =
          consultaRes.status === "fulfilled" ? consultaRes.value.fecha_consulta : null;

        imprimirRecetaPdf(recetaRes.value, {
          pacienteNombre,
          fechaConsulta,
          onError: (message) => setError(message),
        });
      } else {
        setError("La receta se guardo, pero no se pudo preparar el PDF para imprimir.");
      }

      setTimeout(() => nav(`/recetas?paciente_id=${pacienteId}`), 1200);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la receta");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">{isEdit ? "Editar receta" : "Nueva receta"}</div>
          <div className="muted">Registro de medicamentos por consulta.</div>
        </div>

        <div className="actions-row">
          {pacienteId ? (
            <Link className="btn btn-outline" to={`/recetas?paciente_id=${pacienteId}`}>
              Ver historial
            </Link>
          ) : null}
          <button className="btn btn-outline" onClick={() => nav(-1)}>
            Volver
          </button>
        </div>
      </div>

      {loadingReceta ? <div className="muted">Cargando receta...</div> : null}
      {estadoReceta === "anulada" ? (
        <div className="alert alert-danger">Esta receta esta anulada y no se puede editar.</div>
      ) : null}

      <form className="card paciente-form" onSubmit={onSubmit}>
        {error ? <div className="alert alert-danger">{error}</div> : null}
        {okMsg ? <div className="alert alert-ok">{okMsg}</div> : null}

        {pacienteSeleccionado ? (
          <div className="card" style={{ padding: 12, display: "grid", gap: 6 }}>
            <div className="muted">Paciente seleccionado</div>
            <div style={{ fontWeight: 800 }}>
              {pacienteSeleccionado.nombres} {pacienteSeleccionado.apellidos}
            </div>
            <div className="muted">
              {pacienteSeleccionado.tipo_documento} {pacienteSeleccionado.numero_documento}
            </div>
          </div>
        ) : null}

        <input type="hidden" value={f.consulta_id} />
        <input type="hidden" value={f.paciente_id} />
        <div className="page-note" style={{ opacity: 0.45 }}>
          Consulta #{f.consulta_id || "-"} | Paciente #{f.paciente_id || "-"}
        </div>

        <div className="divider" />
        <div className="actions-row" style={{ justifyContent: "space-between" }}>
          <div className="h2">Medicamentos de receta</div>
          <button type="button" className="btn btn-outline" onClick={addItem}>
            Agregar medicamento
          </button>
        </div>

        {f.items.map((item, i) => (
          <div key={`item-${i}`} className="card" style={{ padding: 12, display: "grid", gap: 12 }}>
            <div className="actions-row" style={{ justifyContent: "space-between" }}>
              <div className="muted">Medicamento #{i + 1}</div>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => removeItem(i)}
                disabled={f.items.length === 1}
              >
                Quitar
              </button>
            </div>

            <div className="form-grid-2">
              <div style={{ position: "relative" }}>
                <label className="label">Buscar en catalogo</label>
                <input
                  className="input"
                  value={item.medicamento_busqueda}
                  onChange={(e) => setItem(i, "medicamento_busqueda", e.target.value)}
                  placeholder="Escribe 2+ letras"
                />
                {medLoading[i] ? (
                  <div className="page-note" style={{ marginTop: 4 }}>
                    Buscando...
                  </div>
                ) : null}
                {medSuggestions[i]?.length ? (
                  <div
                    className="card"
                    style={{
                      position: "absolute",
                      zIndex: 3,
                      width: "100%",
                      maxHeight: 180,
                      overflowY: "auto",
                      marginTop: 6,
                      padding: 6,
                    }}
                  >
                    {medSuggestions[i].map((m) => (
                      <button
                        key={`med-${m.id}`}
                        type="button"
                        className="btn btn-outline"
                        style={{ width: "100%", justifyContent: "flex-start", marginBottom: 6 }}
                        onClick={() => selectMedicamento(i, m)}
                      >
                        {m.nombre}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div>
                <label className="label">Medicamento libre</label>
                <input
                  className="input"
                  value={item.medicamento_libre}
                  onChange={(e) => setItem(i, "medicamento_libre", e.target.value)}
                  placeholder="Si no esta en catalogo"
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div>
                <label className="label">Medicamento ID</label>
                <input
                  className="input"
                  inputMode="numeric"
                  value={item.medicamento_id}
                  onChange={(e) => setItem(i, "medicamento_id", e.target.value)}
                  placeholder="Auto al seleccionar"
                />
              </div>
              <div>
                <label className="label">Dosis *</label>
                <input
                  className="input"
                  value={item.dosis}
                  onChange={(e) => setItem(i, "dosis", e.target.value)}
                  placeholder="Ej: 1 capsula"
                />
              </div>
              <div>
                <label className="label">Frecuencia *</label>
                <input
                  className="input"
                  value={item.frecuencia}
                  onChange={(e) => setItem(i, "frecuencia", e.target.value)}
                  placeholder="Ej: cada 24 horas"
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div>
                <label className="label">Duracion dias *</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={item.duracion_dias}
                  onChange={(e) => setItem(i, "duracion_dias", e.target.value)}
                />
              </div>
              <div>
                <label className="label">Via administracion</label>
                <input
                  className="input"
                  value={item.via_administracion}
                  onChange={(e) => setItem(i, "via_administracion", e.target.value)}
                  placeholder="Ej: VO"
                />
              </div>
              <div>
                <label className="label">Horario</label>
                <input
                  className="input"
                  value={item.horario}
                  onChange={(e) => setItem(i, "horario", e.target.value)}
                  placeholder="Ej: noche"
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div>
                <label className="label">Fecha inicio</label>
                <input
                  className="input"
                  type="date"
                  value={item.fecha_inicio}
                  onChange={(e) => setItem(i, "fecha_inicio", e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="label">Instrucciones</label>
              <input
                className="input"
                value={item.instrucciones}
                onChange={(e) => setItem(i, "instrucciones", e.target.value)}
                placeholder="Tomar con agua"
              />
            </div>
          </div>
        ))}

        <div>
          <label className="label">Notas</label>
          <input
            className="input"
            value={f.notas}
            onChange={(e) => setField("notas", e.target.value)}
            placeholder="Indicaciones generales"
          />
        </div>

        <div className="actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={saving}
            onClick={() =>
              setF({
                consulta_id: latestConsultaId ? String(latestConsultaId) : consultaParam,
                paciente_id: initialPacienteId,
                notas: "",
                items: [emptyItem()],
              })
            }
          >
            Limpiar
          </button>
          <button className="btn" type="submit" disabled={saving || !canSave || loadingReceta}>
            {saving ? "Guardando..." : isEdit ? "Actualizar receta" : "Guardar receta"}
          </button>
        </div>
      </form>
    </div>
  );
}
