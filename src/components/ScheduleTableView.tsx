import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { HostProfile, LiveSession, SessionConflict } from '../types/schedule';
import {
  ACCOUNTS,
  NETWORKS,
  formatCurrencyPEN,
  formatHours,
  formatShortDateES,
  getDurationHours,
  getSessionHostIds,
  getSessionHostsLabel,
  getSessionTotalCost,
  timeToMinutes,
} from '../utils/scheduleUtils';
import { NetworkIcon, getAccountStyles } from './ChannelIcons';

interface ScheduleTableViewProps {
  sessions: LiveSession[];
  hostsById: Record<string, HostProfile>;
  conflictsMap: Map<string, SessionConflict[]>;
  weekLabel: string;
  onSelectSession: (session: LiveSession) => void;
  onDuplicateSession: (session: LiveSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onCreateNew: () => void;
  onExportCSV: () => void;
  readOnly?: boolean;
}

type SortKey = 'date' | 'host' | 'account' | 'store' | 'hours';

export const ScheduleTableView: React.FC<ScheduleTableViewProps> = ({
  sessions,
  hostsById,
  conflictsMap,
  weekLabel,
  onSelectSession,
  onDuplicateSession,
  onDeleteSession,
  onCreateNew,
  onExportCSV,
  readOnly = false,
}) => {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortAsc, setSortAsc] = useState(true);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? sessions.filter((s) => {
          const hostNames = getSessionHostsLabel(s, hostsById).toLowerCase();
          const accountName = ACCOUNTS[s.account].name.toLowerCase();
          const networkName = NETWORKS[s.network].name.toLowerCase();
          const storeName = s.store.toLowerCase();
          const notes = (s.notes || '').toLowerCase();
          return (
            hostNames.includes(q) ||
            accountName.includes(q) ||
            networkName.includes(q) ||
            storeName.includes(q) ||
            notes.includes(q) ||
            s.date.includes(q)
          );
        })
      : [...sessions];

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'date') {
        cmp = a.date.localeCompare(b.date);
        if (cmp === 0) cmp = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
      } else if (sortKey === 'host') {
        const ha = getSessionHostsLabel(a, hostsById);
        const hb = getSessionHostsLabel(b, hostsById);
        cmp = ha.localeCompare(hb);
      } else if (sortKey === 'account') {
        cmp = `${a.account}-${a.network}`.localeCompare(`${b.account}-${b.network}`);
      } else if (sortKey === 'store') {
        cmp = a.store.localeCompare(b.store);
      } else if (sortKey === 'hours') {
        cmp =
          getDurationHours(a.startTime, a.endTime) -
          getDurationHours(b.startTime, b.endTime);
      }
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [sessions, hostsById, search, sortKey, sortAsc]);

  const totalHours = useMemo(
    () =>
      filteredAndSorted.reduce(
        (sum, s) => sum + getDurationHours(s.startTime, s.endTime),
        0
      ),
    [filteredAndSorted]
  );

  const totalCost = useMemo(
    () =>
      filteredAndSorted.reduce(
        (sum, s) => sum + getSessionTotalCost(s, hostsById),
        0
      ),
    [filteredAndSorted, hostsById]
  );

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/90">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar tienda, personal, red o nota..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300 focus:border-slate-900 dark:focus:border-slate-400"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{filteredAndSorted.length} registros</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
              {formatHours(totalHours)}
            </span>
            {!readOnly && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrencyPEN(totalCost)}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onExportCSV}
            disabled={sessions.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={`Exportar semana ${weekLabel} a CSV para Excel`}
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel (CSV)
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredAndSorted.length === 0 ? (
        <div className="py-16 px-6 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {sessions.length === 0
              ? 'No hay transmisiones programadas en esta semana'
              : 'Ningún live coincide con los filtros o búsqueda actual'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            {sessions.length === 0
              ? 'Programa el primer live para CasaLinda o MultiMark en TikTok, Instagram o Facebook.'
              : 'Prueba limpiando la búsqueda o ajustando los filtros laterales.'}
          </p>
          {sessions.length === 0 && !readOnly && (
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Programar primer live
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Día y Horario
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('account')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Cuenta y Red
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('host')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Personal
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('store')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Tienda
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('hours')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer ml-auto"
                  >
                    Horas
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                {!readOnly && <th className="py-2.5 px-3 text-right">Importe</th>}
                <th className="py-2.5 px-3">Control de cruce</th>
                {!readOnly && <th className="py-2.5 px-4 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {filteredAndSorted.map((session) => {
                const primaryHost = hostsById[session.hostId];
                const secondaryHost =
                  session.secondaryHostId && session.secondaryHostId !== session.hostId
                    ? hostsById[session.secondaryHostId]
                    : undefined;
                const hours = getDurationHours(session.startTime, session.endTime);
                const hostIds = getSessionHostIds(session);
                const anyPaid = hostIds.some((id) => {
                  const h = hostsById[id];
                  return h && h.isPaid !== false;
                });
                const amount = getSessionTotalCost(session, hostsById);
                const styles = getAccountStyles(session.account);
                const conflicts = conflictsMap.get(session.id) || [];
                const hasError = conflicts.some((c) => c.severity === 'error');
                const hasWarning = !hasError && conflicts.length > 0;

                return (
                  <tr
                    key={session.id}
                    className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/50 transition-colors ${
                      hasError ? 'bg-red-50/40 dark:bg-red-950/30' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {formatShortDateES(session.date)}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {session.startTime} – {session.endTime}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5 text-xs">
                        <span className={`font-semibold ${styles.text}`}>
                          {ACCOUNTS[session.account].name}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                          <NetworkIcon network={session.network} className="w-3.5 h-3.5" />
                          {NETWORKS[session.network].name}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <div>{primaryHost?.name || 'Sin asignar'}</div>
                      {secondaryHost && (
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          + {secondaryHost.name}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                      <div>{session.store}</div>
                      {session.notes && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-[180px]">
                          {session.notes}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatHours(hours)}
                    </td>

                    {!readOnly && (
                      <td className="py-2.5 px-3 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap">
                        {anyPaid ? (
                          <span className="text-slate-900 dark:text-slate-100">
                            {formatCurrencyPEN(amount)}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-500 font-sans font-normal">
                            Sin pago
                          </span>
                        )}
                      </td>
                    )}

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {hasError ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-400"
                          title={conflicts[0]?.message}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Cruce detectado
                        </span>
                      ) : hasWarning ? (
                        <span
                          className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400"
                          title={conflicts[0]?.message}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Doble turno
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          Sin cruce
                        </span>
                      )}
                    </td>

                    {!readOnly && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectSession(session)}
                            title="Editar live"
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateSession(session)}
                            title="Duplicar al día siguiente"
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSession(session.id)}
                            title="Eliminar live"
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
