import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

function resolveLogoPath(): string {
  return `${import.meta.env.BASE_URL}logo.png`;
}

export default function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="brand">
          <img src={resolveLogoPath()} alt="Logo Melgar" className="brand-logo" />
          <div className="brand-copy">
            <strong>MelgarOS</strong>
            <span>Historia clinica digital</span>
          </div>
        </div>
      </div>

      <nav className="sidebar-nav">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `sidebar-link ${isActive ? "active" : ""}`
          }
          onClick={onNavigate}
        >
          Panel Clinico
        </NavLink>

        <NavLink
          to="/pacientes"
          className={({ isActive }) =>
            `sidebar-link ${isActive ? "active" : ""}`
          }
          onClick={onNavigate}
        >
          Pacientes
        </NavLink>

        <NavLink
          to="/consultas"
          className={({ isActive }) =>
            `sidebar-link ${isActive ? "active" : ""}`
          }
          onClick={onNavigate}
        >
          Consultas
        </NavLink>

        <NavLink
          to="/recetas"
          className={({ isActive }) =>
            `sidebar-link ${isActive ? "active" : ""}`
          }
          onClick={onNavigate}
        >
          Recetas
        </NavLink>

        <NavLink
          to="/informes"
          className={({ isActive }) =>
            `sidebar-link ${isActive ? "active" : ""}`
          }
          onClick={onNavigate}
        >
          Informes
        </NavLink>

        {user?.rol === "admin" ? (
          <NavLink
            to="/configuracion"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
            onClick={onNavigate}
          >
            Configuracion
          </NavLink>
        ) : null}
      </nav>

      <div className="sidebar-legal">
        Copyright SIE SOCRATEB - TUSOFTWAREOS, Todos los derechos reservados.
      </div>
    </aside>
  );
}
