export type AccountId = 'casalinda' | 'multimark';

export type SocialNetwork = 'tiktok' | 'instagram' | 'facebook';

export type ExperienceTier = 'con_experiencia' | 'sin_experiencia';

export type ViewMode = 'calendar' | 'matrix' | 'table' | 'attendance' | 'team' | 'users';

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface TeamMember {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdBy: string;
}

export interface AccountInfo {
  id: AccountId;
  name: string;
  shortName: string;
}

export interface NetworkInfo {
  id: SocialNetwork;
  name: string;
  shortName: string;
}

export interface HostProfile {
  id: string;
  name: string;
  experience: ExperienceTier;
  hourlyRate: number; // S/ per hour
  isPaid: boolean;
  active: boolean;
}

export interface LiveSession {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm (24h)
  endTime: string; // HH:mm (24h)
  account: AccountId;
  network: SocialNetwork;
  hostId: string;
  secondaryHostId?: string;
  store: string;
  notes?: string;
  allowMultistream?: boolean; // Explicit opt-in when same host streams on 2 channels simultaneously from same store
}

export interface AttendanceLog {
  id: string;
  hostId: string;
  date: string; // YYYY-MM-DD
  checkIn: string; // HH:mm (24h)
  checkOut?: string; // HH:mm (24h, empty/undefined while shift is open)
  breakMinutes: number; // Break deduction in minutes (0–480)
  store?: string;
  notes?: string;
}

export type ConflictType = 'channel_overlap' | 'host_store_overlap' | 'host_multistream_warning';

export interface SessionConflict {
  type: ConflictType;
  sessionId: string;
  otherSessionId: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ChannelKey {
  account: AccountId;
  network: SocialNetwork;
}

export interface FilterState {
  account: AccountId | 'all';
  network: SocialNetwork | 'all';
  hostId: string | 'all';
  store: string | 'all';
  search: string;
}
