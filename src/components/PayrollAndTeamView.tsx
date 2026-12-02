import React, { useMemo, useRef, useState } from 'react';
import { Check, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { ExperienceTier, HostProfile, LiveSession } from '../types/schedule';
import {
  formatCurrencyPEN,
  formatHours,
  getDurationHours,
} from '../utils/scheduleUtils';

interface PayrollAndTeamViewProps {
  weekSessions: LiveSession[];
  monthSessions: LiveSession[];
  weekLabel: string;
  monthLabel: string;
  monthShortLabel: string;
  hosts: HostProfile[];
  stores: string[];
  onAddHost: (host: Omit<HostProfile, 'id'>) => void;
  onUpdateHost: (host: HostProfile) => void;
  onDeleteHost: (hostId: string) => void;
  onAddStore: (storeName: string) => void;
  onDeleteStore: (storeName: string) => void;
}

const HostNameInput: React.FC<{
  value: string;
  onCommit: (nextName: string) => void;
}> = ({ value, onCommit }) => {
  const [draft, setDraft] = useState(value);

  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    const trimmed = draft.trim().slice(0, 80);
    if (!trimmed) {
      setDraft(value);
      return;
    }
    if (trimmed !== value) {
      onCommit(trimmed);
    }
  };

  return (
    <div className="relative inline-flex items-center">
      <input
        type="text"
        maxLength={80}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
          } else if (e.key === 'Escape') {
            setDraft(value);
            e.currentTarget.blur();
          }
        }}
        aria-label={`Editar nombre de ${value}`}
        className="w-48 pr-7 pl-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300 focus:border-slate-900 dark:focus:border-slate-400"
      />
      <Pencil
        className="w-3 h-3 text-slate-400 dark:text-slate-500 absolute right-2.5 pointer-events-none"
        aria-hidden="true"
      />
    </div>
  );
};

export const PayrollAndTeamView: React.FC<PayrollAndTeamViewProps> = ({
  weekSessions,
  monthSessions,
  weekLabel,
  monthLabel,
  monthShortLabel,
  hosts,
  stores,
  onAddHost,
  onUpdateHost,
  onDeleteHost,
  onAddStore,
  onDeleteStore,
}) => {
  const [periodMode, setPeriodMode] = useState<'week' | 'month'>('week');
  const [newHostName, setNewHostName] = useState('');
  const [newHostExp, setNewHostExp] = useState<ExperienceTier>('con_experiencia');
  const [newHostPaid, setNewHostPaid] = useState(true);
  const [newHostRate, setNewHostRate] = useState('20');
  const [newStoreName, setNewStoreName] = useState('');

  // Inline quick-add state right inside the Personal table
  const [isAddingInline, setIsAddingInline] = useState(false);
  const [inlineName, setInlineName] = useState('');
  const [inlineExp, setInlineExp] = useState<ExperienceTier>('con_experiencia');
  const [inlinePaid, setInlinePaid] = useState(true);
  const [inlineRate, setInlineRate] = useState('20');
  const inlineNameRef = useRef<HTMLInputElement>(null);

  const openInlineAdd = () => {
    setIsAddingInline(true);
    setInlineName('');
    setInlineExp('con_experiencia');
    setInlinePaid(true);
    setInlineRate('20');
    setTimeout(() => inlineNameRef.current?.focus(), 0);
  };

  const cancelInlineAdd = () => {
    setIsAddingInline(false);
    setInlineName('');
  };

  const commitInlineAdd = () => {
    const trimmed = inlineName.trim().slice(0, 80);
    if (!trimmed) {
      inlineNameRef.current?.focus();
      return;
    }
    const rate = inlinePaid ? Math.max(0, Number(inlineRate) || 0) : 0;
    onAddHost({
      name: trimmed,
      experience: inlineExp,
      hourlyRate: rate,
      isPaid: inlinePaid,
      active: true,
    });
    setIsAddingInline(false);
    setInlineName('');
  };

  const activeSessions = periodMode === 'week' ? weekSessions : monthSessions;

  const payrollRows = useMemo(() => {
    return hosts.map((host) => {
      const hostSessions = activeSessions.filter(
        (s) => s.hostId === host.id || s.secondaryHostId === host.id
      );
      let casalindaHours = 0;
      let multimarkHours = 0;

      for (const s of hostSessions) {
        const hrs = getDurationHours(s.startTime, s.endTime);
        if (s.account === 'casalinda') casalindaHours += hrs;
        else multimarkHours += hrs;
      }

      const totalHours = casalindaHours + multimarkHours;
      const isPaid = host.isPaid !== false;
      const totalPay = isPaid ? totalHours * host.hourlyRate : 0;

      return {
        host,
        isPaid,
        sessionCount: hostSessions.length,
        casalindaHours,
        multimarkHours,
        totalHours,
        totalPay,
      };
    });
  }, [hosts, activeSessions]);

  const totals = useMemo(() => {
    return payrollRows.reduce(
      (acc, row) => ({
        sessions: acc.sessions + row.sessionCount,
        casalindaHours: acc.casalindaHours + row.casalindaHours,
        multimarkHours: acc.multimarkHours + row.multimarkHours,
        totalHours: acc.totalHours + row.totalHours,
        totalPay: acc.totalPay + row.totalPay,
      }),
      { sessions: 0, casalindaHours: 0, multimarkHours: 0, totalHours: 0, totalPay: 0 }
    );
  }, [payrollRows]);

  const handleCreateHost = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newHostName.trim();
    if (!trimmed) return;
    const rate = newHostPaid ? Math.max(0, Number(newHostRate) || 0) : 0;
    onAddHost({
      name: trimmed,
      experience: newHostExp,
      hourlyRate: rate,
      isPaid: newHostPaid,
      active: true,
    });
    setNewHostName('');
    setNewHostPaid(true);
    setNewHostRate('20');
  };

  const handleCreateStore = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStoreName.trim();
    if (!trimmed) return;
    if (!stores.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      onAddStore(trimmed);
    }
    setNewStoreName('');
  };

  return (
    <div className="space-y-6">
      {/* Payroll & Editable Team Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 bg-slate-50/60 dark:bg-slate-900/90">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {periodMode === 'week'
                ? `Personal, nombres y pagos · Semana (${weekLabel})`
                : `Personal, nombres y pagos · ${monthLabel}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Edita directamente el nombre de las chicas, su tarifa por hora en soles (S/) o marca si es personal sin pago. Los nombres se actualizan en todo el calendario al instante.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openInlineAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Agregar personal
            </button>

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
                Todo {monthShortLabel}
              </button>
            </div>

            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {periodMode === 'week' ? 'Total semana' : `Total ${monthShortLabel}`}
              </div>
              <div className="text-lg font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrencyPEN(totals.totalPay)}
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[940px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-5">Nombre (editable)</th>
                <th className="py-3 px-3">Experiencia</th>
                <th className="py-3 px-3">Pago</th>
                <th className="py-3 px-3 text-right">Lives</th>
                <th className="py-3 px-3 text-right text-crimson-700 dark:text-crimson-300">
                  CasaLinda
                </th>
                <th className="py-3 px-3 text-right text-periwinkle-700 dark:text-periwinkle-300">
                  MultiMark
                </th>
                <th className="py-3 px-3 text-right">Horas</th>
                <th className="py-3 px-3 text-right">Tarifa / hora</th>
                <th className="py-3 px-3 text-right">
                  {periodMode === 'week' ? 'Importe semanal' : `Importe ${monthShortLabel}`}
                </th>
                <th className="py-3 px-4 text-right">Quitar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
              {payrollRows.map(
                ({
                  host,
                  isPaid,
                  sessionCount,
                  casalindaHours,
                  multimarkHours,
                  totalHours,
                  totalPay,
                }) => (
                  <tr
                    key={host.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    {/* Inline Editable Name */}
                    <td className="py-2.5 px-5 whitespace-nowrap">
                      <HostNameInput
                        value={host.name}
                        onCommit={(nextName) =>
                          onUpdateHost({
                            ...host,
                            name: nextName,
                          })
                        }
                      />
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <select
                        value={host.experience}
                        onChange={(e) =>
                          onUpdateHost({
                            ...host,
                            experience: e.target.value as ExperienceTier,
                          })
                        }
                        className="text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                      >
                        <option value="con_experiencia">Con experiencia</option>
                        <option value="sin_experiencia">Sin experiencia</option>
                      </select>
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <select
                        value={isPaid ? 'paid' : 'unpaid'}
                        onChange={(e) => {
                          const nextPaid = e.target.value === 'paid';
                          onUpdateHost({
                            ...host,
                            isPaid: nextPaid,
                            hourlyRate: nextPaid
                              ? host.hourlyRate > 0
                                ? host.hourlyRate
                                : 20
                              : 0,
                          });
                        }}
                        aria-label={`Tipo de remuneración para ${host.name}`}
                        className="text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                      >
                        <option value="paid">Con pago</option>
                        <option value="unpaid">Sin pago</option>
                      </select>
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {sessionCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-crimson-700 dark:text-crimson-300 tabular-nums">
                      {formatHours(casalindaHours)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs text-periwinkle-700 dark:text-periwinkle-300 tabular-nums">
                      {formatHours(multimarkHours)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatHours(totalHours)}
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {isPaid ? (
                        <div className="inline-flex items-center gap-1 justify-end">
                          <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                            S/
                          </span>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={host.hourlyRate}
                            onChange={(e) =>
                              onUpdateHost({
                                ...host,
                                hourlyRate: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            aria-label={`Tarifa por hora de ${host.name}`}
                            className="w-20 text-right font-mono text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          Sin pago
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap">
                      {isPaid ? (
                        <span className="text-slate-900 dark:text-slate-100">
                          {formatCurrencyPEN(totalPay)}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500 font-normal">
                          S/ 0.00
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteHost(host.id)}
                        disabled={hosts.length <= 1}
                        title={
                          hosts.length <= 1
                            ? 'Debe existir al menos un integrante'
                            : `Eliminar a ${host.name}`
                        }
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded disabled:opacity-30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              )}
              {isAddingInline && (
                <tr className="bg-crimson-50/50 dark:bg-periwinkle-950/30">
                  <td className="py-2.5 px-5 whitespace-nowrap">
                    <input
                      ref={inlineNameRef}
                      type="text"
                      maxLength={80}
                      value={inlineName}
                      onChange={(e) => setInlineName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitInlineAdd();
                        } else if (e.key === 'Escape') {
                          cancelInlineAdd();
                        }
                      }}
                      placeholder="Nombre (ej. Valeria)"
                      aria-label="Nombre del nuevo personal"
                      className="w-48 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-950 border border-crimson-400 dark:border-periwinkle-400 rounded-md placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-crimson-700 dark:focus:ring-periwinkle-300"
                    />
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <select
                      value={inlineExp}
                      onChange={(e) => setInlineExp(e.target.value as ExperienceTier)}
                      aria-label="Experiencia del nuevo personal"
                      className="text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                    >
                      <option value="con_experiencia">Con experiencia</option>
                      <option value="sin_experiencia">Sin experiencia</option>
                    </select>
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <select
                      value={inlinePaid ? 'paid' : 'unpaid'}
                      onChange={(e) => setInlinePaid(e.target.value === 'paid')}
                      aria-label="Tipo de pago del nuevo personal"
                      className="text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                    >
                      <option value="paid">Con pago</option>
                      <option value="unpaid">Sin pago</option>
                    </select>
                  </td>

                  <td
                    colSpan={4}
                    className="py-2.5 px-3 text-right text-xs text-slate-400 dark:text-slate-500 italic"
                  >
                    Nuevo integrante
                  </td>

                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {inlinePaid ? (
                      <div className="inline-flex items-center gap-1 justify-end">
                        <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">
                          S/
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={inlineRate}
                          onChange={(e) => setInlineRate(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitInlineAdd();
                            } else if (e.key === 'Escape') {
                              cancelInlineAdd();
                            }
                          }}
                          aria-label="Tarifa por hora del nuevo personal"
                          className="w-20 text-right font-mono text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-2 py-1.5 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        Sin pago
                      </span>
                    )}
                  </td>

                  <td colSpan={2} className="py-2.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      <button
                        type="button"
                        onClick={commitInlineAdd}
                        disabled={!inlineName.trim()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={cancelInlineAdd}
                        aria-label="Cancelar"
                        title="Cancelar"
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 font-semibold text-xs text-slate-900 dark:text-slate-100">
                <td className="py-3 px-5" colSpan={3}>
                  <div className="flex flex-wrap items-center gap-3">
                    <span>Total equipo ({hosts.length})</span>
                    {!isAddingInline && (
                      <button
                        type="button"
                        onClick={openInlineAdd}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-crimson-700 dark:text-periwinkle-300 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Añadir personal
                      </button>
                    )}
                  </div>
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {totals.sessions}
                </td>
                <td className="py-3 px-3 text-right font-mono text-crimson-700 dark:text-crimson-300 tabular-nums">
                  {formatHours(totals.casalindaHours)}
                </td>
                <td className="py-3 px-3 text-right font-mono text-periwinkle-700 dark:text-periwinkle-300 tabular-nums">
                  {formatHours(totals.multimarkHours)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums">
                  {formatHours(totals.totalHours)}
                </td>
                <td className="py-3 px-3 text-right text-slate-400 dark:text-slate-500">—</td>
                <td className="py-3 px-3 text-right font-mono text-sm tabular-nums">
                  {formatCurrencyPEN(totals.totalPay)}
                </td>
                <td className="py-3 px-4" />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Two-Column Management Area: Add Host + Manage Stores */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Add new host */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Agregar personal para lives
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Añade presentadoras adicionales con su tarifa por hora o como personal interno sin pago.
            </p>

            <form onSubmit={handleCreateHost} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nombre del personal
                </label>
                <input
                  type="text"
                  value={newHostName}
                  onChange={(e) => setNewHostName(e.target.value)}
                  placeholder="Ej. Valeria, Camila..."
                  required
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Experiencia
                  </label>
                  <select
                    value={newHostExp}
                    onChange={(e) => setNewHostExp(e.target.value as ExperienceTier)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                  >
                    <option value="con_experiencia">Con experiencia</option>
                    <option value="sin_experiencia">Sin experiencia</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tarifa por hora (S/)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    disabled={!newHostPaid}
                    value={newHostPaid ? newHostRate : '0'}
                    onChange={(e) => setNewHostRate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 tabular-nums disabled:bg-slate-50 dark:disabled:bg-slate-800/50 disabled:text-slate-400 dark:disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newHostPaid}
                  onChange={(e) => setNewHostPaid(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
                Recibe pago por hora
              </label>

              <div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Agregar al equipo
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Manage Stores */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Tiendas y locales ({stores.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Locales disponibles al programar un live. Se verifica que una misma persona no sea asignada a dos tiendas al mismo tiempo.
            </p>

            <form onSubmit={handleCreateStore} className="mt-4 flex gap-2">
              <input
                type="text"
                value={newStoreName}
                onChange={(e) => setNewStoreName(e.target.value)}
                placeholder="Nueva tienda (ej. Miraflores, Gamarra...)"
                className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir
              </button>
            </form>

            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/70 border-t border-slate-100 dark:border-slate-800">
              {stores.map((store) => {
                const countInPeriod = activeSessions.filter((s) => s.store === store).length;
                return (
                  <li
                    key={store}
                    className="py-2 flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {store}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums whitespace-nowrap">
                        {countInPeriod} {countInPeriod === 1 ? 'live' : 'lives'}{' '}
                        {periodMode === 'week' ? 'esta semana' : `en ${monthShortLabel}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteStore(store)}
                      disabled={stores.length <= 1}
                      title={`Quitar ${store}`}
                      className="p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
};
