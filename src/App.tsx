import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Download,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Table2,
  Users,
  X,
} from 'lucide-react';
import {
  AccountId,
  FilterState,
  HostProfile,
  LiveSession,
  SocialNetwork,
  ViewMode,
} from './types/schedule';
import {
  ACCOUNTS,
  ACCOUNT_LIST,
  NETWORKS,
  NETWORK_LIST,
  addDays,
  computeAllConflicts,
  exportScheduleCSV,
  formatCurrencyPEN,
  formatDateISO,
  formatHours,
  formatShortDateES,
  formatWeekRangeLabel,
  getDurationHours,
  getWeekDates,
  parseDateISO,
} from './utils/scheduleUtils';
import {
  CAMPAIGN_MONTH_INDEX,
  CAMPAIGN_YEAR,
  DECEMBER_END_ISO,
  DECEMBER_START_ISO,
  DECEMBER_START_WEEK_MONDAY,
  DECEMBER_WEEKS,
  DEFAULT_HOSTS,
  DEFAULT_STORES,
  buildDecemberCampaignSessions,
} from './data/initialData';
import { WeeklyCalendarView } from './components/WeeklyCalendarView';
import { ChannelMatrixView } from './components/ChannelMatrixView';
import { ScheduleTableView } from './components/ScheduleTableView';
import { PayrollAndTeamView } from './components/PayrollAndTeamView';
import { LiveFormDraft, LiveFormModal } from './components/LiveFormModal';
import { DecemberHoursCharts } from './components/DecemberHoursCharts';

const STORAGE_KEYS = {
  sessions: 'livegrid_sessions_v2',
  hosts: 'livegrid_hosts_v2',
  stores: 'livegrid_stores_v2',
  theme: 'livegrid_theme_v1',
};

function loadFromStorage<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.theme);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // Ignore storage access errors
    }
    return false;
  });

  const [weekStart, setWeekStart] = useState<Date>(() => DECEMBER_START_WEEK_MONDAY);
  const [activeView, setActiveView] = useState<ViewMode>('calendar');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [hosts, setHosts] = useState<HostProfile[]>(() =>
    loadFromStorage(STORAGE_KEYS.hosts, () => DEFAULT_HOSTS)
  );
  const [stores, setStores] = useState<string[]>(() =>
    loadFromStorage(STORAGE_KEYS.stores, () => DEFAULT_STORES)
  );
  const [sessions, setSessions] = useState<LiveSession[]>(() =>
    loadFromStorage(STORAGE_KEYS.sessions, () =>
      buildDecemberCampaignSessions(CAMPAIGN_YEAR)
    )
  );

  const [filters, setFilters] = useState<FilterState>({
    account: 'all',
    network: 'all',
    hostId: 'all',
    store: 'all',
    search: '',
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDraft, setModalDraft] = useState<LiveFormDraft>(() => ({
    date: DECEMBER_START_ISO,
    startTime: '14:00',
    endTime: '16:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: DEFAULT_HOSTS[0].id,
    store: DEFAULT_STORES[0],
    notes: '',
    allowMultistream: false,
  }));

  const [toast, setToast] = useState<string | null>(null);

  // Sync Tailwind .dark class on <html> and persist preference
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.sessions, JSON.stringify(sessions));
    } catch {
      // Ignore storage quota errors
    }
  }, [sessions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.hosts, JSON.stringify(hosts));
    } catch {
      // Ignore storage quota errors
    }
  }, [hosts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.stores, JSON.stringify(stores));
    } catch {
      // Ignore storage quota errors
    }
  }, [stores]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const weekDateSet = useMemo(() => new Set(weekDates), [weekDates]);
  const weekLabel = useMemo(() => formatWeekRangeLabel(weekStart), [weekStart]);
  const activeWeekStartISO = formatDateISO(weekStart);

  const hostsById = useMemo(() => {
    const map: Record<string, HostProfile> = {};
    for (const h of hosts) map[h.id] = h;
    return map;
  }, [hosts]);

  // All sessions in active week
  const weekSessionsAll = useMemo(
    () => sessions.filter((s) => weekDateSet.has(s.date)),
    [sessions, weekDateSet]
  );

  // All sessions in December campaign (Dec 1 – Dec 24)
  const decemberSessionsAll = useMemo(
    () =>
      sessions.filter(
        (s) => s.date >= DECEMBER_START_ISO && s.date <= DECEMBER_END_ISO
      ),
    [sessions]
  );

  const conflictsMap = useMemo(
    () => computeAllConflicts(weekSessionsAll, hostsById),
    [weekSessionsAll, hostsById]
  );

  // Filtered sessions for visual views
  const filteredWeekSessions = useMemo(() => {
    return weekSessionsAll.filter((s) => {
      if (filters.account !== 'all' && s.account !== filters.account) return false;
      if (filters.network !== 'all' && s.network !== filters.network) return false;
      if (filters.hostId !== 'all' && s.hostId !== filters.hostId) return false;
      if (filters.store !== 'all' && s.store !== filters.store) return false;
      return true;
    });
  }, [weekSessionsAll, filters]);

  const hasActiveFilters =
    filters.account !== 'all' ||
    filters.network !== 'all' ||
    filters.hostId !== 'all' ||
    filters.store !== 'all';

  // Weekly & December KPI summary (respecting isPaid)
  const weekStats = useMemo(() => {
    let casalindaHours = 0;
    let multimarkHours = 0;
    let estimatedWeekPay = 0;

    for (const s of weekSessionsAll) {
      const hrs = getDurationHours(s.startTime, s.endTime);
      if (s.account === 'casalinda') casalindaHours += hrs;
      else multimarkHours += hrs;
      const host = hostsById[s.hostId];
      if (host && host.isPaid !== false) {
        estimatedWeekPay += hrs * host.hourlyRate;
      }
    }

    let estimatedDecemberPay = 0;
    for (const s of decemberSessionsAll) {
      const hrs = getDurationHours(s.startTime, s.endTime);
      const host = hostsById[s.hostId];
      if (host && host.isPaid !== false) {
        estimatedDecemberPay += hrs * host.hourlyRate;
      }
    }

    const errorSessionIds = Array.from(conflictsMap.entries())
      .filter(([, list]) => list.some((c) => c.severity === 'error'))
      .map(([id]) => id);

    return {
      totalLives: weekSessionsAll.length,
      totalHours: casalindaHours + multimarkHours,
      casalindaHours,
      multimarkHours,
      estimatedWeekPay,
      estimatedDecemberPay,
      errorSessionIds,
    };
  }, [weekSessionsAll, decemberSessionsAll, hostsById, conflictsMap]);

  // Open Modal Helpers
  const openCreateModal = (overrides?: Partial<LiveFormDraft>) => {
    const defaultHost =
      filters.hostId !== 'all'
        ? filters.hostId
        : hosts[0]?.id || DEFAULT_HOSTS[0].id;
    const defaultStore =
      filters.store !== 'all' ? filters.store : stores[0] || DEFAULT_STORES[0];
    const defaultAccount: AccountId =
      filters.account !== 'all' ? filters.account : 'casalinda';
    const defaultNetwork: SocialNetwork =
      filters.network !== 'all' ? filters.network : 'tiktok';

    const defaultDate =
      weekDates.find((d) => d >= DECEMBER_START_ISO) || weekDates[0];

    setModalDraft({
      date: defaultDate,
      startTime: '14:00',
      endTime: '16:00',
      account: defaultAccount,
      network: defaultNetwork,
      hostId: defaultHost,
      store: defaultStore,
      notes: '',
      allowMultistream: false,
      ...overrides,
    });
    setModalOpen(true);
  };

  const openEditModal = (session: LiveSession) => {
    setModalDraft({
      id: session.id,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      account: session.account,
      network: session.network,
      hostId: session.hostId,
      store: session.store,
      notes: session.notes || '',
      allowMultistream: Boolean(session.allowMultistream),
    });
    setModalOpen(true);
  };

  // CRUD Handlers
  const handleSaveSession = (data: Omit<LiveSession, 'id'> & { id?: string }) => {
    if (data.id) {
      setSessions((prev) =>
        prev.map((s) => (s.id === data.id ? { ...data, id: data.id } : s))
      );
      showToast('Transmisión actualizada correctamente');
    } else {
      const newSession: LiveSession = {
        ...data,
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
      setSessions((prev) => [...prev, newSession]);
      showToast(
        `Live programado en ${ACCOUNTS[data.account].name} · ${NETWORKS[data.network].name}`
      );
    }
    setModalOpen(false);
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    setModalOpen(false);
    showToast('Transmisión eliminada');
  };

  const handleDuplicateNextDay = (session: LiveSession) => {
    const nextDate = formatDateISO(addDays(parseDateISO(session.date), 1));
    openCreateModal({
      date: nextDate,
      startTime: session.startTime,
      endTime: session.endTime,
      account: session.account,
      network: session.network,
      hostId: session.hostId,
      store: session.store,
      notes: session.notes || '',
      allowMultistream: Boolean(session.allowMultistream),
    });
  };

  const handleRepeatThroughDec24 = () => {
    if (weekSessionsAll.length === 0) {
      showToast('No hay transmisiones en esta semana para repetir');
      return;
    }

    const byWeekday = new Map<number, LiveSession[]>();
    for (const s of weekSessionsAll) {
      const jsDay = parseDateISO(s.date).getDay();
      const list = byWeekday.get(jsDay) || [];
      list.push(s);
      byWeekday.set(jsDay, list);
    }

    const weekEndISO = weekDates[6];
    const generated: LiveSession[] = [];

    for (let day = 1; day <= 24; day++) {
      const target = new Date(CAMPAIGN_YEAR, CAMPAIGN_MONTH_INDEX, day);
      const targetISO = formatDateISO(target);
      if (targetISO <= weekEndISO) continue;
      const slots = byWeekday.get(target.getDay()) || [];
      slots.forEach((slot, idx) => {
        generated.push({
          ...slot,
          id: `rep-${targetISO}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          date: targetISO,
        });
      });
    }

    if (generated.length === 0) {
      showToast('Ya estás en la última semana hasta el 24 de diciembre');
      return;
    }

    setSessions((prev) => [
      ...prev.filter((s) => !(s.date > weekEndISO && s.date <= DECEMBER_END_ISO)),
      ...generated,
    ]);
    showToast(
      `Horario repetido en todo diciembre hasta el 24 dic (${generated.length} lives actualizados)`
    );
  };

  const handleCopyWeekForward = () => {
    if (weekSessionsAll.length === 0) {
      showToast('No hay transmisiones en esta semana para copiar');
      return;
    }
    const nextWeekStart = addDays(weekStart, 7);
    const cloned: LiveSession[] = weekSessionsAll.map((s) => ({
      ...s,
      id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date: formatDateISO(addDays(parseDateISO(s.date), 7)),
    }));

    setSessions((prev) => [...prev, ...cloned]);
    setWeekStart(nextWeekStart);
    showToast(`Semana copiada (${cloned.length} lives añadidos)`);
  };

  const handleRestoreDecemberTemplate = () => {
    const seeded = buildDecemberCampaignSessions(CAMPAIGN_YEAR);
    setSessions((prev) => [
      ...prev.filter(
        (s) => s.date < DECEMBER_START_ISO || s.date > DECEMBER_END_ISO
      ),
      ...seeded,
    ]);
    setWeekStart(DECEMBER_START_WEEK_MONDAY);
    showToast('Cronograma base de diciembre (1 al 24 dic) restaurado');
  };

  // Team & Store Handlers
  const handleAddHost = (hostData: Omit<HostProfile, 'id'>) => {
    const newHost: HostProfile = {
      ...hostData,
      id: `host-${Date.now()}`,
    };
    setHosts((prev) => [...prev, newHost]);
    showToast(`${newHost.name} agregado al equipo`);
  };

  const handleUpdateHost = (updated: HostProfile) => {
    setHosts((prev) => prev.map((h) => (h.id === updated.id ? updated : h)));
  };

  const handleDeleteHost = (hostId: string) => {
    if (hosts.length <= 1) return;
    const fallbackHost = hosts.find((h) => h.id !== hostId);
    setHosts((prev) => prev.filter((h) => h.id !== hostId));
    if (fallbackHost) {
      setSessions((prev) =>
        prev.map((s) => (s.hostId === hostId ? { ...s, hostId: fallbackHost.id } : s))
      );
    }
    if (filters.hostId === hostId) {
      setFilters((f) => ({ ...f, hostId: 'all' }));
    }
    showToast('Integrante eliminado');
  };

  const handleAddStore = (storeName: string) => {
    setStores((prev) => [...prev, storeName]);
    showToast(`Tienda "${storeName}" agregada`);
  };

  const handleDeleteStore = (storeName: string) => {
    if (stores.length <= 1) return;
    setStores((prev) => prev.filter((s) => s !== storeName));
    if (filters.store === storeName) {
      setFilters((f) => ({ ...f, store: 'all' }));
    }
    showToast(`Tienda "${storeName}" quitada`);
  };

  const navItems: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'calendar', label: 'Calendario semanal', icon: <Calendar className="w-4 h-4" /> },
    { id: 'matrix', label: 'Matriz 6 canales', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'table', label: 'Tabla cronograma', icon: <Table2 className="w-4 h-4" /> },
    { id: 'team', label: 'Personal y pagos', icon: <Users className="w-4 h-4" /> },
  ];

  const activeNavTitle =
    navItems.find((n) => n.id === activeView)?.label || 'Calendario semanal';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
          Cronograma Live
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          aria-label="Cerrar menú"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Views Navigation */}
      <div className="p-3 space-y-1 border-b border-slate-200 dark:border-slate-800">
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}

        {/* Night-Stream Dark Theme Switch */}
        <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={() => setIsDark((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {isDark ? (
                <Moon className="w-4 h-4 text-blue-400 shrink-0" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <span>{isDark ? 'Tema oscuro' : 'Tema claro'}</span>
            </span>
            <span
              aria-hidden="true"
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                isDark ? 'bg-blue-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                  isDark ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Scrollable Sidebar Body */}
      <div className="p-4 space-y-4 overflow-y-auto flex-1">
        {/* December 1–24 Quick Week Switcher */}
        <div>
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
            Campaña Diciembre (1–24)
          </div>
          <div className="grid grid-cols-2 gap-1">
            {DECEMBER_WEEKS.map((w) => {
              const iso = formatDateISO(w.monday);
              const isSelected = iso === activeWeekStartISO;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => {
                    setWeekStart(w.monday);
                    setMobileMenuOpen(false);
                  }}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded border text-left transition-colors truncate cursor-pointer tabular-nums ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-900 dark:border-slate-100'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Filters */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Filtros rápidos
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() =>
                  setFilters({
                    account: 'all',
                    network: 'all',
                    hostId: 'all',
                    store: 'all',
                    search: '',
                  })
                }
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-2 cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>

          {/* Account Filter */}
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Cuenta
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, account: 'all' }))}
                className={`py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  filters.account === 'all'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Todas
              </button>
              {ACCOUNT_LIST.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, account: acc.id }))}
                  className={`py-1 text-xs font-medium rounded transition-colors truncate px-1 cursor-pointer ${
                    filters.account === acc.id
                      ? acc.id === 'casalinda'
                        ? 'bg-white dark:bg-slate-950 text-rose-700 dark:text-rose-300 shadow-xs'
                        : 'bg-white dark:bg-slate-950 text-blue-700 dark:text-blue-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {acc.id === 'casalinda' ? 'CasaL.' : 'MultiM.'}
                </button>
              ))}
            </div>
          </div>

          {/* Network Filter */}
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Red social
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, network: 'all' }))}
                className={`py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  filters.network === 'all'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Todas
              </button>
              {NETWORK_LIST.map((net) => (
                <button
                  key={net.id}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, network: net.id }))}
                  className={`py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    filters.network === net.id
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {net.name}
                </button>
              ))}
            </div>
          </div>

          {/* Host Filter */}
          <div>
            <label
              htmlFor="filter-host"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Personal
            </label>
            <select
              id="filter-host"
              value={filters.hostId}
              onChange={(e) => setFilters((f) => ({ ...f, hostId: e.target.value }))}
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
            >
              <option value="all">Todo el personal</option>
              {hosts.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>

          {/* Store Filter */}
          <div>
            <label
              htmlFor="filter-store"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Tienda
            </label>
            <select
              id="filter-store"
              value={filters.store}
              onChange={(e) => setFilters((f) => ({ ...f, store: e.target.value }))}
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
            >
              <option value="all">Todas las tiendas</option>
              {stores.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Week & Month Utilities */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Acciones de cronograma
          </div>
          <button
            type="button"
            onClick={handleRepeatThroughDec24}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-left cursor-pointer"
          >
            <CalendarRange className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Repetir semana hasta 24 dic</span>
          </button>
          <button
            type="button"
            onClick={handleCopyWeekForward}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-left cursor-pointer"
          >
            <CopyPlus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Copiar a semana siguiente</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportScheduleCSV(decemberSessionsAll, hostsById, 'diciembre-1-24')
            }
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-left cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Exportar diciembre (CSV)</span>
          </button>
          <button
            type="button"
            onClick={handleRestoreDecemberTemplate}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-left cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Restaurar Dic (1–24)</span>
          </button>
        </div>
      </div>

      {/* Quick shortcut to rename hosts */}
      <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50">
        <button
          type="button"
          onClick={() => {
            setActiveView('team');
            setMobileMenuOpen(false);
          }}
          className="w-full text-left text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
        >
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Cambiar nombres y tarifas
          </span>
          <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Edita Chica 1 (S/ 20), Chica 2 (S/ 50) y Angelica (sin pago)
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[258px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden bg-slate-950/45 dark:bg-black/65"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[272px] max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Title — Week Switcher — Primary Action */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md cursor-pointer"
              aria-label="Abrir navegación"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {activeNavTitle}
              </h1>
            </div>
          </div>

          {/* Center: Week Navigation */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setWeekStart((prev) => addDays(prev, -7))}
              aria-label="Semana anterior"
              className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(DECEMBER_START_WEEK_MONDAY)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              1 dic
            </button>
            <span className="hidden sm:inline-block px-2 text-xs font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
              {weekLabel}
            </span>
            <button
              type="button"
              onClick={() => setWeekStart((prev) => addDays(prev, 7))}
              aria-label="Semana siguiente"
              className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Right: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 rounded-md hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Programar Live</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-[1440px] w-full mx-auto">
          {/* Compact Weekly Metrics Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Lives esta semana
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {weekStats.totalLives}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatHours(weekStats.totalHours)} totales
                </span>
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Reparto por cuenta
              </div>
              <div className="mt-1 flex items-baseline gap-2 text-sm font-mono tabular-nums">
                <span className="font-semibold text-rose-700 dark:text-rose-300">
                  CasaLinda {formatHours(weekStats.casalindaHours)}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  /
                </span>
                <span className="font-semibold text-blue-700 dark:text-blue-300">
                  MultiMark {formatHours(weekStats.multimarkHours)}
                </span>
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Control de cruces
              </div>
              <div className="mt-1 text-sm font-semibold">
                {weekStats.errorSessionIds.length === 0 ? (
                  <span className="text-emerald-700 dark:text-emerald-400">
                    0 cruces de canal
                  </span>
                ) : (
                  <span className="text-red-700 dark:text-red-400 tabular-nums">
                    {weekStats.errorSessionIds.length} lives con cruce
                  </span>
                )}
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Pago semana · Acum. dic (1–24)
              </div>
              <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                <span className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatCurrencyPEN(weekStats.estimatedWeekPay)}
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  ({formatCurrencyPEN(weekStats.estimatedDecemberPay)} mes)
                </span>
              </div>
            </div>
          </div>

          {/* Conflict Resolution Strip (Only displayed if actual conflicts exist) */}
          {weekStats.errorSessionIds.length > 0 && (
            <div className="bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-red-900 dark:text-red-200">
                <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Se detectaron cruces en esta semana:
                  </span>{' '}
                  Revisa los bloques resaltados en rojo y reasigna la cuenta o red social para mantener los 6 canales libres de solapamiento.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const first = weekSessionsAll.find((s) =>
                    weekStats.errorSessionIds.includes(s.id)
                  );
                  if (first) openEditModal(first);
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Resolver primer cruce
              </button>
            </div>
          )}

          {/* Active Filters Summary Line */}
          {hasActiveFilters && activeView !== 'team' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  Mostrando filtro:
                </span>
                {filters.account !== 'all' && (
                  <span>{ACCOUNTS[filters.account].name}</span>
                )}
                {filters.network !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{NETWORKS[filters.network].name}</span>
                  </>
                )}
                {filters.hostId !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{hostsById[filters.hostId]?.name}</span>
                  </>
                )}
                {filters.store !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{filters.store}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                  {filteredWeekSessions.length} de {weekSessionsAll.length} lives
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFilters({
                    account: 'all',
                    network: 'all',
                    hostId: 'all',
                    store: 'all',
                    search: '',
                  })
                }
                className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-2 cursor-pointer"
              >
                Mostrar todos
              </button>
            </div>
          )}

          {/* Recharts December Hours Breakdown Section */}
          {(activeView === 'calendar' || activeView === 'team') && (
            <DecemberHoursCharts
              decemberSessions={decemberSessionsAll}
              hosts={hosts}
              isDark={isDark}
              collapsible={activeView === 'calendar'}
            />
          )}

          {/* Active View Canvas */}
          {activeView === 'calendar' && (
            <WeeklyCalendarView
              weekDates={weekDates}
              sessions={filteredWeekSessions}
              hostsById={hostsById}
              conflictsMap={conflictsMap}
              onSelectSession={openEditModal}
              onQuickCreate={(date, startTime, endTime) =>
                openCreateModal({ date, startTime, endTime })
              }
            />
          )}

          {activeView === 'matrix' && (
            <ChannelMatrixView
              weekDates={weekDates}
              sessions={filteredWeekSessions}
              hostsById={hostsById}
              conflictsMap={conflictsMap}
              onSelectSession={openEditModal}
              onQuickCreateForChannel={(date, startTime, endTime, account, network) =>
                openCreateModal({ date, startTime, endTime, account, network })
              }
            />
          )}

          {activeView === 'table' && (
            <ScheduleTableView
              sessions={filteredWeekSessions}
              hostsById={hostsById}
              conflictsMap={conflictsMap}
              weekLabel={weekLabel}
              onSelectSession={openEditModal}
              onDuplicateSession={handleDuplicateNextDay}
              onDeleteSession={handleDeleteSession}
              onCreateNew={() => openCreateModal()}
              onExportCSV={() =>
                exportScheduleCSV(filteredWeekSessions, hostsById, weekLabel)
              }
            />
          )}

          {activeView === 'team' && (
            <PayrollAndTeamView
              weekSessions={weekSessionsAll}
              decemberSessions={decemberSessionsAll}
              weekLabel={weekLabel}
              hosts={hosts}
              stores={stores}
              onAddHost={handleAddHost}
              onUpdateHost={handleUpdateHost}
              onDeleteHost={handleDeleteHost}
              onAddStore={handleAddStore}
              onDeleteStore={handleDeleteStore}
            />
          )}

          {/* Mobile week label helper */}
          <div className="sm:hidden text-center text-xs text-slate-400 dark:text-slate-500 font-mono pb-4">
            Semana: {weekLabel} ({formatShortDateES(weekDates[0])} –{' '}
            {formatShortDateES(weekDates[6])})
          </div>
        </main>
      </div>

      {/* Create / Edit Live Modal */}
      <LiveFormModal
        isOpen={modalOpen}
        initialDraft={modalDraft}
        allSessions={sessions}
        hosts={hosts}
        hostsById={hostsById}
        stores={stores}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveSession}
        onDelete={handleDeleteSession}
        onDuplicateNextDay={handleDuplicateNextDay}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg border border-slate-800 dark:border-slate-200"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
