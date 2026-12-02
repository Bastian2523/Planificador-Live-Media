import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AttendanceLog, HostProfile, LiveSession } from '../types/schedule';
import {
  exportAttendanceCSV,
  formatCurrencyPEN,
  formatDateISO,
  formatDurationHM,
  formatShortDateES,
  getAttendanceDurationHours,
  getDurationHours,
  timeToMinutes,
} from '../utils/scheduleUtils';

interface AttendanceTrackerViewProps {
  logs: AttendanceLog[];
  weekDates: string[];
  weekLabel: string;
  monthBounds: {
    startISO: string;
    endISO: string;
    label: string;
    shortLabel: string;
  };
  weekSessions: LiveSession[];
  monthSessions: LiveSession[];
  hosts: HostProfile[];
  hostsById: Record<string, HostProfile>;
  stores: string[];
  onCreateLog: (log: Omit<AttendanceLog, 'id'>) => void;
  onUpdateLog: (log: AttendanceLog) => void;
  onDeleteLog: (logId: string) => void;
  onUpdateHost: (host: HostProfile) => void;
  onDeleteHost: (hostId: string) => void;
  readOnly?: boolean;
}

function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const AttendanceTrackerView: React.FC<AttendanceTrackerViewProps> = ({
  logs,
  weekDates,
  weekLabel,
  monthBounds,
  weekSessions,
  monthSessions,
  hosts,
  hostsById,
  stores,
  onCreateLog,
  onUpdateLog,
  onDeleteLog,
  onUpdateHost,
  onDeleteHost,
  readOnly = false,
}) => {
  const [periodMode, setPeriodMode] = useState<'week' | 'month'>('week');
  const [selectedHostFilter, setSelectedHostFilter] = useState<string>('all');

  // New log form state
  const defaultDate = useMemo(() => {
    const today = formatDateISO(new Date());
    return weekDates.includes(today) ? today : weekDates[0];
  }, [weekDates]);

  const [hostId, setHostId] = useState<string>(() => hosts[0]?.id || '');
  const [date, setDate] = useState<string>(defaultDate);
  const [checkIn, setCheckIn] = useState<string>('09:00');
  const [checkOut, setCheckOut] = useState<string>('');
  const [breakMinutes, setBreakMinutes] = useState<string>('0');
  const [store, setStore] = useState<string>(stores[0] || '');
  const [notes, setNotes] = useState<string>('');

  // Keep valid hostId if hosts list updates
  React.useEffect(() => {
    if (hosts.length > 0 && !hosts.some((h) => h.id === hostId)) {
      setHostId(hosts[0].id);
    }
  }, [hosts, hostId]);

  React.useEffect(() => {
    setDate(defaultDate);
  }, [defaultDate]);

  // Inline edit state for detailed attendance logs
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<AttendanceLog | null>(null);

  // Inline edit & delete confirmation state for summary table rows (hosts)
  const [editingHostId, setEditingHostId] = useState<string | null>(null);
  const [hostEditDraft, setHostEditDraft] = useState<{
    name: string;
    isPaid: boolean;
    hourlyRate: string;
  } | null>(null);
  const [confirmDeleteHostId, setConfirmDeleteHostId] = useState<string | null>(null);

  const weekDateSet = useMemo(() => new Set(weekDates), [weekDates]);

  const periodLogsAll = useMemo(() => {
    return logs.filter((log) => {
      if (periodMode === 'week') {
        return weekDateSet.has(log.date);
      }
      return log.date >= monthBounds.startISO && log.date <= monthBounds.endISO;
    });
  }, [logs, periodMode, weekDateSet, monthBounds]);

  const filteredLogs = useMemo(() => {
    const list =
      selectedHostFilter === 'all'
        ? periodLogsAll
        : periodLogsAll.filter((l) => l.hostId === selectedHostFilter);

    return [...list].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return timeToMinutes(b.checkIn) - timeToMinutes(a.checkIn);
    });
  }, [periodLogsAll, selectedHostFilter]);

  const periodSessions = periodMode === 'week' ? weekSessions : monthSessions;

  // Per-host summary comparing Attendance hours vs Scheduled Live hours
  const hostSummaryRows = useMemo(() => {
    return hosts.map((host) => {
      const hostLogs = periodLogsAll.filter((l) => l.hostId === host.id);
      const openShifts = hostLogs.filter((l) => !l.checkOut).length;
      const attendanceHours = hostLogs.reduce(
        (sum, l) => sum + getAttendanceDurationHours(l.checkIn, l.checkOut, l.breakMinutes),
        0
      );
      const liveHours = periodSessions
        .filter((s) => s.hostId === host.id || s.secondaryHostId === host.id)
        .reduce((sum, s) => sum + getDurationHours(s.startTime, s.endTime), 0);

      const isPaid = host.isPaid !== false;
      const attendancePay = isPaid ? attendanceHours * host.hourlyRate : 0;

      return {
        host,
        isPaid,
        shiftCount: hostLogs.length,
        openShifts,
        attendanceHours: Math.round(attendanceHours * 100) / 100,
        liveHours: Math.round(liveHours * 100) / 100,
        attendancePay,
      };
    });
  }, [hosts, periodLogsAll, periodSessions]);

  const totals = useMemo(() => {
    return hostSummaryRows.reduce(
      (acc, r) => ({
        shifts: acc.shifts + r.shiftCount,
        openShifts: acc.openShifts + r.openShifts,
        attendanceHours: Math.round((acc.attendanceHours + r.attendanceHours) * 100) / 100,
        liveHours: Math.round((acc.liveHours + r.liveHours) * 100) / 100,
        attendancePay: acc.attendancePay + r.attendancePay,
      }),
      { shifts: 0, openShifts: 0, attendanceHours: 0, liveHours: 0, attendancePay: 0 }
    );
  }, [hostSummaryRows]);

  const invalidFormRange =
    Boolean(checkOut) && timeToMinutes(checkOut) <= timeToMinutes(checkIn);

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !hostId || !date || !checkIn || invalidFormRange) return;

    onCreateLog({
      hostId,
      date,
      checkIn,
      checkOut: checkOut || undefined,
      breakMinutes: Math.max(0, Math.min(480, Math.round(Number(breakMinutes) || 0))),
      store: store || undefined,
      notes: notes.trim() || undefined,
    });

    setCheckOut('');
    setBreakMinutes('0');
    setNotes('');
  };

  const handleQuickClockInNow = () => {
    if (readOnly || !hostId) return;
    const nowTime = getCurrentTimeHHMM();
    const todayISO = formatDateISO(new Date());
    onCreateLog({
      hostId,
      date: todayISO,
      checkIn: nowTime,
      checkOut: undefined,
      breakMinutes: 0,
      store: store || undefined,
      notes: notes.trim() || undefined,
    });
    setNotes('');
  };

  const handleQuickClockOutNow = (log: AttendanceLog) => {
    if (readOnly) return;
    const nowTime = getCurrentTimeHHMM();
    const safeOut =
      timeToMinutes(nowTime) > timeToMinutes(log.checkIn) ? nowTime : '23:59';
    onUpdateLog({
      ...log,
      checkOut: safeOut,
    });
  };

  const startEdit = (log: AttendanceLog) => {
    setEditingId(log.id);
    setEditDraft({ ...log });
  };

  const saveEdit = () => {
    if (!editDraft) return;
    if (
      editDraft.checkOut &&
      timeToMinutes(editDraft.checkOut) <= timeToMinutes(editDraft.checkIn)
    ) {
      return;
    }
    onUpdateLog({
      ...editDraft,
      breakMinutes: Math.max(0, Math.min(480, Math.round(Number(editDraft.breakMinutes) || 0))),
      notes: editDraft.notes?.trim() || undefined,
    });
    setEditingId(null);
    setEditDraft(null);
  };

  const startEditHost = (host: HostProfile) => {
    setConfirmDeleteHostId(null);
    setEditingHostId(host.id);
    setHostEditDraft({
      name: host.name,
      isPaid: host.isPaid !== false,
      hourlyRate: String(host.hourlyRate ?? 0),
    });
  };

  const cancelEditHost = () => {
    setEditingHostId(null);
    setHostEditDraft(null);
  };

  const saveEditHost = (host: HostProfile) => {
    if (!hostEditDraft) return;
    const trimmedName = hostEditDraft.name.trim().slice(0, 80);
    if (!trimmedName) return;
    const parsedRate = hostEditDraft.isPaid
      ? Math.max(0, Number(hostEditDraft.hourlyRate) || 0)
      : 0;
    onUpdateHost({
      ...host,
      name: trimmedName,
      isPaid: hostEditDraft.isPaid,
      hourlyRate: parsedRate,
    });
    setEditingHostId(null);
    setHostEditDraft(null);
  };

  const handleClearHostLogsInPeriod = (targetHostId: string) => {
    const toDelete = periodLogsAll.filter((l) => l.hostId === targetHostId);
    for (const log of toDelete) {
      onDeleteLog(log.id);
    }
    setConfirmDeleteHostId(null);
  };

  const handleConfirmDeleteHost = (targetHostId: string) => {
    if (hosts.length <= 1) return;
    onDeleteHost(targetHostId);
    if (selectedHostFilter === targetHostId) {
      setSelectedHostFilter('all');
    }
    setConfirmDeleteHostId(null);
  };

  const periodLabel = periodMode === 'week' ? weekLabel : monthBounds.label;

  return (
    <div className="space-y-6">
      {/* Quick Clock-In / Manual Registration Card */}
      {!readOnly && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/90">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Registrar ingreso y salida
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Registra el horario real de ingreso y salida de Mirian o cualquier integrante por horas. Puedes dejar la salida vacía y marcarla al terminar el turno.
              </p>
            </div>
            <button
              type="button"
              onClick={handleQuickClockInNow}
              disabled={!hostId}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Marcar ingreso ahora ({getCurrentTimeHHMM()})
            </button>
          </div>

          <form onSubmit={handleSubmitNew} className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Personal
                </label>
                <select
                  value={hostId}
                  onChange={(e) => setHostId(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                >
                  {hosts.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.isPaid === false ? 'Sin pago' : `S/ ${h.hourlyRate}/h`})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Hora ingreso
                </label>
                <input
                  type="time"
                  value={checkIn}
                  onChange={(e) => setCheckIn(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Hora salida (opc.)
                </label>
                <input
                  type="time"
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Descanso (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  step={5}
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tienda (opcional)
                </label>
                <select
                  value={store}
                  onChange={(e) => setStore(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                >
                  <option value="">Sin especificar</option>
                  {stores.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Observaciones (opcional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Turno tarde, apoyo campaña..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                {invalidFormRange && (
                  <span className="text-xs text-red-600 dark:text-red-400">
                    La salida debe ser posterior al ingreso
                  </span>
                )}
                <button
                  type="submit"
                  disabled={!hostId || !date || !checkIn || invalidFormRange}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Guardar registro
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Per-Person Hours Summary (Attendance vs Scheduled Lives) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/90">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Resumen de horas registradas · {periodLabel}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compara las horas reales de ingreso/salida frente a las horas programadas en lives.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPeriodMode('week')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  periodMode === 'week'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Semana actual
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('month')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  periodMode === 'month'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Todo {monthBounds.shortLabel}
              </button>
            </div>

            <button
              type="button"
              onClick={() => exportAttendanceCSV(filteredLogs, hostsById, periodLabel)}
              disabled={filteredLogs.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Personal</th>
                <th className="py-2.5 px-3 text-right">Turnos</th>
                <th className="py-2.5 px-3 text-right">Horas asistencia</th>
                <th className="py-2.5 px-3 text-right">Horas en lives</th>
                {!readOnly && <th className="py-2.5 px-3 text-right">Tarifa / h</th>}
                {!readOnly && <th className="py-2.5 px-3 text-right">Importe asistencia</th>}
                {!readOnly && <th className="py-2.5 px-4 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              {hostSummaryRows.map((row) => {
                const isEditingHost = editingHostId === row.host.id && hostEditDraft;
                const isConfirmingDelete = confirmDeleteHostId === row.host.id;

                return (
                  <tr
                    key={row.host.id}
                    onClick={() => {
                      if (isEditingHost || isConfirmingDelete) return;
                      setSelectedHostFilter((prev) =>
                        prev === row.host.id ? 'all' : row.host.id
                      );
                    }}
                    className={`transition-colors ${
                      isEditingHost
                        ? 'bg-crimson-50/45 dark:bg-periwinkle-950/35'
                        : selectedHostFilter === row.host.id
                          ? 'bg-crimson-50/60 dark:bg-periwinkle-950/35 cursor-pointer'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer'
                    }`}
                  >
                    <td className="py-2.5 px-5 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {isEditingHost && hostEditDraft ? (
                        <input
                          type="text"
                          maxLength={80}
                          value={hostEditDraft.name}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            setHostEditDraft({ ...hostEditDraft, name: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveEditHost(row.host);
                            } else if (e.key === 'Escape') {
                              cancelEditHost();
                            }
                          }}
                          aria-label={`Editar nombre de ${row.host.name}`}
                          className="w-44 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-crimson-400 dark:border-periwinkle-400 rounded focus:outline-none focus:ring-2 focus:ring-crimson-700 dark:focus:ring-periwinkle-300"
                        />
                      ) : (
                        <>
                          <span>{row.host.name}</span>
                          {row.openShifts > 0 && (
                            <span className="ml-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                              · En turno
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {row.shiftCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-crimson-700 dark:text-periwinkle-300 tabular-nums">
                      {formatDurationHM(row.attendanceHours)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {formatDurationHM(row.liveHours)}
                    </td>
                    {!readOnly && (
                      <td
                        className="py-2.5 px-3 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap"
                        onClick={(e) => {
                          if (isEditingHost) e.stopPropagation();
                        }}
                      >
                        {isEditingHost && hostEditDraft ? (
                          <div className="inline-flex items-center justify-end gap-1.5 font-sans">
                            <select
                              value={hostEditDraft.isPaid ? 'paid' : 'unpaid'}
                              onChange={(e) => {
                                const nextPaid = e.target.value === 'paid';
                                setHostEditDraft({
                                  ...hostEditDraft,
                                  isPaid: nextPaid,
                                  hourlyRate:
                                    nextPaid && Number(hostEditDraft.hourlyRate) <= 0
                                      ? '20'
                                      : hostEditDraft.hourlyRate,
                                });
                              }}
                              aria-label="Tipo de pago"
                              className="px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
                            >
                              <option value="paid">Con pago</option>
                              <option value="unpaid">Sin pago</option>
                            </select>
                            {hostEditDraft.isPaid && (
                              <div className="inline-flex items-center gap-1">
                                <span className="text-xs text-slate-400 font-mono">S/</span>
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={hostEditDraft.hourlyRate}
                                  onChange={(e) =>
                                    setHostEditDraft({
                                      ...hostEditDraft,
                                      hourlyRate: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      saveEditHost(row.host);
                                    } else if (e.key === 'Escape') {
                                      cancelEditHost();
                                    }
                                  }}
                                  aria-label="Tarifa por hora"
                                  className="w-16 text-right font-mono text-xs px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 tabular-nums"
                                />
                              </div>
                            )}
                          </div>
                        ) : row.isPaid ? (
                          `S/ ${row.host.hourlyRate}`
                        ) : (
                          'Sin pago'
                        )}
                      </td>
                    )}
                    {!readOnly && (
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {isEditingHost && hostEditDraft
                          ? hostEditDraft.isPaid
                            ? formatCurrencyPEN(
                                row.attendanceHours *
                                  Math.max(0, Number(hostEditDraft.hourlyRate) || 0)
                              )
                            : 'S/ 0.00'
                          : row.isPaid
                            ? formatCurrencyPEN(row.attendancePay)
                            : 'S/ 0.00'}
                      </td>
                    )}
                    {!readOnly && (
                      <td
                        className="py-2.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isEditingHost ? (
                          <div className="inline-flex items-center gap-1 justify-end">
                            <button
                              type="button"
                              onClick={() => saveEditHost(row.host)}
                              disabled={!hostEditDraft?.name.trim()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 hover:bg-crimson-800 dark:hover:bg-periwinkle-200 rounded disabled:opacity-40 transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditHost}
                              title="Cancelar"
                              aria-label="Cancelar edición"
                              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1 justify-end flex-wrap">
                            {row.shiftCount > 0 && (
                              <button
                                type="button"
                                onClick={() => handleClearHostLogsInPeriod(row.host.id)}
                                className="px-2 py-1 text-[11px] font-semibold text-crimson-700 dark:text-periwinkle-300 bg-crimson-50 dark:bg-periwinkle-950/60 border border-crimson-200 dark:border-periwinkle-500/40 rounded hover:bg-crimson-100 dark:hover:bg-periwinkle-950 transition-colors cursor-pointer"
                              >
                                Borrar turnos ({row.shiftCount})
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteHost(row.host.id)}
                              disabled={hosts.length <= 1}
                              title={
                                hosts.length <= 1
                                  ? 'Debe existir al menos un integrante'
                                  : `Eliminar a ${row.host.name} del equipo`
                              }
                              className="px-2 py-1 text-[11px] font-semibold text-slate-50 bg-crimson-700 hover:bg-crimson-800 rounded disabled:opacity-40 transition-colors cursor-pointer"
                            >
                              {row.shiftCount > 0 ? 'Quitar personal' : 'Sí, eliminar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteHostId(null)}
                              title="Cancelar"
                              aria-label="Cancelar eliminación"
                              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 justify-end">
                            <button
                              type="button"
                              onClick={() => startEditHost(row.host)}
                              title={`Editar a ${row.host.name}`}
                              aria-label={`Editar a ${row.host.name}`}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingHostId(null);
                                setHostEditDraft(null);
                                setConfirmDeleteHostId(row.host.id);
                              }}
                              disabled={hosts.length <= 1 && row.shiftCount === 0}
                              title={
                                hosts.length <= 1 && row.shiftCount === 0
                                  ? 'Debe existir al menos un integrante'
                                  : `Eliminar a ${row.host.name}`
                              }
                              aria-label={`Eliminar a ${row.host.name}`}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded disabled:opacity-30 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-semibold text-xs text-slate-900 dark:text-slate-100">
                <td className="py-3 px-5">Total equipo ({hosts.length})</td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">{totals.shifts}</td>
                <td className="py-3 px-3 text-right font-mono text-crimson-700 dark:text-periwinkle-300 tabular-nums">
                  {formatDurationHM(totals.attendanceHours)}
                </td>
                <td className="py-3 px-3 text-right font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                  {formatDurationHM(totals.liveHours)}
                </td>
                {!readOnly && (
                  <td className="py-3 px-3 text-right text-slate-400 dark:text-slate-500">—</td>
                )}
                {!readOnly && (
                  <td className="py-3 px-3 text-right font-mono text-sm tabular-nums">
                    {formatCurrencyPEN(totals.attendancePay)}
                  </td>
                )}
                {!readOnly && <td className="py-3 px-4" />}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Detailed Check-in / Check-out Log Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/90">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-crimson-700 dark:text-periwinkle-300" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Historial de ingresos y salidas ({filteredLogs.length})
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="attendance-host-filter"
              className="text-xs text-slate-500 dark:text-slate-400"
            >
              Filtrar:
            </label>
            <select
              id="attendance-host-filter"
              value={selectedHostFilter}
              onChange={(e) => setSelectedHostFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
            >
              <option value="all">Todo el personal</option>
              {hosts.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-12 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No hay registros de ingreso y salida en {periodLabel.toLowerCase()}. Usa el formulario superior para registrar el primer turno.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Fecha</th>
                  <th className="py-2.5 px-3">Personal</th>
                  <th className="py-2.5 px-3">Ingreso</th>
                  <th className="py-2.5 px-3">Salida</th>
                  <th className="py-2.5 px-3 text-right">Descanso</th>
                  <th className="py-2.5 px-3 text-right">Horas netas</th>
                  {!readOnly && <th className="py-2.5 px-3 text-right">Importe</th>}
                  <th className="py-2.5 px-3">Tienda / Notas</th>
                  {!readOnly && <th className="py-2.5 px-4 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                {filteredLogs.map((log) => {
                  const isEditing = editingId === log.id && editDraft;
                  const host = hostsById[log.hostId];
                  const netHours = getAttendanceDurationHours(
                    log.checkIn,
                    log.checkOut,
                    log.breakMinutes
                  );
                  const isPaid = host ? host.isPaid !== false : false;
                  const pay = isPaid ? netHours * (host?.hourlyRate ?? 0) : 0;

                  if (isEditing && editDraft) {
                    const invalidEdit =
                      Boolean(editDraft.checkOut) &&
                      timeToMinutes(editDraft.checkOut!) <= timeToMinutes(editDraft.checkIn);
                    return (
                      <tr
                        key={log.id}
                        className="bg-crimson-50/40 dark:bg-periwinkle-950/30"
                      >
                        <td className="py-2 px-4">
                          <input
                            type="date"
                            value={editDraft.date}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, date: e.target.value })
                            }
                            className="px-2 py-1 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={editDraft.hostId}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, hostId: e.target.value })
                            }
                            className="px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          >
                            {hosts.map((h) => (
                              <option key={h.id} value={h.id}>
                                {h.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="time"
                            value={editDraft.checkIn}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, checkIn: e.target.value })
                            }
                            className="px-2 py-1 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="time"
                            value={editDraft.checkOut || ''}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                checkOut: e.target.value || undefined,
                              })
                            }
                            className="px-2 py-1 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          <input
                            type="number"
                            min={0}
                            max={480}
                            step={5}
                            value={editDraft.breakMinutes}
                            onChange={(e) =>
                              setEditDraft({
                                ...editDraft,
                                breakMinutes: Number(e.target.value) || 0,
                              })
                            }
                            className="w-16 text-right px-2 py-1 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-500">
                          {editDraft.checkOut && !invalidEdit
                            ? formatDurationHM(
                                getAttendanceDurationHours(
                                  editDraft.checkIn,
                                  editDraft.checkOut,
                                  editDraft.breakMinutes
                                )
                              )
                            : '—'}
                        </td>
                        {!readOnly && <td className="py-2 px-3 text-right text-slate-400">—</td>}
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={editDraft.notes || ''}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, notes: e.target.value })
                            }
                            placeholder="Notas..."
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                          />
                        </td>
                        <td className="py-2 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={saveEdit}
                              disabled={invalidEdit}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded disabled:opacity-40 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditDraft(null);
                              }}
                              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap font-medium text-slate-900 dark:text-slate-100">
                        {formatShortDateES(log.date)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100">
                        {host?.name || 'Sin asignar'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                        {log.checkIn}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums">
                        {log.checkOut ? (
                          <span className="text-slate-800 dark:text-slate-200">
                            {log.checkOut}
                          </span>
                        ) : !readOnly ? (
                          <button
                            type="button"
                            onClick={() => handleQuickClockOutNow(log)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-crimson-700 dark:text-periwinkle-300 bg-crimson-50 dark:bg-periwinkle-950/50 border border-crimson-200 dark:border-periwinkle-500/40 rounded hover:bg-crimson-100 dark:hover:bg-periwinkle-950/80 transition-colors cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            Marcar salida
                          </button>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400 font-sans font-medium">
                            En turno
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {log.breakMinutes > 0 ? `${log.breakMinutes} min` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {log.checkOut ? formatDurationHM(netHours) : 'En curso'}
                      </td>
                      {!readOnly && (
                        <td className="py-2.5 px-3 text-right font-mono font-medium tabular-nums whitespace-nowrap">
                          {!log.checkOut ? (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          ) : isPaid ? (
                            <span className="text-slate-900 dark:text-slate-100">
                              {formatCurrencyPEN(pay)}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 font-sans">
                              Sin pago
                            </span>
                          )}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 max-w-[220px]">
                        {log.store && (
                          <div className="font-medium text-slate-700 dark:text-slate-300 truncate">
                            {log.store}
                          </div>
                        )}
                        {log.notes && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                            {log.notes}
                          </div>
                        )}
                        {!log.store && !log.notes && (
                          <span className="text-slate-300 dark:text-slate-700">—</span>
                        )}
                      </td>
                      {!readOnly && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(log)}
                              title="Editar registro"
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteLog(log.id)}
                              title="Eliminar registro"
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
      </section>
    </div>
  );
};
