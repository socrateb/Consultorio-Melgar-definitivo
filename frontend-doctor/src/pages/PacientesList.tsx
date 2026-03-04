import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listarPacientesPorBusqueda } from "../api/pacientes";
import type { Paciente } from "../api/pacientes";
import { subscribeRealtime } from "../realtime/ws";

export default function PacientesList() {
  const [items, setItems] = useState<Paciente[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [q, setQ] = useState<string>("");
  const [error, setError] = useState<string>("");

  const load = useCallback(async (search = "") => {
    setLoading(true);
    setError("");
    try {
      const data = await listarPacientesPorBusqueda(search);
      setItems(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error cargando pacientes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      load(q);
    }, 250);
    return () => clearTimeout(t);
  }, [load, q]);

  useEffect(() => {
    return subscribeRealtime((event) => {
      if (event.type === "paciente.created" || event.type === "paciente.updated") {
        void load(q);
      }
    });
  }, [load, q]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Pacientes</div>
          <div className="muted">Directorio clinico y busqueda por documento.</div>
        </div>

        <div className="actions-row">
          <button className="btn btn-outline" onClick={() => load(q)} disabled={loading}>
            Recargar
          </button>
          <Link className="btn" to="/pacientes/nuevo">
            Nuevo paciente
          </Link>
        </div>
      </div>

      <div className="card" style={{ padding: 14, display: "grid", gap: 10 }}>
        <input
          placeholder="Buscar por nombre o documento..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />

        {error ? <div className="alert alert-danger">{error}</div> : null}

        {loading ? (
          <div className="muted">Cargando pacientes...</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Paciente</th>
                  <th>Documento</th>
                  <th>Telefono</th>
                  <th>Acciones</th>
                </tr>
              </thead>

              <tbody>
                {items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ fontWeight: 800 }}>
                        {p.nombres} {p.apellidos}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        ID: {p.id}
                      </div>
                    </td>

                    <td>
                      {p.tipo_documento} {p.numero_documento}
                    </td>

                    <td>{p.telefono || "-"}</td>

                    <td>
                      <Link className="btn btn-outline" to={`/pacientes/${p.id}`}>
                        Ver ficha
                      </Link>
                    </td>
                  </tr>
                ))}

                {items.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <span className="muted">No hay pacientes para mostrar.</span>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
