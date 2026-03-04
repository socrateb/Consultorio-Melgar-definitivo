import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { crearPaciente } from "../api/pacientes";
import { setPreferredPaciente } from "../utils/preferredPaciente";
import "../styles/paciente.css";

type FormState = {
  tipo_documento: string;
  numero_documento: string;
  nombres: string;
  apellidos: string;
  fecha_nacimiento: string; // YYYY-MM-DD
  sexo: string; // "", "M", "F", "O"
  telefono: string;
  email: string;
  direccion: string;
  contacto_emergencia_nombre: string;
  contacto_emergencia_tel: string;
  seguro: string;
  notas: string;
};

const initial: FormState = {
  tipo_documento: "C.I",
  numero_documento: "",
  nombres: "",
  apellidos: "",
  fecha_nacimiento: "",
  sexo: "",
  telefono: "",
  email: "",
  direccion: "",
  contacto_emergencia_nombre: "",
  contacto_emergencia_tel: "",
  seguro: "",
  notas: "",
};

function toNull(v: string): string | null {
  const s = v.trim();
  return s.length ? s : null;
}

function isEmailValid(email: string): boolean {
  const s = email.trim();
  if (!s) return true; // email opcional
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export default function PacienteForm() {
  const nav = useNavigate();
  const [f, setF] = useState<FormState>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  const canSave = useMemo(() => {
    const minOk =
      f.numero_documento.trim().length >= 3 &&
      f.nombres.trim().length >= 2 &&
      f.apellidos.trim().length >= 2;

    if (!minOk) return false;
    if (!isEmailValid(f.email)) return false;

    // Si hay fecha, debe ser YYYY-MM-DD (input type=date entrega ese formato)
    if (f.fecha_nacimiento.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(f.fecha_nacimiento.trim())) {
      return false;
    }

    return true;
  }, [f]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setF((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");

    if (!canSave) {
      setError(
        "Revisa el formulario: Documento, Nombres y Apellidos son obligatorios. Si hay email/fecha, deben ser válidos."
      );
      return;
    }

    setSaving(true);
    try {
      const pacienteId = await crearPaciente({
        tipo_documento: f.tipo_documento.trim(),
        numero_documento: f.numero_documento.trim(),
        nombres: f.nombres.trim(),
        apellidos: f.apellidos.trim(),
        fecha_nacimiento: f.fecha_nacimiento ? f.fecha_nacimiento : null,
        sexo: toNull(f.sexo),
        telefono: toNull(f.telefono),
        email: toNull(f.email),
        direccion: toNull(f.direccion),
        contacto_emergencia_nombre: toNull(f.contacto_emergencia_nombre),
        contacto_emergencia_tel: toNull(f.contacto_emergencia_tel),
        seguro: toNull(f.seguro),
        notas: toNull(f.notas),
      });

      setOkMsg("Paciente creado correctamente. Abriendo nueva consulta...");
      setPreferredPaciente({
        id: pacienteId,
        tipo_documento: f.tipo_documento.trim(),
        numero_documento: f.numero_documento.trim(),
        nombres: f.nombres.trim(),
        apellidos: f.apellidos.trim(),
      });
      setTimeout(() => nav(`/consultas/nueva?paciente_id=${pacienteId}`), 700);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "No se pudo crear el paciente");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Nuevo paciente</div>
          <div className="muted">Registro de datos principales</div>
        </div>

        <button className="btn btn-outline" onClick={() => nav("/pacientes")}>
          Volver
        </button>
      </div>

      <form className="card paciente-form" onSubmit={onSubmit}>
        {error ? <div className="alert alert-danger">{error}</div> : null}
        {okMsg ? <div className="alert alert-ok">{okMsg}</div> : null}

        <div className="form-grid-2">
          <div>
            <label className="label">Tipo documento</label>
            <select
              className="select"
              value={f.tipo_documento}
              onChange={(e) => set("tipo_documento", e.target.value)}
            >
              <option value="RUT">RUT</option>
              <option value="DNI">DNI</option>
              <option value="C.I">C.I</option>
              <option value="PASAPORTE">PASAPORTE</option>
              <option value="OTRO">OTRO</option>
            </select>
          </div>

          <div>
            <label className="label">Número documento *</label>
            <input
              className="input"
              value={f.numero_documento}
              onChange={(e) => set("numero_documento", e.target.value)}
              placeholder="Ej: 12.345.678-9"
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div>
            <label className="label">Nombres *</label>
            <input className="input" value={f.nombres} onChange={(e) => set("nombres", e.target.value)} />
          </div>

          <div>
            <label className="label">Apellidos *</label>
            <input className="input" value={f.apellidos} onChange={(e) => set("apellidos", e.target.value)} />
          </div>
        </div>

        <div className="form-grid-3">
          <div>
            <label className="label">Fecha nacimiento</label>
            <input
              className="input"
              type="date"
              value={f.fecha_nacimiento}
              onChange={(e) => set("fecha_nacimiento", e.target.value)}
            />
          </div>

          <div>
            <label className="label">Sexo</label>
            <select className="select" value={f.sexo} onChange={(e) => set("sexo", e.target.value)}>
              <option value="">(sin especificar)</option>
              <option value="M">Masculino</option>
              <option value="F">Femenino</option>
              <option value="O">Otro</option>
            </select>
          </div>

          <div>
            <label className="label">Teléfono</label>
            <input className="input" value={f.telefono} onChange={(e) => set("telefono", e.target.value)} />
          </div>
        </div>

        <div className="form-grid-2">
          <div>
            <label className="label">Email</label>
            <input className="input" value={f.email} onChange={(e) => set("email", e.target.value)} />
            {!isEmailValid(f.email) ? <div className="field-error">Email inválido</div> : null}
          </div>

          <div>
            <label className="label">Seguro</label>
            <input className="input" value={f.seguro} onChange={(e) => set("seguro", e.target.value)} />
          </div>
        </div>

        <div>
          <label className="label">Dirección</label>
          <input className="input" value={f.direccion} onChange={(e) => set("direccion", e.target.value)} />
        </div>

        <div className="form-grid-2">
          <div>
            <label className="label">Contacto emergencia (nombre)</label>
            <input
              className="input"
              value={f.contacto_emergencia_nombre}
              onChange={(e) => set("contacto_emergencia_nombre", e.target.value)}
            />
          </div>

          <div>
            <label className="label">Contacto emergencia (tel)</label>
            <input
              className="input"
              value={f.contacto_emergencia_tel}
              onChange={(e) => set("contacto_emergencia_tel", e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="label">Notas</label>
          <textarea
            className="textarea"
            value={f.notas}
            onChange={(e) => set("notas", e.target.value)}
            rows={4}
            placeholder="Alergias, antecedentes relevantes, observaciones..."
          />
        </div>

        <div className="actions">
          <button type="button" className="btn btn-outline" onClick={() => setF(initial)} disabled={saving}>
            Limpiar
          </button>
          <button type="submit" className="btn" disabled={saving || !canSave}>
            {saving ? "Guardando..." : "Guardar paciente"}
          </button>
        </div>
      </form>
    </div>
  );
  
}

