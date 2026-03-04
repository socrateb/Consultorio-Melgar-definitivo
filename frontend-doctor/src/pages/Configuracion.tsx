import { useCallback, useEffect, useMemo, useState } from "react";
import {
  actualizarUsuario,
  crearUsuario,
  eliminarUsuario,
  listarUsuarios,
  type Usuario,
} from "../api/usuarios";

type Rol = "admin" | "doctor" | "asistente" | "solo_lectura";

type UsuarioForm = {
  usuario: string;
  nombre_completo: string;
  password: string;
  rol: Rol;
  activo: boolean;
};

type EditUsuarioForm = {
  usuario: string;
  nombre_completo: string;
  password: string;
  rol: Rol;
  activo: boolean;
};

const initialForm: UsuarioForm = {
  usuario: "",
  nombre_completo: "",
  password: "",
  rol: "doctor",
  activo: true,
};

const initialEditForm: EditUsuarioForm = {
  usuario: "",
  nombre_completo: "",
  password: "",
  rol: "doctor",
  activo: true,
};

function formatDate(value?: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}

export default function Configuracion() {
  const [tab, setTab] = useState<"usuarios">("usuarios");
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [loadingUsuarios, setLoadingUsuarios] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [form, setForm] = useState<UsuarioForm>(initialForm);
  const [editForm, setEditForm] = useState<EditUsuarioForm>(initialEditForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  const canSave = useMemo(
    () =>
      form.usuario.trim().length >= 3 &&
      form.nombre_completo.trim().length >= 3 &&
      form.password.length >= 8,
    [form]
  );

  const canSaveEdit = useMemo(() => {
    if (editingId === null) return false;
    const passOk = editForm.password.length === 0 || editForm.password.length >= 8;
    return (
      editForm.usuario.trim().length >= 3 &&
      editForm.nombre_completo.trim().length >= 3 &&
      passOk
    );
  }, [editForm, editingId]);

  const loadUsuarios = useCallback(async () => {
    setLoadingUsuarios(true);
    setError("");
    try {
      const data = await listarUsuarios();
      setUsuarios(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo cargar usuarios");
    } finally {
      setLoadingUsuarios(false);
    }
  }, []);

  useEffect(() => {
    void loadUsuarios();
  }, [loadUsuarios]);

  function setField<K extends keyof UsuarioForm>(key: K, value: UsuarioForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function setEditField<K extends keyof EditUsuarioForm>(key: K, value: EditUsuarioForm[K]) {
    setEditForm((prev) => ({ ...prev, [key]: value }));
  }

  function onStartEdit(user: Usuario) {
    setError("");
    setOkMsg("");
    setEditingId(user.id);
    setEditForm({
      usuario: user.usuario,
      nombre_completo: user.nombre_completo,
      password: "",
      rol: user.rol,
      activo: Number(user.activo) > 0,
    });
  }

  function onCancelEdit() {
    setEditingId(null);
    setEditForm(initialEditForm);
    setSavingEdit(false);
  }

  async function onCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");

    if (!canSave) {
      setError("Completa usuario, nombre y password (minimo 8 caracteres).");
      return;
    }

    setSaving(true);
    try {
      await crearUsuario({
        usuario: form.usuario.trim(),
        nombre_completo: form.nombre_completo.trim(),
        password: form.password,
        rol: form.rol,
        activo: form.activo,
      });
      setOkMsg("Usuario creado correctamente.");
      setForm(initialForm);
      await loadUsuarios();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo crear usuario");
    } finally {
      setSaving(false);
    }
  }

  async function onUpdateUser(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");

    if (editingId === null) {
      setError("Selecciona un usuario para editar.");
      return;
    }

    if (!canSaveEdit) {
      setError("Completa usuario y nombre. Si cambias password debe tener minimo 8 caracteres.");
      return;
    }

    setSavingEdit(true);
    try {
      await actualizarUsuario(editingId, {
        usuario: editForm.usuario.trim(),
        nombre_completo: editForm.nombre_completo.trim(),
        rol: editForm.rol,
        activo: editForm.activo,
        password: editForm.password.trim() || undefined,
      });
      setOkMsg("Usuario actualizado correctamente.");
      onCancelEdit();
      await loadUsuarios();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar usuario");
    } finally {
      setSavingEdit(false);
    }
  }

  async function onDeleteUser(user: Usuario) {
    setError("");
    setOkMsg("");

    const confirmed = window.confirm(
      `Se eliminara el usuario "${user.usuario}". Esta accion no se puede deshacer. Continuar?`
    );
    if (!confirmed) return;

    setDeletingId(user.id);
    try {
      await eliminarUsuario(user.id);
      if (editingId === user.id) {
        onCancelEdit();
      }
      setOkMsg("Usuario eliminado correctamente.");
      await loadUsuarios();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar usuario");
    } finally {
      setDeletingId((current) => (current === user.id ? null : current));
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Configuracion</div>
          <div className="muted">Modulo exclusivo para administradores.</div>
        </div>
      </div>

      <div className="config-shell">
        <aside className="card config-menu">
          <button
            className={`config-menu-item ${tab === "usuarios" ? "active" : ""}`}
            onClick={() => setTab("usuarios")}
            type="button"
          >
            Usuarios
          </button>
        </aside>

        <section className="config-content">
          {tab === "usuarios" ? (
            <>
              <form className="card paciente-form" onSubmit={onCreateUser}>
                <div className="h2">Crear usuario</div>
                <div className="page-note">Define acceso al sistema por rol.</div>
                {error ? <div className="alert alert-danger">{error}</div> : null}
                {okMsg ? <div className="alert alert-ok">{okMsg}</div> : null}

                <div className="form-grid-3">
                  <div>
                    <label className="label">Usuario *</label>
                    <input
                      className="input"
                      value={form.usuario}
                      onChange={(e) => setField("usuario", e.target.value)}
                      placeholder="Ej: admin_clinica"
                    />
                  </div>
                  <div>
                    <label className="label">Nombre completo *</label>
                    <input
                      className="input"
                      value={form.nombre_completo}
                      onChange={(e) => setField("nombre_completo", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">Password *</label>
                    <input
                      className="input"
                      type="password"
                      value={form.password}
                      onChange={(e) => setField("password", e.target.value)}
                      placeholder="Minimo 8 caracteres"
                    />
                  </div>
                </div>

                <div className="form-grid-3">
                  <div>
                    <label className="label">Rol *</label>
                    <select
                      className="select"
                      value={form.rol}
                      onChange={(e) => setField("rol", e.target.value as Rol)}
                    >
                      <option value="admin">Administrador</option>
                      <option value="doctor">Doctor</option>
                      <option value="asistente">Asistente</option>
                      <option value="solo_lectura">Solo lectura</option>
                    </select>
                  </div>

                  <div>
                    <label className="label">Estado</label>
                    <select
                      className="select"
                      value={form.activo ? "1" : "0"}
                      onChange={(e) => setField("activo", e.target.value === "1")}
                    >
                      <option value="1">Activo</option>
                      <option value="0">Inactivo</option>
                    </select>
                  </div>
                </div>

                <div className="actions-row">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setForm(initialForm)}
                    disabled={saving}
                  >
                    Limpiar
                  </button>
                  <button className="btn" type="submit" disabled={saving || !canSave}>
                    {saving ? "Guardando..." : "Crear usuario"}
                  </button>
                </div>
              </form>

              <div className="card" style={{ padding: 14 }}>
                <div className="actions-row" style={{ justifyContent: "space-between" }}>
                  <div className="h2">Usuarios registrados</div>
                  <button className="btn btn-outline" onClick={() => void loadUsuarios()} disabled={loadingUsuarios}>
                    Recargar
                  </button>
                </div>
                <div className="divider" />

                {loadingUsuarios ? (
                  <div className="muted">Cargando usuarios...</div>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Usuario</th>
                          <th>Nombre</th>
                          <th>Rol</th>
                          <th>Estado</th>
                          <th>Ultimo login</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {usuarios.map((u) => (
                          <tr key={u.id}>
                            <td>{u.usuario}</td>
                            <td>{u.nombre_completo}</td>
                            <td>{u.rol}</td>
                            <td>{Number(u.activo) ? "Activo" : "Inactivo"}</td>
                            <td>{formatDate(u.ultimo_login)}</td>
                            <td>
                              <div className="actions-row">
                                <button
                                  type="button"
                                  className="btn btn-outline"
                                  onClick={() => onStartEdit(u)}
                                  disabled={savingEdit || deletingId === u.id}
                                >
                                  {editingId === u.id ? "Editando..." : "Editar"}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-danger-outline"
                                  onClick={() => void onDeleteUser(u)}
                                  disabled={deletingId === u.id || savingEdit}
                                >
                                  {deletingId === u.id ? "Eliminando..." : "Eliminar"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {!usuarios.length ? (
                          <tr>
                            <td colSpan={6}>
                              <span className="muted">No hay usuarios para mostrar.</span>
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                )}

                {editingId !== null ? (
                  <form className="card paciente-form" style={{ marginTop: 14 }} onSubmit={onUpdateUser}>
                    <div className="h2">Editar usuario</div>
                    <div className="page-note">Puedes cambiar datos de acceso y estado del usuario.</div>

                    <div className="form-grid-3">
                      <div>
                        <label className="label">Usuario *</label>
                        <input
                          className="input"
                          value={editForm.usuario}
                          onChange={(e) => setEditField("usuario", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="label">Nombre completo *</label>
                        <input
                          className="input"
                          value={editForm.nombre_completo}
                          onChange={(e) => setEditField("nombre_completo", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="label">Password nueva</label>
                        <input
                          className="input"
                          type="password"
                          value={editForm.password}
                          onChange={(e) => setEditField("password", e.target.value)}
                          placeholder="Opcional (minimo 8)"
                        />
                      </div>
                    </div>

                    <div className="form-grid-3">
                      <div>
                        <label className="label">Rol *</label>
                        <select
                          className="select"
                          value={editForm.rol}
                          onChange={(e) => setEditField("rol", e.target.value as Rol)}
                        >
                          <option value="admin">Administrador</option>
                          <option value="doctor">Doctor</option>
                          <option value="asistente">Asistente</option>
                          <option value="solo_lectura">Solo lectura</option>
                        </select>
                      </div>

                      <div>
                        <label className="label">Estado</label>
                        <select
                          className="select"
                          value={editForm.activo ? "1" : "0"}
                          onChange={(e) => setEditField("activo", e.target.value === "1")}
                        >
                          <option value="1">Activo</option>
                          <option value="0">Inactivo</option>
                        </select>
                      </div>
                    </div>

                    <div className="actions-row">
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={onCancelEdit}
                        disabled={savingEdit}
                      >
                        Cancelar
                      </button>
                      <button className="btn" type="submit" disabled={savingEdit || !canSaveEdit}>
                        {savingEdit ? "Guardando..." : "Guardar cambios"}
                      </button>
                    </div>
                  </form>
                ) : null}
              </div>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
