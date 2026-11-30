import React from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { HostProfile, LiveSession, SessionConflict } from '../types/schedule';
import {
  ACCOUNTS,
  DAY_NAMES_ES,
  NETWORKS,
  formatDateISO,
  getDurationHours,
  getSessionHostsLabel,
  layoutDaySessions,
  parseDateISO,
  timeToMinutes,
} from '../utils/scheduleUtils';
import { NetworkIcon, getAccountStyles } from './ChannelIcons';

interface WeeklyCalendarViewProps {
  weekDates: string[];
  sessions: LiveSession[];
  hostsById: Record<string, HostProfile>;
  conflictsMap: Map<string, SessionConflict[]>;
  onSelectSession: (session: LiveSession) => void;
  onQuickCreate: (date: string, startTime: string, endTime: string) => void;
  readOnly?: boolean;
}

const END_HOUR = 24;
const HOUR_HEIGHT = 56; // px per hour

export const WeeklyCalendarView: React.FC<WeeklyCalendarViewProps> = ({
  weekDates,
  sessions,
  hostsById,
  conflictsMap,
  onSelectSession,
  onQuickCreate,
  readOnly = false,
}) => {
  const [showFull24h, setShowFull24h] = React.useState(false);
  const startHour = showFull24h ? 0 : 9;
  const hours = React.useMemo(
    () => Array.from({ length: END_HOUR - startHour }, (_, i) => startHour + i),
    [startHour]
  );

  const todayISO = formatDateISO(new Date());
  const totalHeight = hours.length * HOUR_HEIGHT;

  const sessionsByDate = React.useMemo(() => {
    const map: Record<string, LiveSession[]> = {};
    for (const d of weekDates) map[d] = [];
    for (const s of sessions) {
      if (map[s.date]) map[s.date].push(s);
    }
    return map;
  }, [weekDates, sessions]);

  const earlyMorningCount = React.useMemo(() => {
    let count = 0;
    for (const d of weekDates) {
      for (const s of sessionsByDate[d] || []) {
        if (timeToMinutes(s.startTime) < 9 * 60) count++;
      }
    }
    return count;
  }, [weekDates, sessionsByDate]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col">
      {/* Legend / hint bar */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-medium text-crimson-700 dark:text-crimson-300">CasaLinda</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="font-medium text-periwinkle-700 dark:text-periwinkle-300">MultiMark</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            Lives simultáneos en canales distintos aparecen lado a lado
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setShowFull24h(false)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                !showFull24h
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              09:00–24:00
            </button>
            <button
              type="button"
              onClick={() => setShowFull24h(true)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                showFull24h
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              24 horas{!showFull24h && earlyMorningCount > 0 ? ` (${earlyMorningCount})` : ''}
            </button>
          </div>
          <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">
            {readOnly
              ? 'Modo solo lectura'
              : 'Haz clic en cualquier horario vacío para programar'}
          </span>
        </div>
      </div>

      {/* Scrollable calendar container */}
      <div className="overflow-x-auto">
        <div className="min-w-[960px]">
          {/* Sticky Day Header Row */}
          <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-10">
            <div className="py-3 px-2 border-r border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-400 dark:text-slate-500 text-right tabular-nums">
              Hora
            </div>
            {weekDates.map((dateISO, idx) => {
              const d = parseDateISO(dateISO);
              const isToday = dateISO === todayISO;
              const dayList = sessionsByDate[dateISO] || [];
              const dayHours = dayList.reduce(
                (acc, s) => acc + getDurationHours(s.startTime, s.endTime),
                0
              );

              return (
                <div
                  key={dateISO}
                  className={`py-2.5 px-3 border-r last:border-r-0 border-slate-200 dark:border-slate-800 ${
                    isToday ? 'bg-slate-900/[0.03] dark:bg-slate-800/50' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span
                      className={`text-xs font-semibold ${
                        isToday
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {DAY_NAMES_ES[idx]}
                    </span>
                    <span
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        isToday
                          ? 'text-slate-900 dark:text-white underline decoration-2 underline-offset-4'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {d.getDate()}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                    {dayList.length === 0
                      ? 'Sin lives'
                      : `${dayList.length} ${dayList.length === 1 ? 'live' : 'lives'} · ${dayHours}h`}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Time Grid Body */}
          <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))]">
            {/* Left Hour Axis */}
            <div
              className="border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 relative select-none"
              style={{ height: totalHeight }}
            >
              {hours.map((hour, i) => (
                <div
                  key={hour}
                  className="absolute left-0 right-0 pr-2 text-right text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums"
                  style={{ top: i === 0 ? 2 : i * HOUR_HEIGHT - 7 }}
                >
                  {`${String(hour).padStart(2, '0')}:00`}
                </div>
              ))}
              <div
                className="absolute left-0 right-0 pr-2 text-right text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums"
                style={{ bottom: 2 }}
              >
                24:00
              </div>
            </div>

            {/* 7 Day Columns */}
            {weekDates.map((dateISO) => {
              const isToday = dateISO === todayISO;
              const visibleDaySessions = (sessionsByDate[dateISO] || []).filter(
                (s) => timeToMinutes(s.endTime) > startHour * 60
              );
              const positioned = layoutDaySessions(visibleDaySessions);

              return (
                <div
                  key={dateISO}
                  className={`relative border-r last:border-r-0 border-slate-200 dark:border-slate-800 ${
                    isToday
                      ? 'bg-slate-900/[0.015] dark:bg-slate-800/20'
                      : 'bg-white dark:bg-slate-900'
                  }`}
                  style={{ height: totalHeight }}
                >
                  {/* Empty hour slots */}
                  {hours.map((hour, i) => {
                    const startStr = `${String(hour).padStart(2, '0')}:00`;
                    const endHour = Math.min(24, hour + 2);
                    const endStr = `${String(endHour).padStart(2, '0')}:00`;

                    if (readOnly) {
                      return (
                        <div
                          key={hour}
                          className="absolute left-0 right-0 border-b border-slate-100 dark:border-slate-800/70"
                          style={{
                            top: i * HOUR_HEIGHT,
                            height: HOUR_HEIGHT,
                          }}
                        />
                      );
                    }

                    return (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => onQuickCreate(dateISO, startStr, endStr)}
                        aria-label={`Programar live el ${dateISO} a las ${startStr}`}
                        className="group absolute left-0 right-0 border-b border-slate-100 dark:border-slate-800/70 hover:bg-slate-50/90 dark:hover:bg-slate-800/50 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:focus-visible:ring-slate-300"
                        style={{
                          top: i * HOUR_HEIGHT,
                          height: HOUR_HEIGHT,
                        }}
                      >
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 dark:text-slate-400">
                          <Plus className="w-3 h-3" />
                          {startStr}
                        </span>
                      </button>
                    );
                  })}

                  {/* Positioned Live Session Blocks */}
                  {positioned.map(({ session, colIndex, colCount }) => {
                    const startMin = timeToMinutes(session.startTime);
                    const endMin = timeToMinutes(session.endTime);
                    const clampedStart = Math.max(startHour * 60, startMin);
                    const clampedEnd = Math.min(END_HOUR * 60, endMin);
                    const topPx = ((clampedStart - startHour * 60) / 60) * HOUR_HEIGHT;
                    const heightPx = Math.max(
                      34,
                      ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT - 3
                    );

                    const widthPct = 100 / colCount;
                    const leftPct = colIndex * widthPct;

                    const conflicts = conflictsMap.get(session.id) || [];
                    const hasError = conflicts.some((c) => c.severity === 'error');
                    const hasWarning = !hasError && conflicts.length > 0;

                    const styles = getAccountStyles(session.account);
                    const hostName = getSessionHostsLabel(session, hostsById);
                    const isCompact = heightPx < 72 || colCount >= 2;

                    const cardColorClass = hasError
                      ? 'bg-red-50 dark:bg-red-950/60 border-red-500 dark:border-red-500 text-red-950 dark:text-red-100 hover:bg-red-100/80 dark:hover:bg-red-950/80'
                      : hasWarning
                      ? 'bg-amber-50 dark:bg-amber-950/55 border-amber-400 dark:border-amber-500/80 text-amber-950 dark:text-amber-100 hover:bg-amber-100/70 dark:hover:bg-amber-950/80'
                      : `${styles.subtleBg} ${styles.border} ${styles.hoverBg} text-slate-900 dark:text-slate-100`;

                    return (
                      <button
                        key={session.id}
                        type="button"
                        disabled={readOnly}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!readOnly) onSelectSession(session);
                        }}
                        style={{
                          top: topPx + 1,
                          height: heightPx,
                          left: `calc(${leftPct}% + 3px)`,
                          width: `calc(${widthPct}% - 6px)`,
                        }}
                        className={`absolute z-[2] rounded-md border px-2 py-1.5 text-left transition-colors overflow-hidden flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-200 ${
                          readOnly ? 'cursor-default' : 'cursor-pointer'
                        } ${cardColorClass}`}
                        title={`${ACCOUNTS[session.account].name} · ${NETWORKS[session.network].name} — ${hostName} (${session.store}) ${session.startTime}–${session.endTime}`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold truncate ${
                                hasError ? 'text-red-700 dark:text-red-300' : styles.text
                              }`}
                            >
                              <NetworkIcon
                                network={session.network}
                                className="w-3 h-3 shrink-0"
                              />
                              <span className="truncate">
                                {colCount >= 2
                                  ? `${ACCOUNTS[session.account].shortName === 'CasaLinda' ? 'CL' : 'MM'} · ${NETWORKS[session.network].shortName}`
                                  : `${ACCOUNTS[session.account].name} · ${NETWORKS[session.network].shortName}`}
                              </span>
                            </span>
                            {(hasError || hasWarning) && (
                              <AlertTriangle
                                className={`w-3 h-3 shrink-0 ${
                                  hasError
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                                aria-label={hasError ? 'Cruce detectado' : 'Advertencia'}
                              />
                            )}
                          </div>

                          <div className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
                            {hostName}
                          </div>

                          {!isCompact && (
                            <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 truncate leading-tight">
                              {session.store}
                            </div>
                          )}
                        </div>

                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {session.startTime}–{session.endTime}
                          {isCompact ? ` · ${session.store}` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
