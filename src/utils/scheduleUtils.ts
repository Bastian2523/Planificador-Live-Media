import {
  AccountId,
  AccountInfo,
  AttendanceLog,
  ChannelKey,
  HostProfile,
  LiveSession,
  NetworkInfo,
  SessionConflict,
  SocialNetwork,
} from '../types/schedule';

export const ACCOUNTS: Record<AccountId, AccountInfo> = {
  casalinda: {
    id: 'casalinda',
    name: 'CasaLinda',
    shortName: 'CasaLinda',
  },
  multimark: {
    id: 'multimark',
    name: 'MultiMark',
    shortName: 'MultiMark',
  },
};

export const ACCOUNT_LIST: AccountInfo[] = [ACCOUNTS.casalinda, ACCOUNTS.multimark];

export const NETWORKS: Record<SocialNetwork, NetworkInfo> = {
  tiktok: {
    id: 'tiktok',
    name: 'TikTok',
    shortName: 'TikTok',
  },
  instagram: {
    id: 'instagram',
    name: 'Instagram',
    shortName: 'IG',
  },
  facebook: {
    id: 'facebook',
    name: 'Facebook',
    shortName: 'FB',
  },
};

export const NETWORK_LIST: NetworkInfo[] = [
  NETWORKS.tiktok,
  NETWORKS.instagram,
  NETWORKS.facebook,
];

export const ALL_CHANNELS: ChannelKey[] = [
  { account: 'casalinda', network: 'tiktok' },
  { account: 'casalinda', network: 'instagram' },
  { account: 'casalinda', network: 'facebook' },
  { account: 'multimark', network: 'tiktok' },
  { account: 'multimark', network: 'instagram' },
  { account: 'multimark', network: 'facebook' },
];

export const DAY_NAMES_ES = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

export const DAY_SHORT_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const MONTH_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

export const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export interface MonthWeekOption {
  index: number;
  label: string;
  shortRange: string;
  monday: Date;
  mondayISO: string;
}

/**
 * Generates all Monday-based weeks that intersect a given (year, monthIndex 0-11).
 * Works cleanly for any past, current, or future year (2026, 2027, 2028...).
 */
export function getMonthWeeks(year: number, monthIndex: number): MonthWeekOption[] {
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);
  const firstMonday = getWeekStartMonday(firstDay);
  const weeks: MonthWeekOption[] = [];

  let cursor = new Date(firstMonday);
  let idx = 1;
  while (cursor <= lastDay) {
    const sunday = addDays(cursor, 6);
    const clipStart = cursor < firstDay ? firstDay : cursor;
    const clipEnd = sunday > lastDay ? lastDay : sunday;
    const shortMonth = MONTH_SHORT_ES[monthIndex];
    const rangeStr =
      clipStart.getDate() === clipEnd.getDate()
        ? `${clipStart.getDate()} ${shortMonth}`
        : `${clipStart.getDate()}–${clipEnd.getDate()} ${shortMonth}`;

    weeks.push({
      index: idx,
      label: `Sem ${idx} · ${rangeStr}`,
      shortRange: rangeStr,
      monday: new Date(cursor),
      mondayISO: formatDateISO(cursor),
    });

    cursor = addDays(cursor, 7);
    idx += 1;
  }

  return weeks;
}

export function getMonthDateBounds(
  year: number,
  monthIndex: number
): { startISO: string; endISO: string; daysInMonth: number; label: string; shortLabel: string } {
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);
  return {
    startISO: formatDateISO(firstDay),
    endISO: formatDateISO(lastDay),
    daysInMonth: lastDay.getDate(),
    label: `${MONTH_NAMES_ES[monthIndex]} ${year}`,
    shortLabel: `${MONTH_SHORT_ES[monthIndex]} ${year}`,
  };
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Returns the Monday of the week containing `date`. */
export function getWeekStartMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

export function getWeekDates(weekStartMonday: Date): string[] {
  return Array.from({ length: 7 }, (_, idx) => formatDateISO(addDays(weekStartMonday, idx)));
}

export function formatWeekRangeLabel(weekStartMonday: Date): string {
  const end = addDays(weekStartMonday, 6);
  const startDay = weekStartMonday.getDate();
  const endDay = end.getDate();
  const startMonth = MONTH_SHORT_ES[weekStartMonday.getMonth()];
  const endMonth = MONTH_SHORT_ES[end.getMonth()];
  if (weekStartMonday.getMonth() === end.getMonth()) {
    return `${startDay}–${endDay} ${startMonth} ${end.getFullYear()}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${end.getFullYear()}`;
}

export function formatShortDateES(iso: string): string {
  const d = parseDateISO(iso);
  const weekdayIdx = d.getDay() === 0 ? 6 : d.getDay() - 1;
  return `${DAY_SHORT_ES[weekdayIdx]} ${d.getDate()} ${MONTH_SHORT_ES[d.getMonth()]}`;
}

export function formatFullDateES(iso: string): string {
  const d = parseDateISO(iso);
  const weekdayIdx = d.getDay() === 0 ? 6 : d.getDay() - 1;
  return `${DAY_NAMES_ES[weekdayIdx]} ${d.getDate()} de ${MONTH_SHORT_ES[d.getMonth()]}`;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(minutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, minutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getDurationHours(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  if (diff <= 0) return 0;
  return Math.round((diff / 60) * 100) / 100;
}

export function getAttendanceDurationHours(
  checkIn: string,
  checkOut?: string,
  breakMinutes = 0
): number {
  if (!checkIn || !checkOut) return 0;
  const rawDiff = timeToMinutes(checkOut) - timeToMinutes(checkIn);
  if (rawDiff <= 0) return 0;
  const netMinutes = Math.max(0, rawDiff - Math.max(0, breakMinutes || 0));
  return Math.round((netMinutes / 60) * 100) / 100;
}

export function formatDurationHM(hours: number): string {
  const totalMin = Math.round(Math.max(0, hours) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} m`;
}

export function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  const a0 = timeToMinutes(startA);
  const a1 = timeToMinutes(endA);
  const b0 = timeToMinutes(startB);
  const b1 = timeToMinutes(endB);
  return a0 < b1 && b0 < a1;
}

export function formatCurrencyPEN(amount: number): string {
  return `S/ ${amount.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatHours(hours: number): string {
  return Number.isInteger(hours) ? `${hours} h` : `${hours.toFixed(1)} h`;
}

export function getChannelLabel(account: AccountId, network: SocialNetwork): string {
  return `${ACCOUNTS[account].name} · ${NETWORKS[network].name}`;
}

export function getSessionHostIds(session: {
  hostId: string;
  secondaryHostId?: string;
}): string[] {
  const ids: string[] = [];
  if (session.hostId) ids.push(session.hostId);
  if (session.secondaryHostId && session.secondaryHostId !== session.hostId) {
    ids.push(session.secondaryHostId);
  }
  return ids;
}

export function getSessionHostsLabel(
  session: { hostId: string; secondaryHostId?: string },
  hostsById: Record<string, HostProfile>
): string {
  const primary = hostsById[session.hostId]?.name || 'Sin asignar';
  if (session.secondaryHostId && session.secondaryHostId !== session.hostId) {
    const secondary = hostsById[session.secondaryHostId]?.name;
    if (secondary) return `${primary} + ${secondary}`;
  }
  return primary;
}

export function getSessionTotalCost(
  session: Pick<LiveSession, 'startTime' | 'endTime' | 'hostId' | 'secondaryHostId'>,
  hostsById: Record<string, HostProfile>
): number {
  const hours = getDurationHours(session.startTime, session.endTime);
  return getSessionHostIds(session).reduce((sum, id) => {
    const host = hostsById[id];
    if (!host || host.isPaid === false) return sum;
    return sum + hours * host.hourlyRate;
  }, 0);
}

/**
 * Evaluates a candidate session against a list of existing sessions.
 * Rules:
 * 1. Channel overlap (same date + overlapping time + same account + same network) -> CRITICAL ERROR.
 *    Different account OR different network at the same time is ALLOWED.
 * 2. Host overlap (same date + overlapping time + same host):
 *    - Different store -> CRITICAL ERROR (a host cannot physically be in 2 stores at once).
 *    - Same store & !allowMultistream -> WARNING (double-booked host unless intentional multistream).
 */
export function detectConflictsForCandidate(
  candidate: Omit<LiveSession, 'id'> & { id?: string },
  allSessions: LiveSession[],
  hostsById: Record<string, HostProfile>
): SessionConflict[] {
  const conflicts: SessionConflict[] = [];
  if (timeToMinutes(candidate.endTime) <= timeToMinutes(candidate.startTime)) {
    return conflicts;
  }

  const sameDay = allSessions.filter(
    (s) => s.date === candidate.date && s.id !== candidate.id
  );

  const candidateHostIds = getSessionHostIds(candidate);

  for (const other of sameDay) {
    if (!timesOverlap(candidate.startTime, candidate.endTime, other.startTime, other.endTime)) {
      continue;
    }

    const otherHostsLabel = getSessionHostsLabel(other, hostsById);

    // Rule 1: Exact same Account + Social Network collision
    if (other.account === candidate.account && other.network === candidate.network) {
      conflicts.push({
        type: 'channel_overlap',
        sessionId: candidate.id || 'draft',
        otherSessionId: other.id,
        severity: 'error',
        message: `Cruce de canal: ${otherHostsLabel} ya transmite en ${getChannelLabel(
          other.account,
          other.network
        )} de ${other.startTime} a ${other.endTime} (${other.store}).`,
      });
    }

    // Rule 2: Any overlapping host (Personal 1 or Personal 2)
    const otherHostIds = getSessionHostIds(other);
    const sharedHostIds = candidateHostIds.filter((id) => otherHostIds.includes(id));

    for (const sharedHostId of sharedHostIds) {
      const sharedHostName = hostsById[sharedHostId]?.name || 'Personal';
      const sameStore =
        other.store.trim().toLowerCase() === candidate.store.trim().toLowerCase();
      if (!sameStore) {
        conflicts.push({
          type: 'host_store_overlap',
          sessionId: candidate.id || 'draft',
          otherSessionId: other.id,
          severity: 'error',
          message: `Cruce de personal: ${sharedHostName} ya está asignado/a en ${other.store} (${getChannelLabel(
            other.account,
            other.network
          )}, ${other.startTime}–${other.endTime}).`,
        });
      } else if (!candidate.allowMultistream && !other.allowMultistream) {
        conflicts.push({
          type: 'host_multistream_warning',
          sessionId: candidate.id || 'draft',
          otherSessionId: other.id,
          severity: 'warning',
          message: `${sharedHostName} ya tiene un live simultáneo en ${getChannelLabel(
            other.account,
            other.network
          )} (${other.startTime}–${other.endTime}). Activa multitransmisión solo si transmitirá con dos equipos a la vez.`,
        });
      }
    }
  }

  return conflicts;
}

/** Computes a map of sessionId -> SessionConflict[] across a set of sessions. */
export function computeAllConflicts(
  sessions: LiveSession[],
  hostsById: Record<string, HostProfile>
): Map<string, SessionConflict[]> {
  const map = new Map<string, SessionConflict[]>();
  for (const session of sessions) {
    const conflicts = detectConflictsForCandidate(session, sessions, hostsById);
    if (conflicts.length > 0) {
      map.set(session.id, conflicts);
    }
  }
  return map;
}

export interface ChannelAvailability {
  account: AccountId;
  network: SocialNetwork;
  isFree: boolean;
  occupiedBy?: {
    session: LiveSession;
    hostName: string;
  };
}

/** Checks availability of all 6 channels for a given date and time range. */
export function getChannelsAvailability(
  date: string,
  startTime: string,
  endTime: string,
  sessions: LiveSession[],
  hostsById: Record<string, HostProfile>,
  excludeSessionId?: string
): ChannelAvailability[] {
  const validRange = timeToMinutes(endTime) > timeToMinutes(startTime);

  return ALL_CHANNELS.map(({ account, network }) => {
    if (!validRange) {
      return { account, network, isFree: true };
    }
    const blocker = sessions.find(
      (s) =>
        s.id !== excludeSessionId &&
        s.date === date &&
        s.account === account &&
        s.network === network &&
        timesOverlap(startTime, endTime, s.startTime, s.endTime)
    );

    if (blocker) {
      return {
        account,
        network,
        isFree: false,
        occupiedBy: {
          session: blocker,
          hostName: getSessionHostsLabel(blocker, hostsById),
        },
      };
    }

    return { account, network, isFree: true };
  });
}

/** Layout helper for side-by-side overlapping blocks in a single day column. */
export interface PositionedSession {
  session: LiveSession;
  colIndex: number;
  colCount: number;
}

export function layoutDaySessions(daySessions: LiveSession[]): PositionedSession[] {
  if (daySessions.length === 0) return [];

  const sorted = [...daySessions].sort((a, b) => {
    const diff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
    if (diff !== 0) return diff;
    return timeToMinutes(b.endTime) - timeToMinutes(a.endTime);
  });

  // Group into connected overlapping clusters
  const clusters: LiveSession[][] = [];
  let currentCluster: LiveSession[] = [];
  let clusterEnd = -1;

  for (const s of sorted) {
    const sStart = timeToMinutes(s.startTime);
    const sEnd = timeToMinutes(s.endTime);
    if (currentCluster.length === 0 || sStart < clusterEnd) {
      currentCluster.push(s);
      clusterEnd = Math.max(clusterEnd, sEnd);
    } else {
      clusters.push(currentCluster);
      currentCluster = [s];
      clusterEnd = sEnd;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const positioned: PositionedSession[] = [];

  for (const cluster of clusters) {
    const columns: LiveSession[][] = [];
    const placement = new Map<string, number>();

    for (const s of cluster) {
      let placed = false;
      for (let c = 0; c < columns.length; c++) {
        const lastInCol = columns[c][columns[c].length - 1];
        if (timeToMinutes(lastInCol.endTime) <= timeToMinutes(s.startTime)) {
          columns[c].push(s);
          placement.set(s.id, c);
          placed = true;
          break;
        }
      }
      if (!placed) {
        columns.push([s]);
        placement.set(s.id, columns.length - 1);
      }
    }

    const totalCols = columns.length;
    for (const s of cluster) {
      positioned.push({
        session: s,
        colIndex: placement.get(s.id) ?? 0,
        colCount: totalCols,
      });
    }
  }

  return positioned;
}

/** Generates a UTF-8 BOM CSV file compatible with Microsoft Excel. */
export function exportScheduleCSV(
  sessions: LiveSession[],
  hostsById: Record<string, HostProfile>,
  weekLabel: string
): void {
  const headers = [
    'Fecha',
    'Día',
    'Hora Inicio',
    'Hora Fin',
    'Horas',
    'Cuenta',
    'Red Social',
    'Personal 1',
    'Personal 2',
    'Tienda',
    'Importe Estimado Total (S/)',
    'Notas',
  ];

  const sorted = [...sessions].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
  });

  const rows = sorted.map((s) => {
    const d = parseDateISO(s.date);
    const dayIdx = d.getDay() === 0 ? 6 : d.getDay() - 1;
    const host1 = hostsById[s.hostId];
    const host2 = s.secondaryHostId ? hostsById[s.secondaryHostId] : undefined;
    const hours = getDurationHours(s.startTime, s.endTime);
    const amount = getSessionTotalCost(s, hostsById);

    return [
      s.date,
      DAY_NAMES_ES[dayIdx],
      s.startTime,
      s.endTime,
      hours.toFixed(1),
      ACCOUNTS[s.account].name,
      NETWORKS[s.network].name,
      host1?.name ?? 'Sin asignar',
      host2?.name ?? '',
      s.store,
      amount.toFixed(2),
      (s.notes || '').replace(/"/g, '""'),
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cronograma-lives-${weekLabel.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Generates a UTF-8 BOM CSV file for attendance logs (check-in / check-out). */
export function exportAttendanceCSV(
  logs: AttendanceLog[],
  hostsById: Record<string, HostProfile>,
  periodLabel: string
): void {
  const headers = [
    'Fecha',
    'Día',
    'Personal',
    'Hora Ingreso',
    'Hora Salida',
    'Descanso (min)',
    'Horas Netas',
    'Tarifa (S/ por h)',
    'Importe Estimado (S/)',
    'Tienda',
    'Notas',
  ];

  const sorted = [...logs].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return timeToMinutes(a.checkIn) - timeToMinutes(b.checkIn);
  });

  const rows = sorted.map((log) => {
    const d = parseDateISO(log.date);
    const dayIdx = d.getDay() === 0 ? 6 : d.getDay() - 1;
    const host = hostsById[log.hostId];
    const hours = getAttendanceDurationHours(log.checkIn, log.checkOut, log.breakMinutes);
    const isPaid = host ? host.isPaid !== false : false;
    const rate = isPaid ? host?.hourlyRate ?? 0 : 0;
    const amount = isPaid ? hours * rate : 0;

    return [
      log.date,
      DAY_NAMES_ES[dayIdx],
      host?.name ?? 'Sin asignar',
      log.checkIn,
      log.checkOut || 'En turno',
      String(log.breakMinutes || 0),
      hours.toFixed(2),
      isPaid ? rate.toFixed(2) : 'Sin pago',
      amount.toFixed(2),
      log.store || '',
      (log.notes || '').replace(/"/g, '""'),
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `control-horas-${periodLabel.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
