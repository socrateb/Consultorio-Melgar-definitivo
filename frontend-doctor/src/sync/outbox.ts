import { apiFetch, getToken } from "../api/http";

type SyncMethod = "POST" | "PUT" | "PATCH" | "DELETE";

type SyncJob = {
  id: string;
  path: string;
  method: SyncMethod;
  body?: unknown;
  createdAt: string;
  retries: number;
  lastError?: string;
};

type EnqueueInput = {
  path: string;
  method: SyncMethod;
  body?: unknown;
};

type SyncMeta = {
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  droppedJobs: number;
  lastPullAttemptAt: string | null;
  lastPullSuccessAt: string | null;
  lastPullError: string | null;
};

export type SyncStatusSnapshot = {
  enabled: boolean;
  online: boolean;
  pending: number;
  droppedJobs: number;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  lastPullAttemptAt: string | null;
  lastPullSuccessAt: string | null;
  lastPullError: string | null;
  remoteBaseUrl: string;
};

const OUTBOX_KEY = "melgar_sync_outbox_v1";
const META_KEY = "melgar_sync_meta_v1";
const OUTBOX_EVENT = "melgar:sync-outbox";
const MAX_RETRIES = 20;

const EMPTY_META: SyncMeta = {
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
  droppedJobs: 0,
  lastPullAttemptAt: null,
  lastPullSuccessAt: null,
  lastPullError: null,
};

let flushRunning = false;
let pullRunning = false;
let workerStarted = false;
let intervalId: number | null = null;

type SyncMode = "push_only" | "bidirectional";

function nowIso(): string {
  return new Date().toISOString();
}

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function getRemoteBaseUrl(): string {
  const raw = (import.meta.env.VITE_SYNC_REMOTE_API_URL as string | undefined)?.trim() || "";
  return normalizeBaseUrl(raw);
}

function isLocalRuntime(): boolean {
  return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
}

function isSyncEnabled(): boolean {
  return isLocalRuntime() && getRemoteBaseUrl() !== "";
}

function getSyncMode(): SyncMode {
  const raw = ((import.meta.env.VITE_SYNC_MODE as string | undefined) || "")
    .trim()
    .toLowerCase();
  return raw === "bidirectional" ? "bidirectional" : "push_only";
}

export function isPullSyncEnabled(): boolean {
  return getSyncMode() === "bidirectional";
}

function readOutbox(): SyncJob[] {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SyncJob[]) : [];
  } catch {
    return [];
  }
}

function readMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return { ...EMPTY_META };
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      lastAttemptAt: parsed?.lastAttemptAt || null,
      lastSuccessAt: parsed?.lastSuccessAt || null,
      lastError: parsed?.lastError || null,
      droppedJobs: Number(parsed?.droppedJobs || 0),
      lastPullAttemptAt: parsed?.lastPullAttemptAt || null,
      lastPullSuccessAt: parsed?.lastPullSuccessAt || null,
      lastPullError: parsed?.lastPullError || null,
    };
  } catch {
    return { ...EMPTY_META };
  }
}

function buildSnapshot(pending: number, meta: SyncMeta): SyncStatusSnapshot {
  const pullEnabled = isPullSyncEnabled();
  return {
    enabled: isSyncEnabled(),
    online: navigator.onLine,
    pending,
    droppedJobs: meta.droppedJobs,
    lastAttemptAt: meta.lastAttemptAt,
    lastSuccessAt: meta.lastSuccessAt,
    lastError: meta.lastError,
    lastPullAttemptAt: pullEnabled ? meta.lastPullAttemptAt : null,
    lastPullSuccessAt: pullEnabled ? meta.lastPullSuccessAt : null,
    lastPullError: pullEnabled ? meta.lastPullError : null,
    remoteBaseUrl: getRemoteBaseUrl(),
  };
}

function emitState(pending: number, meta: SyncMeta): void {
  window.dispatchEvent(
    new CustomEvent(OUTBOX_EVENT, {
      detail: buildSnapshot(pending, meta),
    })
  );
}

function writeOutbox(items: SyncJob[]): void {
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(items));
  emitState(items.length, readMeta());
}

function writeMeta(meta: SyncMeta): void {
  localStorage.setItem(META_KEY, JSON.stringify(meta));
  emitState(readOutbox().length, meta);
}

function headersWithAuth(): Record<string, string> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function parseJwtExp(token: string): number | null {
  const parts = token.split(".");
  if (parts.length < 2) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    const payload = JSON.parse(json) as { exp?: unknown };
    const exp = Number(payload?.exp);
    return Number.isFinite(exp) ? exp : null;
  } catch {
    return null;
  }
}

function isTokenExpired(token: string): boolean {
  const exp = parseJwtExp(token);
  if (!exp) return false;
  // margen para evitar peticiones justo en el borde de expiracion
  return Date.now() >= exp * 1000 - 10_000;
}

async function sendJob(baseUrl: string, job: SyncJob): Promise<{ ok: boolean; error?: string; status: number }> {
  try {
    const response = await fetch(`${baseUrl}${job.path}`, {
      method: job.method,
      headers: headersWithAuth(),
      body: job.body === undefined ? undefined : JSON.stringify(job.body),
    });

    if (response.ok) {
      return { ok: true, status: response.status };
    }

    const contentType = response.headers.get("content-type") || "";
    const text = await response.text();
    let error = text || `HTTP ${response.status}`;
    if (contentType.includes("application/json")) {
      try {
        const parsed = JSON.parse(text);
        error = parsed?.error || parsed?.message || error;
      } catch {
        // noop
      }
    }
    return { ok: false, status: response.status, error };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Error de red",
    };
  }
}

function isAuthLikeError(status: number, error?: string): boolean {
  if (status === 401 || status === 403) return true;
  const msg = (error || "").toLowerCase();
  return msg.includes("sin token") || msg.includes("token invalido") || msg.includes("unauthorized");
}

export function getPendingSyncCount(): number {
  return readOutbox().length;
}

export function getSyncStatusSnapshot(): SyncStatusSnapshot {
  return buildSnapshot(readOutbox().length, readMeta());
}

export function clearSyncOutbox(): void {
  writeOutbox([]);
}

export async function flushSyncOutbox(): Promise<void> {
  if (!isSyncEnabled()) return;
  if (flushRunning) return;

  const baseUrl = getRemoteBaseUrl();
  if (!baseUrl) return;
  const token = getToken();
  if (!token) return;
  if (isTokenExpired(token)) {
    return;
  }

  flushRunning = true;
  const meta = readMeta();
  meta.lastAttemptAt = nowIso();

  try {
    const queue = readOutbox();
    if (!queue.length) {
      meta.lastError = null;
      writeMeta(meta);
      return;
    }

    const remaining: SyncJob[] = [];
    let dropped = 0;
    let lastFailure: string | null = null;
    let successCount = 0;

    for (let i = 0; i < queue.length; i += 1) {
      const job = queue[i];
      const result = await sendJob(baseUrl, job);

      if (result.ok) {
        successCount += 1;
        continue;
      }

      lastFailure = result.error || `HTTP ${result.status}`;
      if (isAuthLikeError(result.status, result.error)) {
        // No descartar por auth: conservar cola para reintentar cuando el usuario vuelva a iniciar sesion.
        remaining.push(job, ...queue.slice(i + 1));
        break;
      }

      const retries = (job.retries || 0) + 1;
      const updated: SyncJob = {
        ...job,
        retries,
        lastError: lastFailure,
      };

      const shouldDrop =
        retries >= MAX_RETRIES ||
        ((result.status === 400 || result.status === 404) && retries >= 3);

      if (shouldDrop) {
        dropped += 1;
      } else {
        remaining.push(updated);
      }

      if (result.status === 0 || result.status >= 500) {
        remaining.push(...queue.slice(i + 1));
        break;
      }
    }

    writeOutbox(remaining);

    if (successCount > 0) {
      meta.lastSuccessAt = nowIso();
    }
    meta.lastError = remaining.length === 0 ? null : lastFailure;
    meta.droppedJobs = meta.droppedJobs + dropped;
    writeMeta(meta);
  } finally {
    flushRunning = false;
  }
}

type PullResponse = {
  ok: boolean;
  data?: {
    snapshot_applied?: boolean;
    changes_applied?: number;
  };
};

export async function pullSyncFromRemote(): Promise<void> {
  if (!isPullSyncEnabled()) return;
  if (!isSyncEnabled()) return;
  if (pullRunning) return;
  if (!navigator.onLine) return;
  const token = getToken();
  if (!token) return;
  if (isTokenExpired(token)) {
    return;
  }

  pullRunning = true;
  const meta = readMeta();
  meta.lastPullAttemptAt = nowIso();

  try {
    const resp = await apiFetch<PullResponse>("/sync/pull", {
      method: "POST",
    });

    const changesApplied = Number(resp?.data?.changes_applied || 0);
    const snapshotApplied = Boolean(resp?.data?.snapshot_applied);

    if (snapshotApplied || changesApplied > 0) {
      meta.lastPullSuccessAt = nowIso();
    }
    if (!meta.lastPullSuccessAt) {
      meta.lastPullSuccessAt = nowIso();
    }
    meta.lastPullError = null;
    writeMeta(meta);
  } catch (err: unknown) {
    meta.lastPullError = err instanceof Error ? err.message : "Error en pull de sincronizacion";
    writeMeta(meta);
  } finally {
    pullRunning = false;
  }
}

export function enqueueSyncJob(input: EnqueueInput): void {
  if (!isSyncEnabled()) return;

  const queue = readOutbox();
  queue.push({
    id: randomId(),
    path: input.path,
    method: input.method,
    body: input.body,
    createdAt: nowIso(),
    retries: 0,
  });
  writeOutbox(queue);
  void flushSyncOutbox();
}

export function startSyncWorker(): void {
  if (workerStarted) return;
  workerStarted = true;

  emitState(readOutbox().length, readMeta());
  if (!isSyncEnabled()) return;

  window.addEventListener("online", () => {
    emitState(readOutbox().length, readMeta());
    void flushSyncOutbox();
    if (isPullSyncEnabled()) {
      void pullSyncFromRemote();
    }
  });

  window.addEventListener("offline", () => {
    emitState(readOutbox().length, readMeta());
  });

  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void flushSyncOutbox();
      if (isPullSyncEnabled()) {
        void pullSyncFromRemote();
      }
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "token") {
      void flushSyncOutbox();
      if (isPullSyncEnabled()) {
        void pullSyncFromRemote();
      }
    }
  });

  intervalId = window.setInterval(() => {
    void flushSyncOutbox();
    if (isPullSyncEnabled()) {
      void pullSyncFromRemote();
    }
  }, 15000);

  void flushSyncOutbox();
  if (isPullSyncEnabled()) {
    void pullSyncFromRemote();
  }
}

export function stopSyncWorker(): void {
  if (intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
  workerStarted = false;
}

export const syncEvents = {
  OUTBOX_EVENT,
};
