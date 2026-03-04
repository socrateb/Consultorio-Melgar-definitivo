import type { RecetaDetalle } from "../api/recetas";

function formatDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

function medicamentoLabel(
  nombre?: string | null,
  libre?: string | null,
  id?: number | null
): string {
  if (nombre) return nombre;
  if (libre) return libre;
  if (id) return `Medicamento #${id}`;
  return "Sin nombre";
}

function extraerAnulacion(notas?: string | null): { fecha: string | null; motivo: string | null } {
  const txt = (notas || "").trim();
  if (!txt) return { fecha: null, motivo: null };

  const m = txt.match(/\[ANULADA ([^\]]+)\]\s*Motivo:\s*(.+)$/m);
  if (m) {
    return { fecha: m[1]?.trim() || null, motivo: m[2]?.trim() || null };
  }

  const m2 = txt.match(/\[ANULADA ([^\]]+)\]\s*(.+)$/m);
  if (m2) {
    return { fecha: m2[1]?.trim() || null, motivo: m2[2]?.trim() || null };
  }

  return { fecha: null, motivo: null };
}

function limpiarNotas(notas?: string | null): string {
  const txt = (notas || "").trim();
  if (!txt) return "";
  return txt.replace(/\[ANULADA [^\]]+\].*$/gm, "").trim();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function resolveLogoUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  return new URL(`${base}logo.png`, window.location.origin).toString();
}

function buildRecetaPrintableHtml(
  receta: RecetaDetalle,
  pacienteNombre: string,
  fechaConsulta: string | null,
  logoUrl: string
): string {
  const notasLimpias = limpiarNotas(receta.receta.notas || null);
  const anulacion = extraerAnulacion(receta.receta.notas || null);
  const fechaMostrada = fechaConsulta || receta.receta.emitida_en;
  const pacienteMostrado = pacienteNombre.trim() || `Paciente #${receta.receta.paciente_id}`;
  const filasItems = receta.items.length
    ? receta.items
        .map((it, idx) => {
          const medicamento = medicamentoLabel(
            it.medicamento_nombre ?? null,
            it.medicamento_libre,
            it.medicamento_id
          );
          return `
            <tr>
              <td>${idx + 1}</td>
              <td>${escapeHtml(medicamento)}</td>
              <td>${escapeHtml(it.dosis || "-")}</td>
              <td>${escapeHtml(it.frecuencia || "-")}</td>
              <td>${it.duracion_dias ? `${it.duracion_dias} dias` : "-"}</td>
              <td>${escapeHtml(it.instrucciones || "-")}</td>
            </tr>
          `;
        })
        .join("")
    : `
      <tr>
        <td colspan="6">Sin items registrados.</td>
      </tr>
    `;

  const estadoAnulada =
    receta.receta.estado === "anulada"
      ? `
      <div class="anulada-box">
        <strong>RECETA ANULADA</strong><br />
        Fecha: ${escapeHtml(anulacion.fecha || "-")}<br />
        Motivo: ${escapeHtml(anulacion.motivo || "-")}
      </div>
    `
      : "";

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Receta #${receta.receta.id}</title>
    <style>
      @page { size: A4; margin: 12mm; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "Segoe UI", Arial, sans-serif;
        color: #0f172a;
        background: #ffffff;
      }
      .sheet {
        width: 100%;
        max-width: 186mm;
        margin: 0 auto;
      }
      .membrete {
        width: 100%;
        margin-bottom: 10px;
      }
      .membrete img {
        width: 100%;
        max-height: 150px;
        object-fit: contain;
      }
      .membrete-texto {
        margin-top: 6px;
        text-align: center;
        color: #0f766e;
        font-size: 15px;
        line-height: 1.45;
      }
      .membrete-registro {
        margin-top: 8px;
        text-align: center;
        color: #334155;
        font-size: 13px;
        border-top: 1px solid #cbd5e1;
        padding-top: 8px;
      }
      .titulo {
        margin: 6px 0 2px;
        font-size: 24px;
        font-weight: 700;
      }
      .sub {
        margin: 0 0 12px;
        font-size: 13px;
        color: #334155;
      }
      .meta {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        margin-bottom: 10px;
      }
      .meta-box {
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 8px;
        font-size: 13px;
      }
      .meta-label {
        font-size: 11px;
        color: #64748b;
        margin-bottom: 2px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 8px;
      }
      th, td {
        border: 1px solid #cbd5e1;
        padding: 7px;
        text-align: left;
        vertical-align: top;
        font-size: 12px;
      }
      th {
        background: #f1f5f9;
        font-weight: 700;
      }
      .notas {
        margin-top: 10px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 10px;
        min-height: 56px;
        font-size: 13px;
        white-space: pre-wrap;
      }
      .firma {
        margin-top: 32px;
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
      .anulada-box {
        margin-top: 10px;
        border: 1px solid #ef4444;
        color: #b91c1c;
        background: #fef2f2;
        border-radius: 6px;
        padding: 10px;
        font-size: 12px;
      }
    </style>
  </head>
  <body>
    <main class="sheet">
      <div class="membrete">
        <img src="${logoUrl}" alt="Membrete Dr. Melgar Bolivar" />
        <div class="membrete-texto">
          Litiasis Renal - Enfermedades Prostaticas -/PH - Varicocele<br />
          Hidroceles - Fimosis - Vasectomia - Infecciones Urinarias.
        </div>
        <div class="membrete-registro">
          RF: 081647476 - M.PPS 42.026 - CMA 1534
        </div>
      </div>

      <h1 class="titulo">Receta Medica</h1>
      <p class="sub">Generada desde el sistema clinico</p>

      <section class="meta">
        <div class="meta-box">
          <div class="meta-label">Fecha de consulta</div>
          <div>${escapeHtml(formatDateTime(fechaMostrada))}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Paciente</div>
          <div>${escapeHtml(pacienteMostrado)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Doctor</div>
          <div>Dr. Melgar BolÃ­var</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Consulta ID</div>
          <div>${receta.receta.consulta_id}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">Estado</div>
          <div>${escapeHtml(String(receta.receta.estado))}</div>
        </div>
      </section>

      ${estadoAnulada}

      <table>
        <thead>
          <tr>
            <th style="width: 30px;">#</th>
            <th>Medicamento</th>
            <th>Dosis</th>
            <th>Frecuencia</th>
            <th>Duracion</th>
            <th>Instrucciones</th>
          </tr>
        </thead>
        <tbody>
          ${filasItems}
        </tbody>
      </table>

      <section class="notas">
        <strong>Notas:</strong><br />
        ${escapeHtml(notasLimpias || "-")}
      </section>

      <section class="firma">
        <div class="firma-box">
          Firma y sello medico
        </div>
      </section>
    </main>

  </body>
</html>`;
}

type PrintOptions = {
  pacienteNombre?: string;
  fechaConsulta?: string | null;
  onError?: (message: string) => void;
};

export function imprimirRecetaPdf(receta: RecetaDetalle, options: PrintOptions = {}): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  const html = buildRecetaPrintableHtml(
    receta,
    options.pacienteNombre || "",
    options.fechaConsulta || null,
    resolveLogoUrl()
  );
  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 1200);
  };

  iframe.onload = () => {
    const doPrint = async () => {
      try {
        const frameWindow = iframe.contentWindow;
        const frameDocument = iframe.contentDocument;
        if (!frameWindow || !frameDocument) throw new Error("Sin contexto de impresion");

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
