import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Trash2, X } from 'lucide-react';
import {
  AccountId,
  HostProfile,
  LiveSession,
  SocialNetwork,
} from '../types/schedule';
import {
  ACCOUNTS,
  NETWORKS,
  detectConflictsForCandidate,
  formatFullDateES,
  formatHours,
  getChannelLabel,
  getChannelsAvailability,
  getDurationHours,
  timeToMinutes,
} from '../utils/scheduleUtils';
import { NetworkIcon, getAccountStyles } from './ChannelIcons';

export interface LiveFormDraft {
  id?: string;
  date: string;
  startTime: string;
  endTime: string;
  account: AccountId;
  network: SocialNetwork;
  hostId: string;
  secondaryHostId: string;
  store: string;
  notes: string;
  allowMultistream: boolean;
}

interface LiveFormModalProps {
  isOpen: boolean;
  initialDraft: LiveFormDraft;
  allSessions: LiveSession[];
  hosts: HostProfile[];
  hostsById: Record<string, HostProfile>;
  stores: string[];
  onClose: () => void;
  onSave: (session: Omit<LiveSession, 'id'> & { id?: string }) => void;
  onDelete?: (sessionId: string) => void;
  onDuplicateNextDay?: (session: LiveSession) => void;
}

const TIME_OPTIONS: string[] = [];
for (let h = 0; h <= 23; h++) {
  TIME_OPTIONS.push(`${String(h).padStart(2, '0')}:00`);
  TIME_OPTIONS.push(`${String(h).padStart(2, '0')}:30`);
}
TIME_OPTIONS.push('24:00');

export const LiveFormModal: React.FC<LiveFormModalProps> = ({
  isOpen,
  initialDraft,
  allSessions,
  hosts,
  hostsById,
  stores,
  onClose,
  onSave,
  onDelete,
  onDuplicateNextDay,
}) => {
  const [form, setForm] = useState<LiveFormDraft>(initialDraft);

  useEffect(() => {
    setForm(initialDraft);
  }, [initialDraft]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const durationHours = getDurationHours(form.startTime, form.endTime);
  const invalidTimeRange = timeToMinutes(form.endTime) <= timeToMinutes(form.startTime);

  const channelAvailability = useMemo(
    () =>
      getChannelsAvailability(
        form.date,
        form.startTime,
        form.endTime,
        allSessions,
        hostsById,
        form.id
      ),
    [form.date, form.startTime, form.endTime, form.id, allSessions, hostsById]
  );

  const conflicts = useMemo(
    () => detectConflictsForCandidate(form, allSessions, hostsById),
    [form, allSessions, hostsById]
  );

  const blockingErrors = conflicts.filter((c) => c.severity === 'error');
  const warnings = conflicts.filter((c) => c.severity === 'warning');
  const hasChannelConflict = blockingErrors.some((c) => c.type === 'channel_overlap');

  const smartSuggestions = useMemo(() => {
    if (!hasChannelConflict) return [];
    const freeChannels = channelAvailability.filter((c) => c.isFree);
    const sameNetworkOtherAccount = freeChannels.filter(
      (c) => c.network === form.network && c.account !== form.account
    );
    const sameAccountOtherNetwork = freeChannels.filter(
      (c) => c.account === form.account && c.network !== form.network
    );
    return [...sameNetworkOtherAccount, ...sameAccountOtherNetwork].slice(0, 3);
  }, [hasChannelConflict, channelAvailability, form.account, form.network]);

  if (!isOpen) return null;

  const isEditing = Boolean(form.id);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidTimeRange || blockingErrors.length > 0) return;

    const cleanSecondary =
      form.secondaryHostId && form.secondaryHostId !== form.hostId
        ? form.secondaryHostId
        : undefined;

    onSave({
      id: form.id,
      date: form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      account: form.account,
      network: form.network,
      hostId: form.hostId,
      secondaryHostId: cleanSecondary,
      store: form.store,
      notes: form.notes.trim() || undefined,
      allowMultistream: form.allowMultistream,
    });
  };

  const casalindaChannels = channelAvailability.filter((c) => c.account === 'casalinda');
  const multimarkChannels = channelAvailability.filter((c) => c.account === 'multimark');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 dark:bg-black/70 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2
              id="live-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {isEditing ? 'Editar transmisión en vivo' : 'Programar nueva transmisión'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {formatFullDateES(form.date)} · {form.startTime}–{form.endTime}{' '}
              {!invalidTimeRange && `(${formatHours(durationHours)})`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Date & Time Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Fecha
              </label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                required
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Hora inicio
              </label>
              <select
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              >
                {TIME_OPTIONS.slice(0, -1).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Hora fin
              </label>
              <select
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              >
                {TIME_OPTIONS.slice(1).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {invalidTimeRange && (
            <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              La hora de fin debe ser posterior a la hora de inicio.
            </div>
          )}

          {/* Live 6-Channel Selector with Real-Time Occupancy */}
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Seleccionar Cuenta y Red Social (disponibilidad en este horario)
              </label>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                6 canales independientes
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { account: 'casalinda' as AccountId, items: casalindaChannels },
                { account: 'multimark' as AccountId, items: multimarkChannels },
              ].map(({ account, items }) => {
                const styles = getAccountStyles(account);
                return (
                  <div
                    key={account}
                    className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50/50 dark:bg-slate-950/50"
                  >
                    <div className={`text-xs font-semibold mb-2 ${styles.text}`}>
                      {ACCOUNTS[account].name}
                    </div>
                    <div className="space-y-1.5">
                      {items.map((item) => {
                        const selected =
                          form.account === item.account && form.network === item.network;
                        const busy = !item.isFree;

                        return (
                          <button
                            key={`${item.account}-${item.network}`}
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                account: item.account,
                                network: item.network,
                              })
                            }
                            className={`w-full px-3 py-2 rounded-md border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                              selected
                                ? busy
                                  ? 'bg-red-50 dark:bg-red-950/70 border-red-500 text-red-900 dark:text-red-100'
                                  : 'bg-crimson-700 dark:bg-periwinkle-300 border-crimson-700 dark:border-periwinkle-300 text-slate-50 dark:text-slate-950 font-semibold'
                                : busy
                                ? 'bg-white dark:bg-slate-900 border-red-200 dark:border-red-900/70 text-slate-500 dark:text-slate-400 hover:bg-red-50/40 dark:hover:bg-red-950/40'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-500'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 text-xs font-medium">
                              <NetworkIcon network={item.network} className="w-3.5 h-3.5" />
                              <span>{NETWORKS[item.network].name}</span>
                            </span>

                            {busy ? (
                              <span
                                className={`text-[11px] font-medium truncate max-w-[140px] ${
                                  selected
                                    ? 'text-red-700 dark:text-red-300'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                Ocupado · {item.occupiedBy?.hostName}
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                  selected
                                    ? 'text-emerald-300 dark:text-emerald-700'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                Libre
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Conflict / Warning Banner with 1-Click Auto-Suggestions */}
          {blockingErrors.length > 0 && (
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 space-y-2.5">
              <div className="space-y-1.5">
                {blockingErrors.map((err, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 text-xs text-red-800 dark:text-red-200 font-medium"
                  >
                    <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <span>{err.message}</span>
                  </div>
                ))}
              </div>

              {smartSuggestions.length > 0 && (
                <div className="pt-2 border-t border-red-200/70 dark:border-red-800/70">
                  <div className="text-[11px] font-medium text-red-900 dark:text-red-200 mb-1.5">
                    Canales libres recomendados para evitar el cruce:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {smartSuggestions.map((sug) => (
                      <button
                        key={`${sug.account}-${sug.network}`}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            account: sug.account,
                            network: sug.network,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-slate-900 dark:text-slate-100 rounded-md hover:border-slate-900 dark:hover:border-slate-300 transition-colors cursor-pointer"
                      >
                        Cambiar a {getChannelLabel(sug.account, sug.network)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 space-y-2">
              {warnings.map((warn, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>{warn.message}</span>
                </div>
              ))}
              <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-950 dark:text-amber-100 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.allowMultistream}
                  onChange={(e) =>
                    setForm({ ...form, allowMultistream: e.target.checked })
                  }
                  className="rounded border-amber-400 text-slate-900 focus:ring-slate-900"
                />
                Permitir multitransmisión simultánea desde la misma tienda
              </label>
            </div>
          )}

          {/* Hosts Row: Personal 1 + Personal 2 (opcional) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Personal 1 (conductor/a)
              </label>
              <select
                value={form.hostId}
                onChange={(e) => {
                  const nextPrimary = e.target.value;
                  setForm({
                    ...form,
                    hostId: nextPrimary,
                    secondaryHostId:
                      form.secondaryHostId === nextPrimary ? '' : form.secondaryHostId,
                  });
                }}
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
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Personal 2 (conductor/a · opcional)
              </label>
              <select
                value={form.secondaryHostId}
                onChange={(e) => setForm({ ...form, secondaryHostId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              >
                <option value="">Ninguno (solo 1 persona)</option>
                {hosts
                  .filter((h) => h.id !== form.hostId)
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.isPaid === false ? 'Sin pago' : `S/ ${h.hourlyRate}/h`})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Store & Notes Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tienda
              </label>
              <select
                value={form.store}
                onChange={(e) => setForm({ ...form, store: e.target.value })}
                required
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              >
                {stores.map((store) => (
                  <option key={store} value={store}>
                    {store}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Notas o campaña (opcional)
              </label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Ej. Liquidación menaje, promoción 2x1..."
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {isEditing && form.id && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(form.id!)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              )}
              {isEditing && form.id && onDuplicateNextDay && (
                <button
                  type="button"
                  onClick={() =>
                    onDuplicateNextDay({
                      id: form.id!,
                      date: form.date,
                      startTime: form.startTime,
                      endTime: form.endTime,
                      account: form.account,
                      network: form.network,
                      hostId: form.hostId,
                      secondaryHostId:
                        form.secondaryHostId && form.secondaryHostId !== form.hostId
                          ? form.secondaryHostId
                          : undefined,
                      store: form.store,
                      notes: form.notes || undefined,
                      allowMultistream: form.allowMultistream,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Duplicar al día siguiente
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={invalidTimeRange || blockingErrors.length > 0}
                className="px-4 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isEditing ? 'Guardar cambios' : 'Confirmar live'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
