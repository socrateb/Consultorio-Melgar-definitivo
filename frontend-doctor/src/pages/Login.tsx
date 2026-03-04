import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

function resolveBrandIconPath(): string {
  return `${import.meta.env.BASE_URL}logosocrateb.ico`;
}

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();

  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(usuario, password);
      nav("/", { replace: true });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesion");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-panel">
        <aside className="login-side">
          <div>
            <div className="login-brand-row">
              <img src={resolveBrandIconPath()} alt="Logo Socrateb" className="login-brand-icon" />
              <span className="login-brand-primary">MelgarOS</span>
            </div>
            <div className="h1" style={{ marginTop: 14 }}>
              Gestion medica con enfoque profesional
            </div>
            <p style={{ marginTop: 10, opacity: 0.9 }}>
              Accede al expediente digital del paciente, consultas y recetas con un flujo claro
              para el equipo clinico.
            </p>
          </div>

          <div className="login-kpi">
            <div>Control integral de pacientes</div>
            <div>Flujo rapido para consultas</div>
            <div>Recetas y seguimiento en un solo lugar</div>
          </div>
        </aside>

        <section className="login-form">
          <div>
            <h2>Iniciar sesion</h2>
            <p className="page-note">Ingresa tus credenciales para continuar.</p>
          </div>

          <form onSubmit={onSubmit} style={{ display: "grid", gap: 10 }}>
            <input
              placeholder="Usuario"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
            />
            <input
              placeholder="Contrasena"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />

            {error ? <div className="alert alert-danger">{error}</div> : null}

            <button disabled={loading} type="submit" className="btn">
              {loading ? "Entrando..." : "Entrar al sistema"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
