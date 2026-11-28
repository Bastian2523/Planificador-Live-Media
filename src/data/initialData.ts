import { AccountId, HostProfile, LiveSession, SocialNetwork } from '../types/schedule';
import { formatDateISO, getWeekStartMonday } from '../utils/scheduleUtils';

export const CAMPAIGN_YEAR = 2026;
export const CAMPAIGN_MONTH_INDEX = 11; // December (0-indexed)
export const DECEMBER_FIRST_DATE = new Date(CAMPAIGN_YEAR, CAMPAIGN_MONTH_INDEX, 1);
export const DECEMBER_START_WEEK_MONDAY = getWeekStartMonday(DECEMBER_FIRST_DATE);
export const DECEMBER_START_ISO = `${CAMPAIGN_YEAR}-12-01`;
export const DECEMBER_END_ISO = `${CAMPAIGN_YEAR}-12-24`;

export const DEFAULT_HOSTS: HostProfile[] = [
  {
    id: 'host-chica-1',
    name: 'Chica 1 (Horario 1)',
    experience: 'sin_experiencia',
    hourlyRate: 20,
    isPaid: true,
    active: true,
  },
  {
    id: 'host-chica-2',
    name: 'Chica 2 (Horario 2)',
    experience: 'con_experiencia',
    hourlyRate: 50,
    isPaid: true,
    active: true,
  },
  {
    id: 'host-angelica',
    name: 'Angelica',
    experience: 'con_experiencia',
    hourlyRate: 0,
    isPaid: false,
    active: true,
  },
];

export const DEFAULT_STORES: string[] = [
  'Breña',
  'Complejo',
  'Surco',
  'Puno Principal',
  'Huánuco',
  'Aviación 1',
];

interface WeekdayTemplateSlot {
  /** 0 = Lunes, 1 = Martes, 2 = Miércoles, 3 = Jueves, 4 = Viernes, 5 = Sábado */
  weekday: number;
  startTime: string;
  endTime: string;
  account: AccountId;
  network: SocialNetwork;
  hostId: string;
  store: string;
  notes?: string;
}

const WEEKLY_TEMPLATE: WeekdayTemplateSlot[] = [
  // ── HORARIO 1 · CHICA 1 (14:00 – 18:00 · S/ 20/h · Lun a Vie) ──
  {
    weekday: 0,
    startTime: '14:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-chica-1',
    store: 'Breña',
    notes: 'Horario 1 · Tarde',
  },
  {
    weekday: 1,
    startTime: '14:00',
    endTime: '18:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-chica-1',
    store: 'Complejo',
    notes: 'Horario 1 · Tarde',
  },
  {
    weekday: 2,
    startTime: '14:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-chica-1',
    store: 'Surco',
    notes: 'Horario 1 · Tarde',
  },
  {
    weekday: 3,
    startTime: '14:00',
    endTime: '18:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-chica-1',
    store: 'Puno Principal',
    notes: 'Horario 1 · Tarde',
  },
  {
    weekday: 4,
    startTime: '14:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-chica-1',
    store: 'Puno Principal',
    notes: 'Horario 1 · Tarde',
  },

  // ── HORARIO 2 · CHICA 2 (20:00 – 23:00 · S/ 50/h · Lun a Vie · Huánuco) ──
  {
    weekday: 0,
    startTime: '20:00',
    endTime: '23:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-chica-2',
    store: 'Huánuco',
    notes: 'Horario 2 · Noche',
  },
  {
    weekday: 1,
    startTime: '20:00',
    endTime: '23:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-chica-2',
    store: 'Huánuco',
    notes: 'Horario 2 · Noche',
  },
  {
    weekday: 2,
    startTime: '20:00',
    endTime: '23:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-chica-2',
    store: 'Huánuco',
    notes: 'Horario 2 · Noche',
  },
  {
    weekday: 3,
    startTime: '20:00',
    endTime: '23:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-chica-2',
    store: 'Huánuco',
    notes: 'Horario 2 · Noche',
  },
  {
    weekday: 4,
    startTime: '20:00',
    endTime: '23:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-chica-2',
    store: 'Huánuco',
    notes: 'Horario 2 · Noche',
  },

  // ── ANGELICA (Sin pago · Lun a Sáb · Canales sin cruce) ──
  // Lunes (Puno Principal)
  {
    weekday: 0,
    startTime: '12:00',
    endTime: '14:00',
    account: 'multimark',
    network: 'instagram',
    hostId: 'host-angelica',
    store: 'Puno Principal',
  },
  {
    weekday: 0,
    startTime: '16:00',
    endTime: '18:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-angelica',
    store: 'Puno Principal',
    notes: 'En paralelo con Chica 1 (CasaLinda TikTok)',
  },
  {
    weekday: 0,
    startTime: '18:00',
    endTime: '20:00',
    account: 'casalinda',
    network: 'facebook',
    hostId: 'host-angelica',
    store: 'Puno Principal',
  },

  // Martes (Breña)
  {
    weekday: 1,
    startTime: '12:00',
    endTime: '14:00',
    account: 'casalinda',
    network: 'instagram',
    hostId: 'host-angelica',
    store: 'Breña',
  },
  {
    weekday: 1,
    startTime: '16:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-angelica',
    store: 'Breña',
    notes: 'En paralelo con Chica 1 (MultiMark TikTok)',
  },
  {
    weekday: 1,
    startTime: '18:00',
    endTime: '20:00',
    account: 'multimark',
    network: 'facebook',
    hostId: 'host-angelica',
    store: 'Breña',
  },

  // Miércoles (Aviación 1)
  {
    weekday: 2,
    startTime: '09:00',
    endTime: '11:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-angelica',
    store: 'Aviación 1',
  },
  {
    weekday: 2,
    startTime: '12:00',
    endTime: '14:00',
    account: 'multimark',
    network: 'facebook',
    hostId: 'host-angelica',
    store: 'Aviación 1',
  },
  {
    weekday: 2,
    startTime: '16:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'instagram',
    hostId: 'host-angelica',
    store: 'Aviación 1',
    notes: 'CasaLinda IG en paralelo con Chica 1 (CasaLinda TikTok)',
  },

  // Jueves (Surco)
  {
    weekday: 3,
    startTime: '12:00',
    endTime: '14:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-angelica',
    store: 'Surco',
  },
  {
    weekday: 3,
    startTime: '16:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'instagram',
    hostId: 'host-angelica',
    store: 'Surco',
  },
  {
    weekday: 3,
    startTime: '18:00',
    endTime: '20:00',
    account: 'multimark',
    network: 'facebook',
    hostId: 'host-angelica',
    store: 'Surco',
  },

  // Viernes (Aviación 1)
  {
    weekday: 4,
    startTime: '09:00',
    endTime: '11:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-angelica',
    store: 'Aviación 1',
  },
  {
    weekday: 4,
    startTime: '12:00',
    endTime: '14:00',
    account: 'multimark',
    network: 'facebook',
    hostId: 'host-angelica',
    store: 'Aviación 1',
  },
  {
    weekday: 4,
    startTime: '16:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'instagram',
    hostId: 'host-angelica',
    store: 'Aviación 1',
  },

  // Sábado (Puno Principal)
  {
    weekday: 5,
    startTime: '12:00',
    endTime: '14:00',
    account: 'casalinda',
    network: 'tiktok',
    hostId: 'host-angelica',
    store: 'Puno Principal',
  },
  {
    weekday: 5,
    startTime: '16:00',
    endTime: '18:00',
    account: 'casalinda',
    network: 'instagram',
    hostId: 'host-angelica',
    store: 'Puno Principal',
  },
  {
    weekday: 5,
    startTime: '18:00',
    endTime: '20:00',
    account: 'multimark',
    network: 'tiktok',
    hostId: 'host-angelica',
    store: 'Puno Principal',
  },
];

/**
 * Generates the entire December schedule repeating the weekly pattern
 * from December 1 through December 24 (inclusive) with zero collisions.
 */
export function buildDecemberCampaignSessions(year: number = CAMPAIGN_YEAR): LiveSession[] {
  const result: LiveSession[] = [];

  for (let day = 1; day <= 24; day++) {
    const current = new Date(year, CAMPAIGN_MONTH_INDEX, day);
    const jsDay = current.getDay(); // 0=Sun, 1=Mon ... 6=Sat
    if (jsDay === 0) continue; // Domingo libre
    const weekdayIdx = jsDay - 1; // 0=Lun ... 5=Sáb
    const dateISO = formatDateISO(current);

    const slotsForDay = WEEKLY_TEMPLATE.filter((slot) => slot.weekday === weekdayIdx);
    slotsForDay.forEach((slot, idx) => {
      result.push({
        id: `dec-${dateISO}-${idx}`,
        date: dateISO,
        startTime: slot.startTime,
        endTime: slot.endTime,
        account: slot.account,
        network: slot.network,
        hostId: slot.hostId,
        store: slot.store,
        notes: slot.notes,
      });
    });
  }

  return result;
}

export const DECEMBER_WEEKS = [
  { label: 'Sem 1 · 1–6 dic', monday: getWeekStartMonday(new Date(CAMPAIGN_YEAR, 11, 1)) },
  { label: 'Sem 2 · 7–13 dic', monday: getWeekStartMonday(new Date(CAMPAIGN_YEAR, 11, 7)) },
  { label: 'Sem 3 · 14–20 dic', monday: getWeekStartMonday(new Date(CAMPAIGN_YEAR, 11, 14)) },
  { label: 'Sem 4 · 21–24 dic', monday: getWeekStartMonday(new Date(CAMPAIGN_YEAR, 11, 21)) },
];
