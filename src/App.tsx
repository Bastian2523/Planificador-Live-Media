import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CopyPlus,
  Download,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Table2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AccountId,
  AttendanceLog,
  FilterState,
  HostProfile,
  LiveSession,
  SocialNetwork,
  TeamMember,
  UserRole,
  ViewMode,
} from './types/schedule';
import {
  ACCOUNTS,
  ACCOUNT_LIST,
  MONTH_NAMES_ES,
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
  getMonthDateBounds,
  getMonthWeeks,
  getSessionTotalCost,
  getWeekDates,
  getWeekStartMonday,
  parseDateISO,
} from './utils/scheduleUtils';
import {
  CAMPAIGN_YEAR,
  DEFAULT_HOSTS,
  DEFAULT_STORES,
} from './data/initialData';
import { auth } from './firebase';
import {
  batchReplaceSessionsInCloud,
  createAttendanceLogInCloud,
  createHostInCloud,
  createSessionInCloud,
  deleteAttendanceLogInCloud,
  deleteHostInCloud,
  deleteSessionInCloud,
  ensureSharedWorkspace,
  resolveCurrentUserMembership,
  saveWorkspaceStores,
  saveWorkspaceTheme,
  subscribeSharedWorkspace,
  subscribeTeamMembers,
  updateAttendanceLogInCloud,
  updateHostInCloud,
  updateSessionInCloud,
} from './services/firestoreService';
import { WeeklyCalendarView } from './components/WeeklyCalendarView';
import { ChannelMatrixView } from './components/ChannelMatrixView';
import { ScheduleTableView } from './components/ScheduleTableView';
import { PayrollAndTeamView } from './components/PayrollAndTeamView';
import { AttendanceTrackerView } from './components/AttendanceTrackerView';
import { LiveFormDraft, LiveFormModal } from './components/LiveFormModal';
import { DecemberHoursCharts } from './components/DecemberHoursCharts';
import {
  EmailVerificationGate,
  LoginScreen,
  UnauthorizedAccessGate,
} from './components/LoginScreen';
import { UserManagementView } from './components/UserManagementView';

const STORAGE_KEYS = {
  sessions: 'livegrid_sessions_v3',
  hosts: 'livegrid_hosts_v2',
  stores: 'livegrid_stores_v2',
  attendance: 'livegrid_attendance_v1',
  theme: 'livegrid_theme_v3',
  decTemplateCleared: 'livegrid_dec_cleared_v1',
};

const YEAR_OPTIONS = [2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032];

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  editor: 'Editor',
  viewer: 'Solo lectura',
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
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [verificationTick, setVerificationTick] = useState(0);

  const [currentMember, setCurrentMember] = useState<TeamMember | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [membershipResolved, setMembershipResolved] = useState(false);

  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<Error | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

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

  const [weekStart, setWeekStart] = useState<Date>(() => getWeekStartMonday(new Date()));
  const [activeView, setActiveView] = useState<ViewMode>('calendar');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmClearMonth, setConfirmClearMonth] = useState(false);

  const [hosts, setHosts] = useState<HostProfile[]>(() =>
    loadFromStorage(STORAGE_KEYS.hosts, () => DEFAULT_HOSTS)
  );
  const [stores, setStores] = useState<string[]>(() =>
    loadFromStorage(STORAGE_KEYS.stores, () => DEFAULT_STORES)
  );
  const [sessions, setSessions] = useState<LiveSession[]>(() =>
    loadFromStorage(STORAGE_KEYS.sessions, () => [])
  );
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>(() =>
    loadFromStorage(STORAGE_KEYS.attendance, () => [])
  );

  // Refs to pass latest local snapshot during first-time Admin workspace migration
  const localSeedRef = useRef({ hosts, stores, sessions, isDark });
  useEffect(() => {
    localSeedRef.current = { hosts, stores, sessions, isDark };
  }, [hosts, stores, sessions, isDark]);

  const [filters, setFilters] = useState<FilterState>({
    account: 'all',
    network: 'all',
    hostId: 'all',
    store: 'all',
    search: '',
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDraft, setModalDraft] = useState<LiveFormDraft>(() => ({
    date: formatDateISO(new Date()),
    startTime: '14:00',
    endTime: '16:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: DEFAULT_HOSTS[0].id,
    secondaryHostId: '',
    store: DEFAULT_STORES[0],
    notes: '',
    allowMultistream: false,
  }));

  const [toast, setToast] = useState<string | null>(null);

  // Derived permissions
  const isAdmin = currentMember?.role === 'admin' && currentMember.active;
  const canEdit =
    Boolean(currentMember?.active) &&
    (currentMember?.role === 'admin' || currentMember?.role === 'editor');

  // Throw fatal Firestore errors to ErrorBoundary for structured diagnosis
  if (cloudError) {
    throw cloudError;
  }

  // Sync Tailwind .dark class on <html> and persist preference locally
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage quota errors
    }
  }, [isDark]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCurrentMember(null);
        setMembershipResolved(false);
        setMembershipLoading(false);
        setTeamMembers([]);
      }
    });
    return unsub;
  }, []);

  // Resolve RBAC membership for verified signed-in user
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setCurrentMember(null);
      setMembershipLoading(false);
      setMembershipResolved(false);
      return;
    }

    let active = true;
    setMembershipLoading(true);
    setMembershipResolved(false);

    (async () => {
      try {
        const resolved = await resolveCurrentUserMembership(user);
        if (!active) return;
        setCurrentMember(resolved);
        setMembershipResolved(true);
      } catch (err) {
        if (active) {
          setCloudError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (active) setMembershipLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, user, verificationTick]);

  // Ensure unauthorized views are never left open after role changes
  useEffect(() => {
    if (activeView === 'users' && !isAdmin) {
      setActiveView('calendar');
    } else if (activeView === 'team' && !canEdit) {
      setActiveView('calendar');
    }
  }, [activeView, isAdmin, canEdit]);

  // Shared Firestore Workspace bootstrap + real-time listeners
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !currentMember?.active) {
      setCloudSyncing(false);
      return;
    }

    let active = true;
    let unsubscribeWorkspace: (() => void) | null = null;
    let unsubscribeMembers: (() => void) | null = null;
    setCloudSyncing(true);

    (async () => {
      try {
        const snapshot = localSeedRef.current;
        const created = await ensureSharedWorkspace(
          user.uid,
          snapshot.stores,
          snapshot.hosts,
          snapshot.sessions,
          snapshot.isDark ? 'dark' : 'light',
          currentMember.role === 'admin'
        );

        if (!active) return;

        if (created) {
          setToast('Espacio de equipo sincronizado en Firebase Firestore');
        }

        unsubscribeWorkspace = subscribeSharedWorkspace(
          {
            onWorkspace: (ws) => {
              setStores(ws.stores);
              setCloudSyncing(false);
            },
            onHosts: (cloudHosts) => {
              if (cloudHosts.length > 0) {
                setHosts(cloudHosts);
              }
            },
            onSessions: (cloudSessions) => {
              setSessions(cloudSessions);
              setCloudSyncing(false);

              // One-time cleanup of legacy pre-seeded December template sessions (dec-*)
              if (
                currentMember.role === 'admin' ||
                currentMember.role === 'editor'
              ) {
                let alreadyCleared = false;
                try {
                  alreadyCleared =
                    localStorage.getItem(STORAGE_KEYS.decTemplateCleared) === 'done';
                } catch {
                  alreadyCleared = false;
                }

                if (!alreadyCleared) {
                  try {
                    localStorage.setItem(STORAGE_KEYS.decTemplateCleared, 'done');
                  } catch {
                    // Ignore storage errors
                  }
                  const legacySeedIds = cloudSessions
                    .filter(
                      (s) =>
                        s.id.startsWith('dec-') &&
                        s.date >= `${CAMPAIGN_YEAR}-12-01` &&
                        s.date <= `${CAMPAIGN_YEAR}-12-31`
                    )
                    .map((s) => s.id);

                  if (legacySeedIds.length > 0) {
                    const fallbackHostId =
                      localSeedRef.current.hosts[0]?.id || DEFAULT_HOSTS[0].id;
                    batchReplaceSessionsInCloud(
                      user.uid,
                      legacySeedIds,
                      [],
                      fallbackHostId
                    )
                      .then(() => {
                        if (active) {
                          setToast(
                            'Se borraron las fechas precargadas de diciembre para que ingreses tu nuevo contenido'
                          );
                        }
                      })
                      .catch((err) => {
                        if (active) {
                          setCloudError(
                            err instanceof Error ? err : new Error(String(err))
                          );
                        }
                      });
                  }
                }
              }
            },
            onAttendanceLogs: (cloudLogs) => {
              setAttendanceLogs(cloudLogs);
            },
          },
          (err) => {
            if (active) setCloudError(err);
          }
        );

        if (currentMember.role === 'admin') {
          unsubscribeMembers = subscribeTeamMembers(
            (membersList) => {
              if (active) setTeamMembers(membersList);
            },
            (err) => {
              if (active) setCloudError(err);
            }
          );
        }
      } catch (err) {
        if (active) {
          setCloudError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    })();

    return () => {
      active = false;
      if (unsubscribeWorkspace) unsubscribeWorkspace();
      if (unsubscribeMembers) unsubscribeMembers();
    };
  }, [authReady, user, currentMember?.uid, currentMember?.active, currentMember?.role]);

  // Mirror state to localStorage as fast offline cache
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
    try {
      localStorage.setItem(STORAGE_KEYS.attendance, JSON.stringify(attendanceLogs));
    } catch {
      // Ignore storage quota errors
    }
  }, [attendanceLogs]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setActiveView('calendar');
      setMobileMenuOpen(false);
    } catch {
      showToast('Error al cerrar sesión');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (user && canEdit) {
      saveWorkspaceTheme(user.uid, nextDark ? 'dark' : 'light').catch((err) =>
        setCloudError(err instanceof Error ? err : new Error(String(err)))
      );
    }
  };

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);
  const weekDateSet = useMemo(() => new Set(weekDates), [weekDates]);
  const weekLabel = useMemo(() => formatWeekRangeLabel(weekStart), [weekStart]);
  const activeWeekStartISO = formatDateISO(weekStart);

  // Derive active Month & Year from Thursday of the current week (ISO week-month rule)
  // so boundary weeks (e.g., 30 nov – 6 dic) map cleanly to the month with >=4 days.
  const activeAnchorDate = useMemo(() => addDays(weekStart, 3), [weekStart]);
  const activeYear = activeAnchorDate.getFullYear();
  const activeMonth = activeAnchorDate.getMonth();

  const activeMonthBounds = useMemo(
    () => getMonthDateBounds(activeYear, activeMonth),
    [activeYear, activeMonth]
  );

  const activeMonthWeeks = useMemo(
    () => getMonthWeeks(activeYear, activeMonth),
    [activeYear, activeMonth]
  );

  const yearOptions = useMemo(() => {
    const set = new Set<number>([...YEAR_OPTIONS, activeYear, activeYear + 1]);
    return Array.from(set).sort((a, b) => a - b);
  }, [activeYear]);

  const handleSelectMonthYear = (nextYear: number, nextMonth: number) => {
    const weeks = getMonthWeeks(nextYear, nextMonth);
    if (weeks.length > 0) {
      setWeekStart(weeks[0].monday);
    }
    setConfirmClearMonth(false);
  };

  const handleStepMonth = (delta: number) => {
    const next = new Date(activeYear, activeMonth + delta, 1);
    handleSelectMonthYear(next.getFullYear(), next.getMonth());
  };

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

  // All sessions in active selected month & year
  const monthSessionsAll = useMemo(
    () =>
      sessions.filter(
        (s) =>
          s.date >= activeMonthBounds.startISO && s.date <= activeMonthBounds.endISO
      ),
    [sessions, activeMonthBounds]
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
      if (
        filters.hostId !== 'all' &&
        s.hostId !== filters.hostId &&
        s.secondaryHostId !== filters.hostId
      ) {
        return false;
      }
      if (filters.store !== 'all' && s.store !== filters.store) return false;
      return true;
    });
  }, [weekSessionsAll, filters]);

  const hasActiveFilters =
    filters.account !== 'all' ||
    filters.network !== 'all' ||
    filters.hostId !== 'all' ||
    filters.store !== 'all';

  // Weekly & Monthly KPI summary (respecting isPaid for both Personal 1 & Personal 2)
  const weekStats = useMemo(() => {
    let casalindaHours = 0;
    let multimarkHours = 0;
    let estimatedWeekPay = 0;

    for (const s of weekSessionsAll) {
      const hrs = getDurationHours(s.startTime, s.endTime);
      if (s.account === 'casalinda') casalindaHours += hrs;
      else multimarkHours += hrs;
      estimatedWeekPay += getSessionTotalCost(s, hostsById);
    }

    let estimatedMonthPay = 0;
    for (const s of monthSessionsAll) {
      estimatedMonthPay += getSessionTotalCost(s, hostsById);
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
      estimatedMonthPay,
      errorSessionIds,
    };
  }, [weekSessionsAll, monthSessionsAll, hostsById, conflictsMap]);

  // ── Auth & RBAC Access Gates ──
  if (!authReady || (user && user.emailVerified && (membershipLoading || !membershipResolved))) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Cronograma Live
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Verificando acceso…
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen isDark={isDark} onToggleTheme={handleToggleTheme} />;
  }

  if (!user.emailVerified) {
    return (
      <EmailVerificationGate
        user={user}
        onVerified={async () => {
          setVerificationTick((n) => n + 1);
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  if (!currentMember || !currentMember.active) {
    return (
      <UnauthorizedAccessGate
        email={user.email || ''}
        suspended={Boolean(currentMember && !currentMember.active)}
        onSignOut={handleSignOut}
      />
    );
  }

  // ── Open Modal Helpers ──
  const openCreateModal = (overrides?: Partial<LiveFormDraft>) => {
    if (!canEdit) return;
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
      weekDates.find(
        (d) =>
          d >= activeMonthBounds.startISO && d <= activeMonthBounds.endISO
      ) || weekDates[0];

    setModalDraft({
      date: defaultDate,
      startTime: '14:00',
      endTime: '16:00',
      account: defaultAccount,
      network: defaultNetwork,
      hostId: defaultHost,
      secondaryHostId: '',
      store: defaultStore,
      notes: '',
      allowMultistream: false,
      ...overrides,
    });
    setModalOpen(true);
  };

  const openEditModal = (session: LiveSession) => {
    if (!canEdit) return;
    setModalDraft({
      id: session.id,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      account: session.account,
      network: session.network,
      hostId: session.hostId,
      secondaryHostId: session.secondaryHostId || '',
      store: session.store,
      notes: session.notes || '',
      allowMultistream: Boolean(session.allowMultistream),
    });
    setModalOpen(true);
  };

  // ── CRUD Handlers (Shared Cloud Firestore + instant optimistic state) ──
  const handleSaveSession = async (
    data: Omit<LiveSession, 'id'> & { id?: string }
  ) => {
    if (!canEdit) return;
    setModalOpen(false);

    if (data.id) {
      const updated: LiveSession = { ...data, id: data.id };
      setSessions((prev) => prev.map((s) => (s.id === data.id ? updated : s)));
      showToast('Transmisión actualizada correctamente');
      try {
        await updateSessionInCloud(user.uid, updated);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
    } else {
      const newSession: LiveSession = {
        ...data,
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      };
      setSessions((prev) => [...prev, newSession]);
      showToast(
        `Live programado en ${ACCOUNTS[data.account].name} · ${NETWORKS[data.network].name}`
      );
      try {
        await createSessionInCloud(user.uid, newSession);
      } catch (err) {
        setCloudError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!canEdit) return;
    setModalOpen(false);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    showToast('Transmisión eliminada');
    try {
      await deleteSessionInCloud(sessionId);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleDuplicateNextDay = (session: LiveSession) => {
    if (!canEdit) return;
    const nextDate = formatDateISO(addDays(parseDateISO(session.date), 1));
    openCreateModal({
      date: nextDate,
      startTime: session.startTime,
      endTime: session.endTime,
      account: session.account,
      network: session.network,
      hostId: session.hostId,
      secondaryHostId: session.secondaryHostId || '',
      store: session.store,
      notes: session.notes || '',
      allowMultistream: Boolean(session.allowMultistream),
    });
  };

  const handleRepeatThroughMonthEnd = async () => {
    if (!canEdit) return;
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

    for (let day = 1; day <= activeMonthBounds.daysInMonth; day++) {
      const target = new Date(activeYear, activeMonth, day);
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
      showToast(`Ya estás en la última semana de ${activeMonthBounds.label.toLowerCase()}`);
      return;
    }

    const idsToDelete = sessions
      .filter((s) => s.date > weekEndISO && s.date <= activeMonthBounds.endISO)
      .map((s) => s.id);

    setSessions((prev) => [
      ...prev.filter((s) => !(s.date > weekEndISO && s.date <= activeMonthBounds.endISO)),
      ...generated,
    ]);
    showToast(
      `Horario repetido en ${activeMonthBounds.label.toLowerCase()} (${generated.length} lives actualizados)`
    );

    try {
      await batchReplaceSessionsInCloud(
        user.uid,
        idsToDelete,
        generated,
        hosts[0]?.id || DEFAULT_HOSTS[0].id
      );
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleCopyWeekForward = async () => {
    if (!canEdit) return;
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

    try {
      await batchReplaceSessionsInCloud(
        user.uid,
        [],
        cloned,
        hosts[0]?.id || DEFAULT_HOSTS[0].id
      );
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleClearActiveMonth = async () => {
    if (!canEdit) return;
    setConfirmClearMonth(false);

    const { startISO, endISO, label } = activeMonthBounds;
    const idsToDelete = sessions
      .filter((s) => s.date >= startISO && s.date <= endISO)
      .map((s) => s.id);

    if (idsToDelete.length === 0) {
      showToast(`${label} ya está completamente vacío`);
      return;
    }

    const fallbackHostId = hosts[0]?.id || DEFAULT_HOSTS[0].id;
    setSessions((prev) =>
      prev.filter((s) => s.date < startISO || s.date > endISO)
    );
    showToast(`Se borraron ${idsToDelete.length} lives de ${label.toLowerCase()}`);

    try {
      await batchReplaceSessionsInCloud(user.uid, idsToDelete, [], fallbackHostId);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  // ── Attendance (Check-in / Check-out) Handlers ──
  const handleCreateAttendanceLog = async (data: Omit<AttendanceLog, 'id'>) => {
    if (!canEdit) return;
    const newLog: AttendanceLog = {
      ...data,
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setAttendanceLogs((prev) => [...prev, newLog]);
    const hostName = hostsById[newLog.hostId]?.name || 'Personal';
    showToast(
      newLog.checkOut
        ? `Asistencia registrada para ${hostName} (${newLog.checkIn}–${newLog.checkOut})`
        : `Ingreso marcado para ${hostName} (${newLog.checkIn})`
    );

    try {
      await createAttendanceLogInCloud(user.uid, newLog);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleUpdateAttendanceLog = async (updated: AttendanceLog) => {
    if (!canEdit) return;
    setAttendanceLogs((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    showToast('Registro de horas actualizado');

    try {
      await updateAttendanceLogInCloud(user.uid, updated);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleDeleteAttendanceLog = async (logId: string) => {
    if (!canEdit) return;
    setAttendanceLogs((prev) => prev.filter((item) => item.id !== logId));
    showToast('Registro de asistencia eliminado');

    try {
      await deleteAttendanceLogInCloud(logId);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  // ── Team & Store Handlers ──
  const handleAddHost = async (hostData: Omit<HostProfile, 'id'>) => {
    if (!canEdit) return;
    const newHost: HostProfile = {
      ...hostData,
      id: `host-${Date.now()}`,
    };
    setHosts((prev) => [...prev, newHost]);
    showToast(`${newHost.name} agregado al equipo`);

    try {
      await createHostInCloud(user.uid, newHost);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleUpdateHost = async (updated: HostProfile) => {
    if (!canEdit) return;
    const cleanHost: HostProfile = {
      ...updated,
      name: updated.name.trim().slice(0, 80) || 'Sin nombre',
    };
    setHosts((prev) => prev.map((h) => (h.id === cleanHost.id ? cleanHost : h)));

    try {
      await updateHostInCloud(user.uid, cleanHost);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleDeleteHost = async (hostId: string) => {
    if (!canEdit || hosts.length <= 1) return;
    const fallbackHost = hosts.find((h) => h.id !== hostId);
    const affectedSessions = sessions.filter(
      (s) => s.hostId === hostId || s.secondaryHostId === hostId
    );

    setHosts((prev) => prev.filter((h) => h.id !== hostId));
    if (fallbackHost) {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.hostId !== hostId && s.secondaryHostId !== hostId) return s;
          const nextPrimary = s.hostId === hostId ? fallbackHost.id : s.hostId;
          const nextSecondary =
            s.secondaryHostId === hostId || s.secondaryHostId === nextPrimary
              ? undefined
              : s.secondaryHostId;
          return { ...s, hostId: nextPrimary, secondaryHostId: nextSecondary };
        })
      );
    }
    if (filters.hostId === hostId) {
      setFilters((f) => ({ ...f, hostId: 'all' }));
    }
    showToast('Integrante eliminado');

    try {
      await deleteHostInCloud(
        user.uid,
        hostId,
        fallbackHost?.id,
        affectedSessions
      );
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleAddStore = async (storeName: string) => {
    if (!canEdit) return;
    const cleaned = storeName.trim().slice(0, 80);
    if (!cleaned) return;
    const nextStores = [...stores, cleaned];
    setStores(nextStores);
    showToast(`Tienda "${cleaned}" agregada`);

    try {
      await saveWorkspaceStores(user.uid, nextStores);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const handleDeleteStore = async (storeName: string) => {
    if (!canEdit || stores.length <= 1) return;
    const nextStores = stores.filter((s) => s !== storeName);
    setStores(nextStores);
    if (filters.store === storeName) {
      setFilters((f) => ({ ...f, store: 'all' }));
    }
    showToast(`Tienda "${storeName}" quitada`);

    try {
      await saveWorkspaceStores(user.uid, nextStores);
    } catch (err) {
      setCloudError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const navItems: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'calendar', label: 'Calendario semanal', icon: <Calendar className="w-4 h-4" /> },
    { id: 'matrix', label: 'Matriz 6 canales', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'table', label: 'Tabla cronograma', icon: <Table2 className="w-4 h-4" /> },
    { id: 'attendance', label: 'Control de horas', icon: <Clock className="w-4 h-4" /> },
    ...(canEdit
      ? [{ id: 'team' as ViewMode, label: 'Personal y pagos', icon: <Users className="w-4 h-4" /> }]
      : []),
    ...(isAdmin
      ? [
          {
            id: 'users' as ViewMode,
            label: 'Usuarios y accesos',
            icon: <ShieldCheck className="w-4 h-4" />,
          },
        ]
      : []),
  ];

  const activeNavTitle =
    navItems.find((n) => n.id === activeView)?.label || 'Calendario semanal';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <span className="text-base font-bold tracking-tight text-crimson-700 dark:text-periwinkle-300 whitespace-nowrap">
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
                  ? 'bg-crimson-700 dark:bg-periwinkle-300 text-slate-50 dark:text-slate-950 font-semibold'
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
            onClick={handleToggleTheme}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {isDark ? (
                <Moon className="w-4 h-4 text-periwinkle-300 shrink-0" />
              ) : (
                <Sun className="w-4 h-4 text-crimson-700 shrink-0" />
              )}
              <span>{isDark ? 'Tema oscuro' : 'Tema claro'}</span>
            </span>
            <span
              aria-hidden="true"
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                isDark ? 'bg-periwinkle-300' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full shadow-xs transition-transform ${
                  isDark ? 'translate-x-4.5 bg-slate-950' : 'translate-x-1 bg-white'
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Scrollable Sidebar Body */}
      <div className="p-4 space-y-4 overflow-y-auto flex-1">
        {/* Dynamic Multi-Year Month & Week Switcher */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Periodo por semanas
            </span>
            <div className="inline-flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleStepMonth(-1)}
                aria-label="Mes anterior"
                title="Mes anterior"
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleStepMonth(1)}
                aria-label="Mes siguiente"
                title="Mes siguiente"
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-[1fr_76px] gap-1.5">
            <select
              aria-label="Seleccionar mes"
              value={activeMonth}
              onChange={(e) => handleSelectMonthYear(activeYear, Number(e.target.value))}
              className="w-full px-2 py-1.5 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-crimson-700 dark:focus:ring-periwinkle-300"
            >
              {MONTH_NAMES_ES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Seleccionar año"
              value={activeYear}
              onChange={(e) => handleSelectMonthYear(Number(e.target.value), activeMonth)}
              className="w-full px-2 py-1.5 text-xs font-mono font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 tabular-nums focus:outline-none focus:ring-2 focus:ring-crimson-700 dark:focus:ring-periwinkle-300"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {activeMonthWeeks.map((w) => {
              const isSelected = w.mondayISO === activeWeekStartISO;
              return (
                <button
                  key={w.mondayISO}
                  type="button"
                  onClick={() => {
                    setWeekStart(w.monday);
                    setMobileMenuOpen(false);
                  }}
                  title={w.label}
                  className={`px-2 py-1.5 text-[11px] font-medium rounded border text-left transition-colors truncate cursor-pointer tabular-nums ${
                    isSelected
                      ? 'bg-crimson-700 dark:bg-periwinkle-300 text-slate-50 dark:text-slate-950 border-crimson-700 dark:border-periwinkle-300 font-semibold'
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
                        ? 'bg-white dark:bg-slate-950 text-crimson-700 dark:text-crimson-300 shadow-xs'
                        : 'bg-white dark:bg-slate-950 text-periwinkle-700 dark:text-periwinkle-300 shadow-xs'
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
          {canEdit && (
            <>
              <button
                type="button"
                onClick={handleRepeatThroughMonthEnd}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-left cursor-pointer"
              >
                <CalendarRange className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span>Repetir semana en el mes</span>
              </button>
              <button
                type="button"
                onClick={handleCopyWeekForward}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-left cursor-pointer"
              >
                <CopyPlus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <span>Copiar a semana siguiente</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              exportScheduleCSV(
                monthSessionsAll,
                hostsById,
                activeMonthBounds.shortLabel
              )
            }
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-left cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            <span>Exportar {activeMonthBounds.shortLabel} (CSV)</span>
          </button>
          {canEdit &&
            (confirmClearMonth ? (
              <div className="p-2 rounded-md border border-crimson-200 dark:border-crimson-500/40 bg-crimson-50/70 dark:bg-crimson-950/40 space-y-2">
                <div className="text-[11px] font-medium text-crimson-800 dark:text-crimson-200">
                  ¿Borrar todos los lives de {activeMonthBounds.label.toLowerCase()}?
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleClearActiveMonth}
                    className="flex-1 px-2 py-1 text-[11px] font-semibold text-slate-50 bg-crimson-700 hover:bg-crimson-800 rounded cursor-pointer"
                  >
                    Sí, borrar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearMonth(false)}
                    className="flex-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearMonth(true)}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-crimson-700 dark:text-crimson-300 hover:bg-crimson-50 dark:hover:bg-crimson-950/40 rounded-md transition-colors text-left cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Limpiar {activeMonthBounds.shortLabel}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Authenticated Account & Cloud Sync Footer */}
      <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
        <div className="space-y-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {currentMember.displayName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              <span>{ROLE_LABELS[currentMember.role]}</span>
              <span aria-hidden="true" className="mx-1 text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <Cloud className="w-3 h-3 shrink-0" />
                {cloudSyncing ? 'Sincronizando…' : 'Firebase'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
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
          {activeView !== 'users' && (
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
                onClick={() => setWeekStart(getWeekStartMonday(new Date()))}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Hoy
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
          )}

          {/* Right: Single Primary Action */}
          <div className="shrink-0">
            {canEdit && activeView !== 'users' ? (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Programar Live</span>
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {ROLE_LABELS[currentMember.role]}
              </span>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-[1440px] w-full mx-auto">
          {/* Compact Weekly Metrics Strip (hidden on Users view) */}
          {activeView !== 'users' && (
            <div
              className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg grid divide-y lg:divide-y-0 divide-x divide-slate-200 dark:divide-slate-800 ${
                canEdit ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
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
                  <span className="font-semibold text-crimson-700 dark:text-crimson-300">
                    CasaLinda {formatHours(weekStats.casalindaHours)}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    /
                  </span>
                  <span className="font-semibold text-periwinkle-700 dark:text-periwinkle-300">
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

              {canEdit && (
                <div className="px-4 py-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Pago semana · Acum. {activeMonthBounds.shortLabel}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                    <span className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrencyPEN(weekStats.estimatedWeekPay)}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      ({formatCurrencyPEN(weekStats.estimatedMonthPay)} mes)
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Conflict Resolution Strip (Only displayed if actual conflicts exist) */}
          {activeView !== 'users' && weekStats.errorSessionIds.length > 0 && (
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
              {canEdit && (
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
              )}
            </div>
          )}

          {/* Active Filters Summary Line */}
          {hasActiveFilters &&
            activeView !== 'team' &&
            activeView !== 'users' &&
            activeView !== 'attendance' && (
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

          {/* Recharts Monthly Hours Breakdown Section */}
          {(activeView === 'calendar' || activeView === 'team') && (
            <DecemberHoursCharts
              monthSessions={monthSessionsAll}
              monthLabel={activeMonthBounds.label}
              monthShortLabel={activeMonthBounds.shortLabel}
              monthWeeks={activeMonthWeeks}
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
              readOnly={!canEdit}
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
              readOnly={!canEdit}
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
              readOnly={!canEdit}
            />
          )}

          {activeView === 'attendance' && (
            <AttendanceTrackerView
              logs={attendanceLogs}
              weekDates={weekDates}
              weekLabel={weekLabel}
              monthBounds={activeMonthBounds}
              weekSessions={weekSessionsAll}
              monthSessions={monthSessionsAll}
              hosts={hosts}
              hostsById={hostsById}
              stores={stores}
              onCreateLog={handleCreateAttendanceLog}
              onUpdateLog={handleUpdateAttendanceLog}
              onDeleteLog={handleDeleteAttendanceLog}
              onUpdateHost={handleUpdateHost}
              onDeleteHost={handleDeleteHost}
              readOnly={!canEdit}
            />
          )}

          {activeView === 'team' && canEdit && (
            <PayrollAndTeamView
              weekSessions={weekSessionsAll}
              monthSessions={monthSessionsAll}
              weekLabel={weekLabel}
              monthLabel={activeMonthBounds.label}
              monthShortLabel={activeMonthBounds.shortLabel}
              hosts={hosts}
              stores={stores}
              onAddHost={handleAddHost}
              onUpdateHost={handleUpdateHost}
              onDeleteHost={handleDeleteHost}
              onAddStore={handleAddStore}
              onDeleteStore={handleDeleteStore}
            />
          )}

          {activeView === 'users' && isAdmin && (
            <UserManagementView
              currentAdminUid={user.uid}
              members={teamMembers}
              onNotify={showToast}
              onFatalError={(err) => setCloudError(err)}
            />
          )}

          {/* Mobile week label helper */}
          {activeView !== 'users' && (
            <div className="sm:hidden text-center text-xs text-slate-400 dark:text-slate-500 font-mono pb-4">
              Semana: {weekLabel} ({formatShortDateES(weekDates[0])} –{' '}
              {formatShortDateES(weekDates[6])})
            </div>
          )}
        </main>
      </div>

      {/* Create / Edit Live Modal (Editors & Admins only) */}
      {canEdit && (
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
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-crimson-700 dark:bg-periwinkle-300 text-slate-50 dark:text-slate-950 text-xs font-semibold px-4 py-2.5 rounded-lg shadow-lg border border-crimson-800 dark:border-periwinkle-200 max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
