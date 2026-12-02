import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { HostProfile, LiveSession } from '../types/schedule';
import {
  MonthWeekOption,
  formatCurrencyPEN,
  formatDateISO,
  formatHours,
  getDurationHours,
  getWeekDates,
} from '../utils/scheduleUtils';

interface DecemberHoursChartsProps {
  monthSessions: LiveSession[];
  monthLabel: string;
  monthShortLabel: string;
  monthWeeks: MonthWeekOption[];
  hosts: HostProfile[];
  isDark?: boolean;
  collapsible?: boolean;
}

const HOST_SERIES_COLORS_LIGHT = [
  '#940501', // Primal Crimson
  '#6B9EE0', // Periwinkle Blue
  '#261C1A', // Espresso Ink
  '#C8332E', // Warm Crimson
  '#95BBEA', // Cloudlight Periwinkle
  '#766758', // Warm Taupe
];

const HOST_SERIES_COLORS_DARK = [
  '#95BBEA', // Cloudlight Periwinkle
  '#E86B66', // Soft Crimson
  '#FFF8E6', // Latte Silk
  '#6B9EE0', // Deep Periwinkle
  '#F49B98', // Blush Crimson
  '#D5C5A5', // Warm Sand
];

interface HostAccountDatum {
  hostId: string;
  name: string;
  shortName: string;
  casalinda: number;
  multimark: number;
  total: number;
  isPaid: boolean;
  totalPay: number;
  tiktok: number;
  instagram: number;
  facebook: number;
}

function shortenLabel(name: string, max = 18): string {
  const trimmed = name.trim() || 'Sin nombre';
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

export const DecemberHoursCharts: React.FC<DecemberHoursChartsProps> = ({
  monthSessions,
  monthLabel,
  monthShortLabel,
  monthWeeks,
  hosts,
  isDark = false,
  collapsible = false,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [rightChartMode, setRightChartMode] = useState<'weekly' | 'network'>('weekly');

  const seriesColors = isDark ? HOST_SERIES_COLORS_DARK : HOST_SERIES_COLORS_LIGHT;
  const gridStroke = isDark ? '#3B2E2B' : '#E8DCC0';
  const axisLineStroke = isDark ? '#4B3B36' : '#E8DCC0';
  const tickPrimary = isDark ? '#FFF8E6' : '#261C1A';
  const tickMuted = isDark ? '#B8A585' : '#766758';
  const cursorFill = isDark ? '#332623' : '#FFF8E6';

  const casalindaBarFill = isDark ? '#E86B66' : '#940501';
  const multimarkBarFill = isDark ? '#95BBEA' : '#6B9EE0';
  const tiktokBarFill = isDark ? '#FFF8E6' : '#261C1A';
  const igBarFill = isDark ? '#E86B66' : '#940501';
  const fbBarFill = isDark ? '#95BBEA' : '#467FD1';

  // 1. Per-host breakdown across CasaLinda / MultiMark and Social Networks
  const hostBreakdown: HostAccountDatum[] = useMemo(() => {
    return hosts.map((host) => {
      let casalinda = 0;
      let multimark = 0;
      let tiktok = 0;
      let instagram = 0;
      let facebook = 0;

      for (const s of monthSessions) {
        if (s.hostId !== host.id && s.secondaryHostId !== host.id) continue;
        const hrs = getDurationHours(s.startTime, s.endTime);
        if (s.account === 'casalinda') casalinda += hrs;
        else multimark += hrs;

        if (s.network === 'tiktok') tiktok += hrs;
        else if (s.network === 'instagram') instagram += hrs;
        else facebook += hrs;
      }

      const total = Math.round((casalinda + multimark) * 100) / 100;
      const isPaid = host.isPaid !== false;
      const totalPay = isPaid ? total * host.hourlyRate : 0;

      return {
        hostId: host.id,
        name: host.name.trim() || 'Sin nombre',
        shortName: shortenLabel(host.name, 16),
        casalinda: Math.round(casalinda * 100) / 100,
        multimark: Math.round(multimark * 100) / 100,
        total,
        isPaid,
        totalPay,
        tiktok: Math.round(tiktok * 100) / 100,
        instagram: Math.round(instagram * 100) / 100,
        facebook: Math.round(facebook * 100) / 100,
      };
    });
  }, [monthSessions, hosts]);

  // 2. Per-week breakdown (Sem 1..N) for the selected month with one key per hostId
  const weeklyHostData = useMemo(() => {
    return monthWeeks.map((w) => {
      const dateSet = new Set(getWeekDates(w.monday));
      const row: Record<string, string | number> = {
        week: `Sem ${w.index}`,
        range: w.shortRange || formatDateISO(w.monday),
      };

      for (const h of hosts) {
        let hrs = 0;
        for (const s of monthSessions) {
          if ((s.hostId === h.id || s.secondaryHostId === h.id) && dateSet.has(s.date)) {
            hrs += getDurationHours(s.startTime, s.endTime);
          }
        }
        row[h.id] = Math.round(hrs * 100) / 100;
      }
      return row;
    });
  }, [monthSessions, monthWeeks, hosts]);

  const totalMonthHours = useMemo(
    () => hostBreakdown.reduce((sum, item) => sum + item.total, 0),
    [hostBreakdown]
  );

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/90">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Desglose de horas · {monthLabel}
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {formatHours(totalMonthHours)} totales · {hosts.length}{' '}
              {hosts.length === 1 ? 'integrante' : 'integrantes'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!collapsed && (
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setRightChartMode('weekly')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rightChartMode === 'weekly'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Por semana (1–{monthWeeks.length})
              </button>
              <button
                type="button"
                onClick={() => setRightChartMode('network')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rightChartMode === 'network'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Por red social
              </button>
            </div>
          )}

          {collapsible && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {collapsed ? (
                <>
                  <span>Mostrar gráficos</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <span>Ocultar</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <>
          {monthSessions.length === 0 ? (
            <div className="py-10 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No hay transmisiones registradas en {monthLabel.toLowerCase()} para graficar.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
              {/* Left Chart: Total Hours per Team Member (CasaLinda vs MultiMark) */}
              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Horas por integrante y cuenta
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Acumulado de {monthLabel.toLowerCase()}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-xs inline-block"
                        style={{ backgroundColor: casalindaBarFill }}
                      />
                      CasaLinda
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-xs inline-block"
                        style={{ backgroundColor: multimarkBarFill }}
                      />
                      MultiMark
                    </span>
                  </div>
                </div>

                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={hostBreakdown}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                      barSize={24}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke={gridStroke}
                      />
                      <XAxis
                        type="number"
                        tickFormatter={(v) => `${v}h`}
                        tick={{ fontSize: 11, fill: tickMuted, fontFamily: 'JetBrains Mono' }}
                        axisLine={{ stroke: axisLineStroke }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="shortName"
                        width={118}
                        tick={{ fontSize: 11, fill: tickPrimary, fontWeight: 500 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: cursorFill }}
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) return null;
                          const data = payload[0].payload as HostAccountDatum;
                          return (
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-md px-3 py-2 text-xs">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                                {data.name}
                              </div>
                              <div className="space-y-0.5 font-mono tabular-nums">
                                <div className="flex items-center justify-between gap-4 text-crimson-700 dark:text-crimson-300">
                                  <span>CasaLinda</span>
                                  <span>{formatHours(data.casalinda)}</span>
                                </div>
                                <div className="flex items-center justify-between gap-4 text-periwinkle-700 dark:text-periwinkle-300">
                                  <span>MultiMark</span>
                                  <span>{formatHours(data.multimark)}</span>
                                </div>
                                <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 font-semibold text-slate-900 dark:text-slate-100">
                                  <span>Total {monthShortLabel}</span>
                                  <span>{formatHours(data.total)}</span>
                                </div>
                                <div className="flex items-center justify-between gap-4 text-slate-500 dark:text-slate-400">
                                  <span>Pago {monthShortLabel}</span>
                                  <span>
                                    {data.isPaid
                                      ? formatCurrencyPEN(data.totalPay)
                                      : 'Sin pago'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar
                        dataKey="casalinda"
                        stackId="account"
                        fill={casalindaBarFill}
                        radius={[0, 0, 0, 0]}
                        name="CasaLinda"
                      />
                      <Bar
                        dataKey="multimark"
                        stackId="account"
                        fill={multimarkBarFill}
                        radius={[0, 4, 4, 0]}
                        name="MultiMark"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact tabular summary footer */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                  {hostBreakdown.map((h) => (
                    <span key={h.hostId}>
                      <span className="font-medium text-slate-900 dark:text-slate-200">
                        {h.name}:
                      </span>{' '}
                      <span className="font-mono">{formatHours(h.total)}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Right Chart: Weekly Breakdown (Sem 1-4) OR Network Breakdown per Member */}
              <div className="p-4 sm:p-5">
                {rightChartMode === 'weekly' ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Evolución semanal · {monthLabel}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Horas trabajadas por integrante en cada semana del mes
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                        {hosts.map((h, idx) => (
                          <span key={h.id} className="inline-flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-xs inline-block"
                              style={{
                                backgroundColor:
                                  seriesColors[idx % seriesColors.length],
                              }}
                            />
                            <span className="truncate max-w-[110px]">
                              {shortenLabel(h.name, 14)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={weeklyHostData}
                          margin={{ top: 4, right: 12, left: -12, bottom: 4 }}
                          barGap={4}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            vertical={false}
                            stroke={gridStroke}
                          />
                          <XAxis
                            dataKey="week"
                            tick={{ fontSize: 11, fill: tickPrimary, fontWeight: 500 }}
                            axisLine={{ stroke: axisLineStroke }}
                            tickLine={false}
                          />
                          <YAxis
                            tickFormatter={(v) => `${v}h`}
                            tick={{
                              fontSize: 11,
                              fill: tickMuted,
                              fontFamily: 'JetBrains Mono',
                            }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: cursorFill }}
                            content={({ active, payload, label }) => {
                              if (!active || !payload || payload.length === 0) return null;
                              const row = payload[0].payload as Record<string, string | number>;
                              return (
                                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-md px-3 py-2 text-xs">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                                    {label} · {row.range}
                                  </div>
                                  <div className="space-y-0.5 font-mono tabular-nums">
                                    {hosts.map((h, idx) => (
                                      <div
                                        key={h.id}
                                        className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-300"
                                      >
                                        <span className="inline-flex items-center gap-1.5 font-sans">
                                          <span
                                            className="w-2 h-2 rounded-xs inline-block"
                                            style={{
                                              backgroundColor:
                                                seriesColors[idx % seriesColors.length],
                                            }}
                                          />
                                          {h.name}
                                        </span>
                                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                                          {formatHours(Number(row[h.id] || 0))}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            }}
                          />
                          {hosts.map((h, idx) => (
                            <Bar
                              key={h.id}
                              dataKey={h.id}
                              name={h.name}
                              fill={seriesColors[idx % seriesColors.length]}
                              radius={[3, 3, 0, 0]}
                              maxBarSize={24}
                            />
                          ))}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {monthWeeks.map((w) => (
                        <span key={w.mondayISO}>
                          Sem {w.index}: {w.shortRange}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div>
                        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Horas por integrante y red social
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Distribución entre TikTok, Instagram y Facebook en {monthLabel.toLowerCase()}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-xs inline-block"
                            style={{ backgroundColor: tiktokBarFill }}
                          />
                          TikTok
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-xs inline-block"
                            style={{ backgroundColor: igBarFill }}
                          />
                          Instagram
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-xs inline-block"
                            style={{ backgroundColor: fbBarFill }}
                          />
                          Facebook
                        </span>
                      </div>
                    </div>

                    <div className="h-[220px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={hostBreakdown}
                          layout="vertical"
                          margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                          barSize={24}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            horizontal={false}
                            stroke={gridStroke}
                          />
                          <XAxis
                            type="number"
                            tickFormatter={(v) => `${v}h`}
                            tick={{
                              fontSize: 11,
                              fill: tickMuted,
                              fontFamily: 'JetBrains Mono',
                            }}
                            axisLine={{ stroke: axisLineStroke }}
                            tickLine={false}
                          />
                          <YAxis
                            type="category"
                            dataKey="shortName"
                            width={118}
                            tick={{ fontSize: 11, fill: tickPrimary, fontWeight: 500 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: cursorFill }}
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0) return null;
                              const data = payload[0].payload as HostAccountDatum;
                              return (
                                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-md px-3 py-2 text-xs">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                                    {data.name}
                                  </div>
                                  <div className="space-y-0.5 font-mono tabular-nums">
                                    <div className="flex items-center justify-between gap-4 text-slate-900 dark:text-slate-100">
                                      <span>TikTok</span>
                                      <span>{formatHours(data.tiktok)}</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-4 text-pink-700 dark:text-pink-300">
                                      <span>Instagram</span>
                                      <span>{formatHours(data.instagram)}</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-4 text-sky-700 dark:text-sky-300">
                                      <span>Facebook</span>
                                      <span>{formatHours(data.facebook)}</span>
                                    </div>
                                    <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 font-semibold text-slate-900 dark:text-slate-100">
                                      <span>Total {monthShortLabel}</span>
                                      <span>{formatHours(data.total)}</span>
                                    </div>
                                  </div>
                                </div>
                              );
                            }}
                          />
                          <Bar dataKey="tiktok" stackId="net" fill={tiktokBarFill} name="TikTok" />
                          <Bar
                            dataKey="instagram"
                            stackId="net"
                            fill={igBarFill}
                            name="Instagram"
                          />
                          <Bar
                            dataKey="facebook"
                            stackId="net"
                            fill={fbBarFill}
                            radius={[0, 4, 4, 0]}
                            name="Facebook"
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                      Se excluyen cruces de canal: cada bloque suma las horas netas en su red asignada.
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
