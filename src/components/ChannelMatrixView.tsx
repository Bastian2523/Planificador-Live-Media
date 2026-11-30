import React, { useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import {
  AccountId,
  HostProfile,
  LiveSession,
  SessionConflict,
  SocialNetwork,
} from '../types/schedule';
import {
  ACCOUNTS,
  ALL_CHANNELS,
  DAY_NAMES_ES,
  DAY_SHORT_ES,
  NETWORKS,
  formatFullDateES,
  getSessionHostsLabel,
  parseDateISO,
  timeToMinutes,
} from '../utils/scheduleUtils';
import { NetworkIcon, getAccountStyles } from './ChannelIcons';

interface ChannelMatrixViewProps {
  weekDates: string[];
  sessions: LiveSession[];
  hostsById: Record<string, HostProfile>;
  conflictsMap: Map<string, SessionConflict[]>;
  onSelectSession: (session: LiveSession) => void;
  onQuickCreateForChannel: (
    date: string,
    startTime: string,
    endTime: string,
    account: AccountId,
    network: SocialNetwork
  ) => void;
  readOnly?: boolean;
}

export const ChannelMatrixView: React.FC<ChannelMatrixViewProps> = ({
  weekDates,
  sessions,
  hostsById,
  conflictsMap,
  onSelectSession,
  onQuickCreateForChannel,
  readOnly = false,
}) => {
  const [subMode, setSubMode] = useState<'day_timeline' | 'week_grid'>('day_timeline');
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);
  const [showFull24h, setShowFull24h] = useState(false);

  const startHour = showFull24h ? 0 : 9;
  const dayHours = React.useMemo(
    () => Array.from({ length: 24 - startHour }, (_, i) => startHour + i),
    [startHour]
  );

  const activeDate = weekDates[selectedDayIndex] || weekDates[0];

  const daySessions = React.useMemo(
    () => sessions.filter((s) => s.date === activeDate),
    [sessions, activeDate]
  );

  const earlyMorningCount = React.useMemo(
    () => daySessions.filter((s) => timeToMinutes(s.startTime) < 9 * 60).length,
    [daySessions]
  );

  return (
    <div className="space-y-4">
      {/* Sub-mode switcher & Day selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSubMode('day_timeline')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subMode === 'day_timeline'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Línea horaria por día (6 canales)
          </button>
          <button
            type="button"
            onClick={() => setSubMode('week_grid')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subMode === 'week_grid'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Resumen semanal por canal
          </button>
        </div>

        {subMode === 'day_timeline' && (
          <div className="flex items-center gap-1 overflow-x-auto">
            {weekDates.map((dateISO, idx) => {
              const d = parseDateISO(dateISO);
              const count = sessions.filter((s) => s.date === dateISO).length;
              const active = idx === selectedDayIndex;
              return (
                <button
                  key={dateISO}
                  type="button"
                  onClick={() => setSelectedDayIndex(idx)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    active
                      ? 'bg-crimson-700 dark:bg-periwinkle-300 text-slate-50 dark:text-slate-950 border-crimson-700 dark:border-periwinkle-300 font-semibold'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {DAY_SHORT_ES[idx]} {d.getDate()}
                  {count > 0 ? ` (${count})` : ''}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {subMode === 'day_timeline' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-900/90">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Disponibilidad de los 6 canales · {formatFullDateES(activeDate)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cada fila es un canal independiente. Dos lives en filas distintas pueden ocurrir a la misma hora sin cruzarse.
              </p>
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
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {daySessions.length}{' '}
                {daySessions.length === 1 ? 'transmisión' : 'transmisiones'} programadas
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <div className={showFull24h ? 'min-w-[1280px]' : 'min-w-[960px]'}>
              {/* Hour header row */}
              <div className="grid grid-cols-[200px_1fr] border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                  Cuenta · Red Social
                </div>
                <div
                  className="grid"
                  style={{ gridTemplateColumns: `repeat(${dayHours.length}, minmax(0, 1fr))` }}
                >
                  {dayHours.map((h) => (
                    <div
                      key={h}
                      className="py-2.5 text-center text-[11px] font-mono text-slate-400 dark:text-slate-500 border-r last:border-r-0 border-slate-100 dark:border-slate-800/70 tabular-nums"
                    >
                      {String(h).padStart(2, '0')}h
                    </div>
                  ))}
                </div>
              </div>

              {/* 6 Channel Rows */}
              {ALL_CHANNELS.map(({ account, network }, rowIdx) => {
                const styles = getAccountStyles(account);
                const channelSessions = daySessions.filter(
                  (s) => s.account === account && s.network === network
                );
                const isGroupBoundary = rowIdx === 3;

                return (
                  <div
                    key={`${account}-${network}`}
                    className={`grid grid-cols-[200px_1fr] border-b last:border-b-0 border-slate-200 dark:border-slate-800 ${
                      isGroupBoundary
                        ? 'border-t-2 border-t-slate-300 dark:border-t-slate-700'
                        : ''
                    }`}
                  >
                    {/* Channel label cell */}
                    <div className="px-4 py-3.5 border-r border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/40 dark:bg-slate-950/40">
                      <div className="min-w-0">
                        <div className={`text-xs font-semibold ${styles.text}`}>
                          {ACCOUNTS[account].name}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <NetworkIcon
                            network={network}
                            className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400"
                          />
                          <span>{NETWORKS[network].name}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                        {channelSessions.length > 0 ? `${channelSessions.length}` : 'Libre'}
                      </span>
                    </div>

                    {/* Timeline Track */}
                    <div className="relative h-[68px]">
                      {/* Background hourly cells */}
                      <div
                        className="grid h-full"
                        style={{
                          gridTemplateColumns: `repeat(${dayHours.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {dayHours.map((h) => {
                          const startStr = `${String(h).padStart(2, '0')}:00`;
                          const endStr = `${String(Math.min(24, h + 2)).padStart(2, '0')}:00`;
                          if (readOnly) {
                            return (
                              <div
                                key={h}
                                className="border-r last:border-r-0 border-slate-100 dark:border-slate-800/70"
                              />
                            );
                          }
                          return (
                            <button
                              key={h}
                              type="button"
                              onClick={() =>
                                onQuickCreateForChannel(
                                  activeDate,
                                  startStr,
                                  endStr,
                                  account,
                                  network
                                )
                              }
                              aria-label={`Programar en ${ACCOUNTS[account].name} ${NETWORKS[network].name} a las ${startStr}`}
                              className="group border-r last:border-r-0 border-slate-100 dark:border-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900 dark:focus-visible:ring-slate-300"
                            >
                              <Plus className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </button>
                          );
                        })}
                      </div>

                      {/* Rendered Session Bars */}
                      {channelSessions
                        .filter((session) => timeToMinutes(session.endTime) > startHour * 60)
                        .map((session) => {
                          const startMin = Math.max(
                            startHour * 60,
                            timeToMinutes(session.startTime)
                          );
                          const endMin = Math.min(24 * 60, timeToMinutes(session.endTime));
                          const totalSpanMin = (24 - startHour) * 60;
                          const leftPct = ((startMin - startHour * 60) / totalSpanMin) * 100;
                          const widthPct = Math.max(
                            3,
                            ((endMin - startMin) / totalSpanMin) * 100
                          );

                        const conflicts = conflictsMap.get(session.id) || [];
                        const hasError = conflicts.some((c) => c.severity === 'error');
                        const hostName = getSessionHostsLabel(session, hostsById);

                        return (
                          <button
                            key={session.id}
                            type="button"
                            disabled={readOnly}
                            onClick={() => {
                              if (!readOnly) onSelectSession(session);
                            }}
                            style={{
                              left: `calc(${leftPct}% + 2px)`,
                              width: `calc(${widthPct}% - 4px)`,
                            }}
                            className={`absolute top-2 bottom-2 z-[2] rounded-md border px-2.5 py-1 text-left transition-colors overflow-hidden flex flex-col justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-slate-200 ${
                              readOnly ? 'cursor-default' : 'cursor-pointer'
                            } ${
                              hasError
                                ? 'bg-red-50 dark:bg-red-950/60 border-red-500 text-red-950 dark:text-red-100 hover:bg-red-100 dark:hover:bg-red-950/80'
                                : `${styles.subtleBg} ${styles.border} ${styles.hoverBg} text-slate-900 dark:text-slate-100`
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold truncate">{hostName}</span>
                              {hasError && (
                                <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate tabular-nums">
                              <span className="font-mono">
                                {session.startTime}–{session.endTime}
                              </span>
                              <span aria-hidden="true"> · </span>
                              <span>{session.store}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Week-by-Channel Overview Matrix */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/90">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Mapa semanal por canal (CasaLinda y MultiMark)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {readOnly
                ? 'Revisa qué días y horarios está cubierto cada canal.'
                : 'Revisa qué días y horarios está cubierto cada canal. Haz clic en cualquier celda libre para añadir un live.'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <th className="py-2.5 px-4 text-xs font-semibold text-slate-500 dark:text-slate-400 w-[180px] border-r border-slate-200 dark:border-slate-800">
                    Canal
                  </th>
                  {weekDates.map((dateISO, idx) => {
                    const d = parseDateISO(dateISO);
                    return (
                      <th
                        key={dateISO}
                        className="py-2.5 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 border-r last:border-r-0 border-slate-200 dark:border-slate-800 tabular-nums"
                      >
                        {DAY_NAMES_ES[idx]}{' '}
                        <span className="font-mono font-normal text-slate-400 dark:text-slate-500">
                          {d.getDate()}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {ALL_CHANNELS.map(({ account, network }, rowIdx) => {
                  const styles = getAccountStyles(account);
                  return (
                    <tr
                      key={`${account}-${network}`}
                      className={`border-b last:border-b-0 border-slate-200 dark:border-slate-800 align-top ${
                        rowIdx === 3
                          ? 'border-t-2 border-t-slate-300 dark:border-t-slate-700'
                          : ''
                      }`}
                    >
                      <td className="py-3 px-4 border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40">
                        <div className={`text-xs font-semibold ${styles.text}`}>
                          {ACCOUNTS[account].name}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <NetworkIcon network={network} className="w-3.5 h-3.5" />
                          <span>{NETWORKS[network].name}</span>
                        </div>
                      </td>
                      {weekDates.map((dateISO) => {
                        const cellSessions = sessions
                          .filter(
                            (s) =>
                              s.date === dateISO &&
                              s.account === account &&
                              s.network === network
                          )
                          .sort(
                            (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
                          );

                        return (
                          <td
                            key={dateISO}
                            className="p-2 border-r last:border-r-0 border-slate-200 dark:border-slate-800 min-w-[115px]"
                          >
                            <div className="space-y-1.5">
                              {cellSessions.map((session) => {
                                const hostName = getSessionHostsLabel(session, hostsById);
                                const hasError = (conflictsMap.get(session.id) || []).some(
                                  (c) => c.severity === 'error'
                                );
                                return (
                                  <button
                                    key={session.id}
                                    type="button"
                                    disabled={readOnly}
                                    onClick={() => {
                                      if (!readOnly) onSelectSession(session);
                                    }}
                                    className={`w-full rounded border px-2 py-1.5 text-left transition-colors ${
                                      readOnly ? 'cursor-default' : 'cursor-pointer'
                                    } ${
                                      hasError
                                        ? 'bg-red-50 dark:bg-red-950/60 border-red-400 text-red-950 dark:text-red-100'
                                        : `${styles.subtleBg} ${styles.border} ${styles.hoverBg}`
                                    }`}
                                  >
                                    <div className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                                      {session.startTime}–{session.endTime}
                                    </div>
                                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                      {hostName}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      {session.store}
                                    </div>
                                  </button>
                                );
                              })}

                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuickCreateForChannel(
                                      dateISO,
                                      '14:00',
                                      '16:00',
                                      account,
                                      network
                                    )
                                  }
                                  className="w-full py-1.5 px-2 rounded border border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>{cellSessions.length === 0 ? 'Libre' : 'Añadir'}</span>
                                </button>
                              )}
                              {readOnly && cellSessions.length === 0 && (
                                <div className="py-1.5 px-2 text-center text-[11px] text-slate-400 dark:text-slate-600">
                                  Libre
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
