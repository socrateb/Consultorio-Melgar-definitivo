import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { crearConsulta } from "../api/consultas";
import { listarPacientesPorBusqueda, obtenerPaciente, obtenerUltimoPaciente } from "../api/pacientes";
import type { Paciente } from "../api/pacientes";
import { getPreferredPacienteId, setPreferredPaciente } from "../utils/preferredPaciente";
import "../styles/paciente.css";

type FormState = {
  paciente_id: string;
  fecha_consulta: string;
  motivo: string;
  anamnesis: string;
  examen_fisico: string;
  evaluacion: string;
  plan: string;
  presion_arterial: string;
  frecuencia_cardiaca: string;
  peso_kg: string;
  estatura_m: string;
};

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

function toSqlDateTime(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export default function ConsultaForm() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const pacienteParam = params.get("paciente_id") || "";

  const [f, setF] = useState<FormState>({
    paciente_id: pacienteParam,
    fecha_consulta: "",
    motivo: "",
    anamnesis: "",
    examen_fisico: "",
    evaluacion: "",
    plan: "",
    presion_arterial: "",
    frecuencia_cardiaca: "",
    peso_kg: "",
    estatura_m: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [qPaciente, setQPaciente] = useState("");
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [buscandoPacientes, setBuscandoPacientes] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState("");
  const [cargandoSugerido, setCargandoSugerido] = useState(false);

  const pacienteId = useMemo(() => {
    const n = Number(f.paciente_id);
    return Number.isInteger(n) && n > 0 ? n : null;
  }, [f.paciente_id]);

  const canSave = useMemo(() => !!pacienteId, [pacienteId]);

  useEffect(() => {
    let mounted = true;

    function aplicarPacienteInicial(p: Paciente) {
      const nombre = `${p.nombres || ""} ${p.apellidos || ""}`.trim();
      const documento = `${p.tipo_documento || ""} ${p.numero_documento || ""}`.trim();
      const sugerencia = documento ? `${nombre} - ${documento}` : nombre || p.numero_documento || `Paciente #${p.id}`;
      setQPaciente(sugerencia);
      setPacientes([p]);
      setF((prev) => ({ ...prev, paciente_id: String(p.id) }));
      setErrorBusqueda("");
      setPreferredPaciente(p);
    }

    async function cargarPacienteInicialSugerido() {
      setCargandoSugerido(true);
      try {
        const fromParam = Number(pacienteParam);
        if (Number.isInteger(fromParam) && fromParam > 0) {
          try {
            const data = await obtenerPaciente(fromParam);
            if (!mounted) return;
            aplicarPacienteInicial(data.paciente);
            return;
          } catch {
            if (!mounted) return;
            setF((prev) => ({ ...prev, paciente_id: String(fromParam) }));
            setPreferredPaciente({ id: fromParam });
            return;
          }
        }

        const preferredId = getPreferredPacienteId();
        if (preferredId) {
          try {
            const data = await obtenerPaciente(preferredId);
            if (!mounted) return;
            aplicarPacienteInicial(data.paciente);
            return;
          } catch {
            // fallback a ultimo paciente
          }
        }

        const ultimo = await obtenerUltimoPaciente();
        if (!mounted || !ultimo) return;
        aplicarPacienteInicial(ultimo);
      } catch {
        // Si falla sugerencia, dejamos el formulario utilizable sin bloquear.
      } finally {
        if (mounted) {
          setCargandoSugerido(false);
        }
      }
    }

    void cargarPacienteInicialSugerido();

    return () => {
      mounted = false;
    };
  }, [pacienteParam]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setF((prev) => ({ ...prev, [key]: value }));
  }

  async function buscarPacientes() {
    const q = qPaciente.trim();
    if (!q) {
      setErrorBusqueda("Ingresa nombre, apellido o documento para buscar.");
      setPacientes([]);
      return;
    }
    setBuscandoPacientes(true);
    setErrorBusqueda("");
    try {
      const data = await listarPacientesPorBusqueda(q);
      setPacientes(data);
      if (!data.length) {
        setErrorBusqueda("No se encontraron pacientes con esa busqueda.");
        return;
      }
      if (data.length === 1) {
        seleccionarPaciente(data[0]);
      }
    } catch (err: unknown) {
      setErrorBusqueda(err instanceof Error ? err.message : "No se pudo buscar pacientes");
    } finally {
      setBuscandoPacientes(false);
    }
  }

  function seleccionarPaciente(p: Paciente) {
    set("paciente_id", String(p.id));
    setPreferredPaciente(p);
    setErrorBusqueda("");
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");

    if (!pacienteId) {
      setError("paciente_id es obligatorio y debe ser un numero entero positivo.");
      return;
    }

    if (f.fecha_consulta && !toSqlDateTime(f.fecha_consulta)) {
      setError("fecha_consulta invalida.");
      return;
    }

    setSaving(true);
    try {
      const consultaId = await crearConsulta({
        paciente_id: pacienteId,
        fecha_consulta: toSqlDateTime(f.fecha_consulta),
        motivo: toNullableText(f.motivo),
        anamnesis: toNullableText(f.anamnesis),
        examen_fisico: toNullableText(f.examen_fisico),
        evaluacion: toNullableText(f.evaluacion),
        plan: toNullableText(f.plan),
        presion_arterial: toNullableText(f.presion_arterial),
        frecuencia_cardiaca: toNullableNumber(f.frecuencia_cardiaca),
        peso_kg: toNullableNumber(f.peso_kg),
        estatura_m: toNullableNumber(f.estatura_m),
      });
      setPreferredPaciente({ id: pacienteId });

      const crearRecetaAhora = window.confirm(
        "Consulta creada correctamente.\n\nDeseas registrar una receta ahora?"
      );

      if (crearRecetaAhora) {
        nav(`/recetas/nueva?paciente_id=${pacienteId}&consulta_id=${consultaId}`);
        return;
      }

      setOkMsg("Consulta creada correctamente. Redirigiendo al historial...");
      setTimeout(() => nav(`/consultas?paciente_id=${pacienteId}`), 650);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo crear la consulta");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Nueva consulta</div>
          <div className="muted">Registro clinico por paciente.</div>
        </div>

        <div className="actions-row">
          {pacienteId ? (
            <Link className="btn btn-outline" to={`/consultas?paciente_id=${pacienteId}`}>
              Ver historial
            </Link>
          ) : null}
          <button className="btn btn-outline" onClick={() => nav(-1)}>
            Volver
          </button>
        </div>
      </div>

      <form className="card paciente-form" onSubmit={onSubmit}>
        {error ? <div className="alert alert-danger">{error}</div> : null}
        {okMsg ? <div className="alert alert-ok">{okMsg}</div> : null}

        <div style={{ display: "grid", gap: 10 }}>
          <label className="label">Buscar paciente por nombre o documento</label>
          <div className="actions-row">
            <input
              className="input"
              value={qPaciente}
              onChange={(e) => setQPaciente(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void buscarPacientes();
                }
              }}
              placeholder="Ej: Perez, Juan, 12345678"
            />
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => void buscarPacientes()}
              disabled={buscandoPacientes}
            >
              {buscandoPacientes ? "Buscando..." : "Buscar paciente"}
            </button>
          </div>

          {cargandoSugerido ? (
            <div className="muted">Cargando sugerencia (ultimo paciente ingresado)...</div>
          ) : null}

          {errorBusqueda ? <div className="alert alert-danger">{errorBusqueda}</div> : null}

          {pacientes.length > 0 ? (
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
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => seleccionarPaciente(p)}
                        >
                          Seleccionar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        <div className="form-grid-3">
          <div>
            <label className="label">Paciente ID *</label>
            <input
              className="input"
              inputMode="numeric"
              value={f.paciente_id}
              onChange={(e) => set("paciente_id", e.target.value)}
              placeholder="Ej: 12"
            />
          </div>

          <div>
            <label className="label">Fecha y hora</label>
            <input
              className="input"
              type="datetime-local"
              value={f.fecha_consulta}
              onChange={(e) => set("fecha_consulta", e.target.value)}
            />
          </div>

          <div>
            <label className="label">Presion arterial</label>
            <input
              className="input"
              value={f.presion_arterial}
              onChange={(e) => set("presion_arterial", e.target.value)}
              placeholder="Ej: 120/80"
            />
          </div>
        </div>

        <div>
          <label className="label">Motivo</label>
          <input
            className="input"
            value={f.motivo}
            onChange={(e) => set("motivo", e.target.value)}
            placeholder="Motivo principal de consulta"
          />
        </div>

        <div className="form-grid-3">
          <div>
            <label className="label">Frecuencia cardiaca</label>
            <input
              className="input"
              type="number"
              min={0}
              value={f.frecuencia_cardiaca}
              onChange={(e) => set("frecuencia_cardiaca", e.target.value)}
            />
          </div>

          <div>
            <label className="label">Peso (kg)</label>
            <input
              className="input"
              type="number"
              step="0.01"
              min={0}
              value={f.peso_kg}
              onChange={(e) => set("peso_kg", e.target.value)}
            />
          </div>

          <div>
            <label className="label">Estatura (m)</label>
            <input
              className="input"
              type="number"
              step="0.01"
              min={0}
              value={f.estatura_m}
              onChange={(e) => set("estatura_m", e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="label">Anamnesis</label>
          <textarea
            className="textarea"
            rows={4}
            value={f.anamnesis}
            onChange={(e) => set("anamnesis", e.target.value)}
          />
        </div>

        <div>
          <label className="label">Examen fisico</label>
          <textarea
            className="textarea"
            rows={4}
            value={f.examen_fisico}
            onChange={(e) => set("examen_fisico", e.target.value)}
          />
        </div>

        <div>
          <label className="label">Evaluacion</label>
          <textarea
            className="textarea"
            rows={4}
            value={f.evaluacion}
            onChange={(e) => set("evaluacion", e.target.value)}
          />
        </div>

        <div>
          <label className="label">Plan</label>
          <textarea
            className="textarea"
            rows={4}
            value={f.plan}
            onChange={(e) => set("plan", e.target.value)}
          />
        </div>

        <div className="actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() =>
              setF({
                paciente_id: pacienteParam,
                fecha_consulta: "",
                motivo: "",
                anamnesis: "",
                examen_fisico: "",
                evaluacion: "",
                plan: "",
                presion_arterial: "",
                frecuencia_cardiaca: "",
                peso_kg: "",
                estatura_m: "",
              })
            }
            disabled={saving}
          >
            Limpiar
          </button>
          <button className="btn" type="submit" disabled={saving || !canSave}>
            {saving ? "Guardando..." : "Guardar consulta"}
          </button>
        </div>
      </form>
    </div>
  );
}
