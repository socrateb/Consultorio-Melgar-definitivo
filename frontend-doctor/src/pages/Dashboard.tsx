import { useCallback, useEffect, useRef, useState } from "react";
import {
  listarConsultasRecientes,
  obtenerConsultasHoyStats,
  obtenerConsultasMesStats,
  obtenerConsultasSemanaStats,
  type ConsultaMesPunto,
  type ConsultaSemanaPunto,
} from "../api/consultas";
import { listarRecetasRecientes, obtenerTotalRecetasHoy } from "../api/recetas";
import { subscribeRealtime } from "../realtime/ws";

type ChartBarItem = {
  key: string;
  label: string;
  value: number;
};

function pad2(v: number): string {
  return String(v).padStart(2, "0");
}

function toLocalDateKey(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function isSameLocalDay(value: string, now: Date): boolean {
  const key = toLocalDateKey(value);
  const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  return key === today;
}

function buildEmptyWeek(now: Date): ConsultaSemanaPunto[] {
  const out: ConsultaSemanaPunto[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setDate(now.getDate() - i);
    out.push({
      fecha: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
      pacientes_vistos: 0,
      pacientes_operacion: 0,
    });
  }
  return out;
}

function buildEmptyMonth(now: Date): ConsultaMesPunto[] {
  const out: ConsultaMesPunto[] = [];
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const cursor = new Date(first);

  while (cursor <= end) {
    out.push({
      fecha: `${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}-${pad2(cursor.getDate())}`,
      pacientes_vistos: 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

function normalizeWeek(base: ConsultaSemanaPunto[], incoming: ConsultaSemanaPunto[]): ConsultaSemanaPunto[] {
  const map = new Map(incoming.map((row) => [row.fecha, row]));
  return base.map((row) => {
    const found = map.get(row.fecha);
    if (!found) return row;
    return {
      fecha: row.fecha,
      pacientes_vistos: Number(found.pacientes_vistos || 0),
      pacientes_operacion: 0,
    };
  });
}

function normalizeMonth(base: ConsultaMesPunto[], incoming: ConsultaMesPunto[]): ConsultaMesPunto[] {
  const map = new Map(incoming.map((row) => [row.fecha, row]));
  return base.map((row) => {
    const found = map.get(row.fecha);
    if (!found) return row;
    return {
      fecha: row.fecha,
      pacientes_vistos: Number(found.pacientes_vistos || 0),
    };
  });
}

function chartWeekLabel(fecha: string): string {
  const date = new Date(`${fecha}T00:00:00`);
  if (Number.isNaN(date.getTime())) return fecha;
  return new Intl.DateTimeFormat("es-ES", { weekday: "short" }).format(date).slice(0, 3);
}

function chartMonthLabel(fecha: string): string {
  const date = new Date(`${fecha}T00:00:00`);
  if (Number.isNaN(date.getTime())) return fecha;
  return String(date.getDate());
}

function DashboardBars({
  title,
  subtitle,
  items,
  tone,
  scrollable,
}: {
  title: string;
  subtitle: string;
  items: ChartBarItem[];
  tone: "ok" | "month";
  scrollable?: boolean;
}) {
  const values = items.map((item) => item.value);
  const max = Math.max(1, ...values);
  const bars = (
    <div
      className={`chart-bars ${scrollable ? "month" : ""}`}
      style={scrollable ? { gridTemplateColumns: `repeat(${items.length}, minmax(20px, 1fr))` } : undefined}
    >
      {items.map((item) => {
        const pct = Math.round((item.value / max) * 100);
        const h = item.value > 0 ? Math.max(14, pct) : 6;
        return (
          <div className="chart-col" key={item.key}>
            <div className="chart-col-track">
              <div className={`chart-col-fill ${tone}`} style={{ height: `${h}%` }} title={`${item.value}`} />
            </div>
            <div className="chart-col-value">{item.value}</div>
            <div className="chart-col-label">{item.label}</div>
          </div>
        );
      })}
    </div>
  );

  return (
    <article className="card chart-card">
      <div className="chart-head">
        <div className="h2">{title}</div>
        <div className="muted">{subtitle}</div>
      </div>
      <div className="divider" />
      {scrollable ? <div className="chart-scroll">{bars}</div> : bars}
    </article>
  );
}

export default function Dashboard() {
  const [totalPacientesAtendidosHoy, setTotalPacientesAtendidosHoy] = useState(0);
  const [totalConsultasHoy, setTotalConsultasHoy] = useState(0);
  const [totalRecetasHoy, setTotalRecetasHoy] = useState(0);
  const [weekPoints, setWeekPoints] = useState<ConsultaSemanaPunto[]>(() => buildEmptyWeek(new Date()));
  const [monthPoints, setMonthPoints] = useState<ConsultaMesPunto[]>(() => buildEmptyMonth(new Date()));
  const loadingRef = useRef(false);

  const loadStats = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const now = new Date();
      const baseWeek = buildEmptyWeek(now);
      const weekKeys = new Set(baseWeek.map((d) => d.fecha));
      const baseMonth = buildEmptyMonth(now);
      const monthKeys = new Set(baseMonth.map((d) => d.fecha));

      let pacientesAtendidosHoy = 0;
      let consultasHoy = 0;
      try {
        const stats = await obtenerConsultasHoyStats();
        consultasHoy = Number(stats.total_hoy || 0);
        pacientesAtendidosHoy = Number(stats.pacientes_atendidos_hoy || 0);
      } catch {
        try {
          const recientes = await listarConsultasRecientes(50);
          const pacientesSet = new Set<number>();
          consultasHoy = 0;
          recientes.forEach((c) => {
            if (!isSameLocalDay(c.fecha_consulta, now)) return;
            consultasHoy += 1;
            pacientesSet.add(c.paciente_id);
          });
          pacientesAtendidosHoy = pacientesSet.size;
        } catch {
          consultasHoy = 0;
          pacientesAtendidosHoy = 0;
        }
      }

      let recetasHoy = 0;
      try {
        recetasHoy = await obtenerTotalRecetasHoy();
      } catch {
        try {
          const recientes = await listarRecetasRecientes(50);
          recetasHoy = recientes.reduce((acc, r) => acc + (isSameLocalDay(r.emitida_en, now) ? 1 : 0), 0);
        } catch {
          recetasHoy = 0;
        }
      }

      let weekly = baseWeek;
      try {
        const statsWeek = await obtenerConsultasSemanaStats();
        weekly = normalizeWeek(baseWeek, statsWeek);
      } catch {
        try {
          const recientes = await listarConsultasRecientes(50);
          const seenByDay = new Map<string, Set<number>>();
          recientes.forEach((c) => {
            const day = toLocalDateKey(c.fecha_consulta);
            if (!day || !weekKeys.has(day)) return;
            const seen = seenByDay.get(day) ?? new Set<number>();
            seen.add(c.paciente_id);
            seenByDay.set(day, seen);
          });
          weekly = baseWeek.map((d) => ({
            fecha: d.fecha,
            pacientes_vistos: (seenByDay.get(d.fecha) ?? new Set<number>()).size,
            pacientes_operacion: 0,
          }));
        } catch {
          weekly = baseWeek;
        }
      }

      let monthly = baseMonth;
      try {
        const statsMonth = await obtenerConsultasMesStats();
        monthly = normalizeMonth(baseMonth, statsMonth);
      } catch {
        try {
          const recientes = await listarConsultasRecientes(50);
          const seenByDay = new Map<string, Set<number>>();
          recientes.forEach((c) => {
            const day = toLocalDateKey(c.fecha_consulta);
            if (!day || !monthKeys.has(day)) return;
            const seen = seenByDay.get(day) ?? new Set<number>();
            seen.add(c.paciente_id);
            seenByDay.set(day, seen);
          });
          monthly = baseMonth.map((d) => ({
            fecha: d.fecha,
            pacientes_vistos: (seenByDay.get(d.fecha) ?? new Set<number>()).size,
          }));
        } catch {
          monthly = baseMonth;
        }
      }

      setTotalPacientesAtendidosHoy(pacientesAtendidosHoy);
      setTotalConsultasHoy(consultasHoy);
      setTotalRecetasHoy(recetasHoy);
      setWeekPoints(weekly);
      setMonthPoints(monthly);
    } finally {
      loadingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadStats();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadStats]);

  useEffect(() => {
    return subscribeRealtime((event) => {
      if (
        event.type.startsWith("paciente.") ||
        event.type.startsWith("consulta.") ||
        event.type.startsWith("receta.") ||
        event.type === "sync.pulled"
      ) {
        void loadStats();
      }
    });
  }, [loadStats]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void loadStats();
    }, 8000);

    const onFocus = () => {
      void loadStats();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadStats();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [loadStats]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="h1">Panel Clinico</div>
          <div className="muted">Vista ejecutiva del consultorio.</div>
        </div>
        <span className="badge">Operacion activa</span>
      </div>

      <section className="stat-grid">
        <article className="card stat-card">
          <div className="muted">Pacientes atendidos en el dia</div>
          <strong>{totalPacientesAtendidosHoy}</strong>
        </article>
        <article className="card stat-card">
          <div className="muted">Consultas del dia</div>
          <strong>{totalConsultasHoy}</strong>
        </article>
        <article className="card stat-card">
          <div className="muted">Recetas emitidas en el dia</div>
          <strong>{totalRecetasHoy}</strong>
        </article>
      </section>

      <section className="dashboard-charts-grid">
        <DashboardBars
          title="Pacientes vistos en la semana"
          subtitle="Conteo diario (ultimos 7 dias)"
          items={weekPoints.map((p) => ({
            key: p.fecha,
            label: chartWeekLabel(p.fecha),
            value: p.pacientes_vistos,
          }))}
          tone="ok"
        />
        <DashboardBars
          title="Pacientes del mes"
          subtitle="Pacientes vistos por dia (mes actual)"
          items={monthPoints.map((p) => ({
            key: p.fecha,
            label: chartMonthLabel(p.fecha),
            value: p.pacientes_vistos,
          }))}
          tone="month"
          scrollable
        />
      </section>
    </div>
  );
}
