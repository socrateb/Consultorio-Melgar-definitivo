const DEFAULT_API_URLS = [
  "http://localhost/React/Proyecto%20de%20Melgar/backend-doctor-php/public/api",
];

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function expandApiCandidates(url: string): string[] {
  const base = normalizeBaseUrl(url);
  if (!base) return [];

  if (base.endsWith("/api") || base.endsWith("/public/api")) {
    return [base];
  }

  return [base, `${base}/public/api`, `${base}/api`];
}

function resolveBaseUrls(): string[] {
  const raw = (import.meta.env.VITE_API_URLS as string | undefined)?.trim();
  const byEnvList =
    raw && raw.length > 0
      ? raw
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  const bySingleEnv = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  const seed =
    byEnvList.length > 0
      ? byEnvList
      : bySingleEnv
        ? [bySingleEnv]
        : DEFAULT_API_URLS;

  const out: string[] = [];
  const seen = new Set<string>();

  seed.forEach((item) => {
    expandApiCandidates(item).forEach((candidate) => {
      if (!candidate || seen.has(candidate)) return;
      seen.add(candidate);
      out.push(candidate);
    });
  });

  const isRunningLocally = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
  if (isRunningLocally) {
    return out;
  }

  // En hosting evita intentar localhost para no generar errores CORS innecesarios.
  return out.filter((candidate) => {
    try {
      const url = new URL(candidate);
      return !/^(localhost|127\.0\.0\.1)$/i.test(url.hostname);
    } catch {
      return true;
    }
  });
}

const BASE_URLS = resolveBaseUrls();
let preferredBaseUrl = BASE_URLS[0] || DEFAULT_API_URLS[0];
const TOKEN_KEY = "token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

type ApiFetchOptions = Omit<RequestInit, "body"> & {
  body?: unknown; // permite enviar objeto y lo transformamos a JSON
  skipAuth?: boolean;
};

function shouldRetryWithNextBase(status: number, message: string): boolean {
  if (status >= 500 || status === 404) return true;
  if (status === 403 && /cors|origen/i.test(message)) return true;
  return false;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const token = getToken();

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  const hasBody = options.body !== undefined;

  // Body JSON automático
  if (hasBody && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  // Bearer token automático
  if (!options.skipAuth && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const orderedBases = [
    preferredBaseUrl,
    ...BASE_URLS.filter((base) => base !== preferredBaseUrl),
  ].filter(Boolean);

  let lastError: Error | null = null;

  for (let i = 0; i < orderedBases.length; i += 1) {
    const base = orderedBases[i];
    const hasNext = i < orderedBases.length - 1;

    try {
      const res = await fetch(`${base}${path}`, {
        ...options,
        headers,
        body: hasBody ? JSON.stringify(options.body) : undefined,
      });

      const contentType = res.headers.get("content-type") || "";
      const raw = await res.text();

      if (!contentType.includes("application/json")) {
        if (!res.ok) {
          const message = raw || `HTTP ${res.status}`;
          if (hasNext && shouldRetryWithNextBase(res.status, message)) {
            continue;
          }
          throw new Error(message);
        }

        preferredBaseUrl = base;
        return raw as unknown as T;
      }

      const data = raw ? JSON.parse(raw) : null;

      if (!res.ok) {
        const message = data?.error || data?.message || `HTTP ${res.status}`;
        if (hasNext && shouldRetryWithNextBase(res.status, String(message))) {
          continue;
        }
        throw new Error(message);
      }

      preferredBaseUrl = base;
      return data as T;
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error("Error de conexion con el backend");
      if (!hasNext) break;
    }
  }

  throw lastError || new Error("No se pudo conectar con ningun backend configurado");
}
