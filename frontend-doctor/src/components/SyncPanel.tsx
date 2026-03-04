import { useEffect, useState } from "react";
import {
  clearSyncOutbox,
  flushSyncOutbox,
  getSyncStatusSnapshot,
  isPullSyncEnabled,
  pullSyncFromRemote,
  syncEvents,
  type SyncStatusSnapshot,
} from "../sync/outbox";

function fmtDate(value: string | null): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}

export default function SyncPanel() {
  const [status, setStatus] = useState<SyncStatusSnapshot>(() => getSyncStatusSnapshot());
  const [syncing, setSyncing] = useState(false);
  const pullEnabled = isPullSyncEnabled();

  useEffect(() => {
    const onSyncChange = (event: Event) => {
      const custom = event as CustomEvent<SyncStatusSnapshot>;
      if (custom.detail) {
        setStatus(custom.detail);
      } else {
        setStatus(getSyncStatusSnapshot());
      }
    };

    const onOnlineChange = () => {
      setStatus(getSyncStatusSnapshot());
    };

    window.addEventListener(syncEvents.OUTBOX_EVENT, onSyncChange);
    window.addEventListener("online", onOnlineChange);
    window.addEventListener("offline", onOnlineChange);

    return () => {
      window.removeEventListener(syncEvents.OUTBOX_EVENT, onSyncChange);
      window.removeEventListener("online", onOnlineChange);
      window.removeEventListener("offline", onOnlineChange);
    };
  }, []);

  async function onSyncNow() {
    setSyncing(true);
    try {
      await flushSyncOutbox();
      if (pullEnabled) {
        await pullSyncFromRemote();
      }
      setStatus(getSyncStatusSnapshot());
    } finally {
      setSyncing(false);
    }
  }

  function onClearQueue() {
    if (!window.confirm("Deseas limpiar la cola pendiente de sincronizacion?")) return;
    clearSyncOutbox();
    setStatus(getSyncStatusSnapshot());
  }

  return (
    <article className="card sync-panel">
      <div className="sync-panel-head">
        <div className="h2">Sincronizacion</div>
        <span className="badge">{status.online ? "En linea" : "Sin internet"}</span>
      </div>

      <div className="sync-grid">
        <div>
          <div className="muted">Pendientes</div>
          <strong>{status.pending}</strong>
        </div>
        <div>
          <div className="muted">Descartados</div>
          <strong>{status.droppedJobs}</strong>
        </div>
      </div>

      <div className="divider" />

      <div className="sync-lines">
        <div className="muted">Push intento: {fmtDate(status.lastAttemptAt)}</div>
        <div className="muted">Push exito: {fmtDate(status.lastSuccessAt)}</div>
        {pullEnabled ? <div className="muted">Pull intento: {fmtDate(status.lastPullAttemptAt)}</div> : null}
        {pullEnabled ? <div className="muted">Pull exito: {fmtDate(status.lastPullSuccessAt)}</div> : null}
        {!pullEnabled ? <div className="page-note">Modo sync: solo subida (local a hosting).</div> : null}
        {status.lastError ? <div className="alert alert-danger">{status.lastError}</div> : null}
        {pullEnabled && status.lastPullError ? <div className="alert alert-danger">{status.lastPullError}</div> : null}
        {!status.enabled ? (
          <div className="page-note">
            Sync remoto desactivado en este entorno. Define `VITE_SYNC_REMOTE_API_URL` para habilitarlo.
          </div>
        ) : null}
      </div>

      <div className="actions-row">
        <button className="btn btn-outline" type="button" onClick={() => void onSyncNow()} disabled={syncing}>
          {syncing ? "Sincronizando..." : "Sincronizar ahora"}
        </button>
        <button className="btn btn-outline" type="button" onClick={onClearQueue} disabled={status.pending === 0}>
          Limpiar cola
        </button>
      </div>
    </article>
  );
}
