function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDateTime(value: Date): string {
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(value);
}

function resolveLogoUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  return new URL(`${base}logo.png`, window.location.origin).toString();
}

type InformePrintInput = {
  pacienteNombre: string;
  pacienteDocumento: string;
  contenido: string;
  emitidoEn?: Date | string | null;
  informeId?: number;
};

type InformePrintOptions = {
  onError?: (message: string) => void;
};

function parsePrintDate(value?: Date | string | null): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function buildInformeHtml(input: InformePrintInput): string {
  const emitidoEn = parsePrintDate(input.emitidoEn);

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Informe clinico</title>
    <style>
      @page { size: A4; margin: 12mm; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "Segoe UI", Arial, sans-serif;
        color: #0f172a;
        background: #fff;
      }
      .sheet {
        width: 100%;
        max-width: 186mm;
        margin: 0 auto;
      }
      .membrete img {
        width: 100%;
        max-height: 150px;
        object-fit: contain;
      }
      .titulo {
        margin: 8px 0 2px;
        font-size: 24px;
        font-weight: 700;
      }
      .sub {
        margin: 0 0 12px;
        color: #475569;
        font-size: 13px;
      }
      .meta {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        margin-bottom: 10px;
      }
      .meta-box {
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 8px;
      }
      .meta-label {
        font-size: 11px;
        color: #64748b;
        margin-bottom: 2px;
      }
      .meta-value {
        font-size: 13px;
      }
      .contenido {
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 12px;
        min-height: 190mm;
        white-space: pre-wrap;
        line-height: 1.45;
        font-size: 14px;
      }
      .firma {
        margin-top: 30px;
        display: flex;
        justify-content: flex-end;
      }
      .firma-box {
        width: 240px;
        text-align: center;
        border-top: 1px solid #0f172a;
        padding-top: 6px;
        font-size: 12px;
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <div class="membrete">
        <img src="${resolveLogoUrl()}" alt="Membrete Dr. Melgar Bolivar" />
      </div>

      <h1 class="titulo">Informe clinico</h1>
      <p class="sub">Documento generado desde MelgarOS</p>

      <section class="meta">
        <div class="meta-box">
          <div class="meta-label">Fecha emision</div>
          <div class="meta-value">${escapeHtml(formatDateTime(emitidoEn))}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Paciente</div>
          <div class="meta-value">${escapeHtml(input.pacienteNombre)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Documento</div>
          <div class="meta-value">${escapeHtml(input.pacienteDocumento)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Informe ID</div>
          <div class="meta-value">${input.informeId ? String(input.informeId) : "-"}</div>
        </div>
      </section>

      <section class="contenido">${escapeHtml(input.contenido.trim())}</section>

      <section class="firma">
        <div class="firma-box">Firma y sello medico</div>
      </section>
    </main>
  </body>
</html>`;
}

export function imprimirInformePaciente(
  input: InformePrintInput,
  options: InformePrintOptions = {}
): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const html = buildInformeHtml(input);
  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 1200);
  };

  iframe.onload = () => {
    const doPrint = async () => {
      try {
        const frameWindow = iframe.contentWindow;
        const frameDocument = iframe.contentDocument;
        if (!frameWindow || !frameDocument) {
          throw new Error("Sin contexto de impresion");
        }

        const images = Array.from(frameDocument.images || []);
        if (images.length > 0) {
          await Promise.race([
            Promise.all(
              images.map(
                (img) =>
                  new Promise<void>((resolve) => {
                    if (img.complete) {
                      resolve();
                      return;
                    }
                    img.addEventListener("load", () => resolve(), { once: true });
                    img.addEventListener("error", () => resolve(), { once: true });
                  })
              )
            ),
            new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
          ]);
        }

        frameWindow.focus();
        frameWindow.print();
      } catch {
        options.onError?.("No se pudo iniciar la impresion en este navegador.");
      } finally {
        cleanup();
      }
    };

    void doPrint();
  };

  iframe.srcdoc = html;
}
