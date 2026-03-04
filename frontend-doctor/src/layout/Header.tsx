import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { flushSyncOutbox, getPendingSyncCount, syncEvents } from "../sync/outbox";

export default function Header({
  mobileExpanded,
  onToggleMobileMenu,
}: {
  mobileExpanded?: boolean;
  onToggleMobileMenu?: () => void;
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [pendingSync, setPendingSync] = useState(() => getPendingSyncCount());
  const [online, setOnline] = useState(() => navigator.onLine);

  const section =
    location.pathname === "/"
      ? "Panel Clinico"
      : location.pathname.startsWith("/pacientes")
        ? "Pacientes"
        : location.pathname.startsWith("/consultas")
          ? "Consultas"
          : location.pathname.startsWith("/recetas")
            ? "Recetas"
            : location.pathname.startsWith("/informes")
              ? "Informes"
            : location.pathname.startsWith("/configuracion")
              ? "Configuracion"
            : "Sistema";

  const today = new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date());

  useEffect(() => {
    const onSyncChange = (event: Event) => {
      const custom = event as CustomEvent<{ pending?: number }>;
      setPendingSync(Number(custom.detail?.pending || 0));
    };
    window.addEventListener(syncEvents.OUTBOX_EVENT, onSyncChange);
    const onOnline = () => setOnline(navigator.onLine);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOnline);

    // Si hay token activo, intenta sincronizar al entrar a una vista.
    void flushSyncOutbox();

    return () => {
      window.removeEventListener(syncEvents.OUTBOX_EVENT, onSyncChange);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOnline);
    };
  }, []);

  return (
    <header className={`header ${mobileExpanded ? "mobile-expanded" : "mobile-collapsed"}`}>
      <div className="header-mobile-row">
        <button
          type="button"
          className="menu-toggle"
          aria-label="Abrir o cerrar menu"
          aria-expanded={Boolean(mobileExpanded)}
          onClick={onToggleMobileMenu}
        >
          <span />
          <span />
          <span />
        </button>
        <div className="header-mobile-title">{section}</div>
        <button type="button" className="btn btn-outline header-mobile-logout" onClick={logout}>
          Cerrar sesion
        </button>
      </div>
      <div className="header-left">
        <div className="header-title">{section}</div>
        <div className="header-meta">
          {today} | {user?.nombre_completo} ({user?.rol})
        </div>
        <div className="header-sync">
          {!online
            ? "Sin internet (modo local)"
            : pendingSync > 0
              ? `Sincronizacion pendiente: ${pendingSync}`
              : "Sincronizacion al dia"}
        </div>
      </div>

      <button className="btn btn-outline header-logout" onClick={logout}>
        Cerrar sesion
      </button>
    </header>
  );
}
