import { deleteApp, initializeApp } from 'firebase/app';
import {
  User,
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';
import {
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import {
  AttendanceLog,
  HostProfile,
  LiveSession,
  TeamMember,
  UserRole,
} from '../types/schedule';

export const MAIN_WORKSPACE_ID = 'main';
export const BOOTSTRAP_ADMIN_EMAIL = 'vmadrida23@gmail.com';

const SAFE_ID_REGEX = /[^a-zA-Z0-9_-]/g;

export function sanitizeId(raw: string, prefix = 'id'): string {
  const cleaned = raw.replace(SAFE_ID_REGEX, '-').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${prefix}-${Date.now()}`;
}

function sanitizeText(value: string, maxLength: number, fallback: string): string {
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeOptionalNotes(value?: string): string {
  return (value || '').trim().slice(0, 300);
}

function sanitizeOptionalHostId(value: string | undefined, primaryHostId: string): string {
  if (!value) return '';
  const cleaned = value.replace(SAFE_ID_REGEX, '-').slice(0, 120);
  if (!cleaned || cleaned === primaryHostId) return '';
  return cleaned;
}

function sanitizeRate(rate: number, isPaid: boolean): number {
  if (!isPaid) return 0;
  const num = Number(rate);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(10000, Math.round(num * 100) / 100);
}

function sanitizeBreakMinutes(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(480, Math.round(num));
}

function sanitizeOptionalTime(value?: string): string {
  const trimmed = (value || '').trim();
  return /^\d{2}:\d{2}$/.test(trimmed) ? trimmed : '';
}

function sanitizeOptionalStore(value?: string): string {
  return (value || '').trim().slice(0, 80);
}

function sanitizeStores(stores: string[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const s of stores) {
    const cleaned = s.trim().slice(0, 80);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(cleaned);
    if (unique.length >= 50) break;
  }
  return unique.length > 0 ? unique : ['Breña'];
}

function sanitizeRole(role: string): UserRole {
  if (role === 'admin' || role === 'editor' || role === 'viewer') return role;
  return 'viewer';
}

export interface WorkspaceDocData {
  stores: string[];
  theme: 'light' | 'dark';
  initialized: boolean;
}

/**
 * Resolves the signed-in user's RBAC membership from /teamMembers/{uid}.
 * Automatically registers the bootstrapped primary admin on first sign-in.
 */
export async function resolveCurrentUserMembership(
  user: User
): Promise<TeamMember | null> {
  const emailLower = (user.email || '').trim().toLowerCase();
  const isBootstrapAdmin =
    Boolean(user.emailVerified) && emailLower === BOOTSTRAP_ADMIN_EMAIL;

  const memberPath = `teamMembers/${user.uid}`;
  const memberRef = doc(db, 'teamMembers', user.uid);

  let snap;
  try {
    snap = await getDoc(memberRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (snap.exists()) {
    const d = snap.data();
    const resolved: TeamMember = {
      uid: docIdOrFallback(d.uid, snap.id),
      displayName: String(d.displayName || user.displayName || emailLower || 'Usuario'),
      email: String(d.email || emailLower),
      role: isBootstrapAdmin ? 'admin' : sanitizeRole(String(d.role || 'viewer')),
      active: isBootstrapAdmin ? true : d.active === true,
      createdBy: String(d.createdBy || user.uid),
    };
    return resolved;
  }

  if (isBootstrapAdmin) {
    const displayName = sanitizeText(
      user.displayName || 'Administrador',
      80,
      'Administrador'
    );
    const adminEmail = sanitizeText(emailLower, 120, BOOTSTRAP_ADMIN_EMAIL);
    try {
      await setDoc(memberRef, {
        uid: user.uid,
        displayName,
        email: adminEmail,
        role: 'admin',
        active: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }

    return {
      uid: user.uid,
      displayName,
      email: adminEmail,
      role: 'admin',
      active: true,
      createdBy: user.uid,
    };
  }

  return null;
}

function docIdOrFallback(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

/**
 * Ensures the shared /workspaces/main workspace exists in Firestore.
 * On first Admin login, migrates legacy /users/{uid} cloud data if present,
 * otherwise seeds from fallback stores, hosts, and December campaign sessions.
 */
export async function ensureSharedWorkspace(
  uid: string,
  fallbackStores: string[],
  fallbackHosts: HostProfile[],
  fallbackSessions: LiveSession[],
  fallbackTheme: 'light' | 'dark',
  isAdmin: boolean
): Promise<boolean> {
  const workspacePath = `workspaces/${MAIN_WORKSPACE_ID}`;
  const workspaceRef = doc(db, 'workspaces', MAIN_WORKSPACE_ID);

  let snap;
  try {
    snap = await getDoc(workspaceRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }

  if (snap.exists() || !isAdmin) {
    return false;
  }

  // Best-effort read of legacy per-user workspace so existing Admin cloud edits are preserved
  let seedStores = fallbackStores;
  let seedHosts = fallbackHosts;
  let seedSessions = fallbackSessions;
  let seedTheme: 'light' | 'dark' = fallbackTheme;

  try {
    const legacySnap = await getDoc(doc(db, 'users', uid));
    if (legacySnap.exists()) {
      const legacyData = legacySnap.data();
      if (Array.isArray(legacyData.stores) && legacyData.stores.length > 0) {
        seedStores = legacyData.stores.map((s: unknown) => String(s));
      }
      if (legacyData.theme === 'dark' || legacyData.theme === 'light') {
        seedTheme = legacyData.theme;
      }

      const legacyHostsSnap = await getDocs(
        query(collection(db, 'users', uid, 'hosts'), where('ownerId', '==', uid))
      );
      if (!legacyHostsSnap.empty) {
        seedHosts = legacyHostsSnap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            name: String(d.name || 'Sin nombre'),
            experience:
              d.experience === 'sin_experiencia' ? 'sin_experiencia' : 'con_experiencia',
            hourlyRate: Number(d.hourlyRate || 0),
            isPaid: d.isPaid !== false,
            active: d.active !== false,
          };
        });
      }

      const legacySessionsSnap = await getDocs(
        query(collection(db, 'users', uid, 'sessions'), where('ownerId', '==', uid))
      );
      if (!legacySessionsSnap.empty) {
        seedSessions = legacySessionsSnap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            date: String(d.date),
            startTime: String(d.startTime),
            endTime: String(d.endTime),
            account: d.account === 'multimark' ? 'multimark' : 'casalinda',
            network:
              d.network === 'instagram' || d.network === 'facebook'
                ? d.network
                : 'tiktok',
            hostId: String(d.hostId),
            store: String(d.store),
            notes: d.notes ? String(d.notes) : undefined,
            allowMultistream: Boolean(d.allowMultistream),
          };
        });
      }
    }
  } catch {
    // Legacy workspace does not exist or is unreadable; proceed cleanly with fallback seed
  }

  const cleanStores = sanitizeStores(seedStores);

  // Step 1: Create root shared workspace document first so Master Gate exists() passes
  try {
    await setDoc(workspaceRef, {
      stores: cleanStores,
      theme: seedTheme === 'dark' ? 'dark' : 'light',
      initialized: true,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, workspacePath);
  }

  // Step 2: Seed hosts subcollection
  const validHostIdMap = new Map<string, string>();
  const hostsBatch = writeBatch(db);
  for (const h of seedHosts) {
    const safeHostId = sanitizeId(h.id, 'host');
    validHostIdMap.set(h.id, safeHostId);
    const isPaid = h.isPaid !== false;
    hostsBatch.set(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'hosts', safeHostId), {
      workspaceId: MAIN_WORKSPACE_ID,
      name: sanitizeText(h.name, 80, 'Sin nombre'),
      experience: h.experience === 'sin_experiencia' ? 'sin_experiencia' : 'con_experiencia',
      hourlyRate: sanitizeRate(h.hourlyRate, isPaid),
      isPaid,
      active: h.active !== false,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await hostsBatch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `workspaces/${MAIN_WORKSPACE_ID}/hosts`
    );
  }

  // Step 3: Seed sessions subcollection in chunks (<= 350 per batch)
  const fallbackHostId = Array.from(validHostIdMap.values())[0];
  if (fallbackHostId && seedSessions.length > 0) {
    const CHUNK_SIZE = 350;
    for (let i = 0; i < seedSessions.length; i += CHUNK_SIZE) {
      const chunk = seedSessions.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const s of chunk) {
        const safeSessionId = sanitizeId(s.id, 'live');
        const mappedHostId = validHostIdMap.get(s.hostId) || fallbackHostId;
        const mappedSecondary =
          s.secondaryHostId && validHostIdMap.has(s.secondaryHostId)
            ? sanitizeOptionalHostId(validHostIdMap.get(s.secondaryHostId), mappedHostId)
            : '';
        batch.set(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions', safeSessionId), {
          workspaceId: MAIN_WORKSPACE_ID,
          date: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          account: s.account === 'multimark' ? 'multimark' : 'casalinda',
          network:
            s.network === 'instagram' || s.network === 'facebook'
              ? s.network
              : 'tiktok',
          hostId: mappedHostId,
          secondaryHostId: mappedSecondary,
          store: sanitizeText(s.store, 80, cleanStores[0]),
          notes: sanitizeOptionalNotes(s.notes),
          allowMultistream: Boolean(s.allowMultistream),
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `workspaces/${MAIN_WORKSPACE_ID}/sessions`
        );
      }
    }
  }

  return true;
}

export function subscribeSharedWorkspace(
  callbacks: {
    onWorkspace: (data: WorkspaceDocData) => void;
    onHosts: (hosts: HostProfile[]) => void;
    onSessions: (sessions: LiveSession[]) => void;
    onAttendanceLogs: (logs: AttendanceLog[]) => void;
  },
  onError: (err: Error) => void
): Unsubscribe {
  const unsubWorkspace = onSnapshot(
    doc(db, 'workspaces', MAIN_WORKSPACE_ID),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      callbacks.onWorkspace({
        stores: Array.isArray(d.stores) && d.stores.length > 0 ? d.stores : ['Breña'],
        theme: d.theme === 'dark' ? 'dark' : 'light',
        initialized: Boolean(d.initialized),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `workspaces/${MAIN_WORKSPACE_ID}`);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  const hostsQuery = query(
    collection(db, 'workspaces', MAIN_WORKSPACE_ID, 'hosts'),
    where('workspaceId', '==', MAIN_WORKSPACE_ID)
  );
  const unsubHosts = onSnapshot(
    hostsQuery,
    (snapshot) => {
      const list: HostProfile[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name || 'Sin nombre'),
          experience:
            d.experience === 'sin_experiencia' ? 'sin_experiencia' : 'con_experiencia',
          hourlyRate: Number(d.hourlyRate || 0),
          isPaid: d.isPaid !== false,
          active: d.active !== false,
        };
      });
      list.sort((a, b) => a.id.localeCompare(b.id));
      callbacks.onHosts(list);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `workspaces/${MAIN_WORKSPACE_ID}/hosts`
        );
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  const sessionsQuery = query(
    collection(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions'),
    where('workspaceId', '==', MAIN_WORKSPACE_ID)
  );
  const unsubSessions = onSnapshot(
    sessionsQuery,
    (snapshot) => {
      const list: LiveSession[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          date: String(d.date),
          startTime: String(d.startTime),
          endTime: String(d.endTime),
          account: d.account === 'multimark' ? 'multimark' : 'casalinda',
          network:
            d.network === 'instagram' || d.network === 'facebook'
              ? d.network
              : 'tiktok',
          hostId: String(d.hostId),
          secondaryHostId:
            typeof d.secondaryHostId === 'string' && d.secondaryHostId.trim().length > 0
              ? String(d.secondaryHostId)
              : undefined,
          store: String(d.store),
          notes: d.notes ? String(d.notes) : undefined,
          allowMultistream: Boolean(d.allowMultistream),
        };
      });
      callbacks.onSessions(list);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `workspaces/${MAIN_WORKSPACE_ID}/sessions`
        );
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  const attendanceQuery = query(
    collection(db, 'workspaces', MAIN_WORKSPACE_ID, 'attendanceLogs'),
    where('workspaceId', '==', MAIN_WORKSPACE_ID)
  );
  const unsubAttendance = onSnapshot(
    attendanceQuery,
    (snapshot) => {
      const list: AttendanceLog[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          hostId: String(d.hostId),
          date: String(d.date),
          checkIn: String(d.checkIn),
          checkOut:
            typeof d.checkOut === 'string' && d.checkOut.trim().length === 5
              ? String(d.checkOut)
              : undefined,
          breakMinutes: Number(d.breakMinutes || 0),
          store: d.store ? String(d.store) : undefined,
          notes: d.notes ? String(d.notes) : undefined,
        };
      });
      callbacks.onAttendanceLogs(list);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          `workspaces/${MAIN_WORKSPACE_ID}/attendanceLogs`
        );
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubWorkspace();
    unsubHosts();
    unsubSessions();
    unsubAttendance();
  };
}

/**
 * Admin-only real-time subscription to /teamMembers.
 */
export function subscribeTeamMembers(
  onMembers: (members: TeamMember[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'teamMembers'),
    (snapshot) => {
      const list: TeamMember[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: docIdOrFallback(d.uid, docSnap.id),
          displayName: String(d.displayName || 'Sin nombre'),
          email: String(d.email || ''),
          role: sanitizeRole(String(d.role || 'viewer')),
          active: d.active === true,
          createdBy: String(d.createdBy || ''),
        };
      });

      const roleOrder: Record<UserRole, number> = { admin: 0, editor: 1, viewer: 2 };
      list.sort((a, b) => {
        if (roleOrder[a.role] !== roleOrder[b.role]) {
          return roleOrder[a.role] - roleOrder[b.role];
        }
        return a.displayName.localeCompare(b.displayName, 'es');
      });

      onMembers(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'teamMembers');
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

/**
 * Creates a new Firebase Auth Email/Password user using a temporary secondary
 * Firebase App instance so the currently signed-in Admin is never logged out,
 * then writes the corresponding RBAC record to /teamMembers/{newUid}.
 */
export async function createTeamUserAccount(
  adminUid: string,
  payload: {
    displayName: string;
    email: string;
    password: string;
    role: UserRole;
  }
): Promise<{ member: TeamMember; verificationEmailSent: boolean }> {
  const cleanName = sanitizeText(payload.displayName, 80, 'Usuario');
  const cleanEmail = payload.email.trim().toLowerCase().slice(0, 120);
  const cleanRole = sanitizeRole(payload.role);

  const secondaryAppName = `admin-user-creator-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  let newUid = '';
  let verificationEmailSent = false;

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      cleanEmail,
      payload.password
    );
    newUid = cred.user.uid;

    try {
      await sendEmailVerification(cred.user);
      verificationEmailSent = true;
    } catch {
      verificationEmailSent = false;
    }
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup sign-out error
    }
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Ignore cleanup deleteApp error
    }
  }

  const memberPath = `teamMembers/${newUid}`;
  try {
    await setDoc(doc(db, 'teamMembers', newUid), {
      uid: newUid,
      displayName: cleanName,
      email: cleanEmail,
      role: cleanRole,
      active: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }

  return {
    member: {
      uid: newUid,
      displayName: cleanName,
      email: cleanEmail,
      role: cleanRole,
      active: true,
      createdBy: adminUid,
    },
    verificationEmailSent,
  };
}

export async function updateTeamMemberInCloud(
  memberUid: string,
  updates: {
    displayName: string;
    role: UserRole;
    active: boolean;
  }
): Promise<void> {
  const path = `teamMembers/${memberUid}`;
  try {
    await updateDoc(doc(db, 'teamMembers', memberUid), {
      displayName: sanitizeText(updates.displayName, 80, 'Usuario'),
      role: sanitizeRole(updates.role),
      active: Boolean(updates.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTeamMemberInCloud(memberUid: string): Promise<void> {
  const path = `teamMembers/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'teamMembers', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function sendMemberPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

// ── Shared Workspace CRUD Helpers ──

export async function saveWorkspaceStores(uid: string, stores: string[]): Promise<void> {
  const path = `workspaces/${MAIN_WORKSPACE_ID}`;
  try {
    await updateDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID), {
      stores: sanitizeStores(stores),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveWorkspaceTheme(
  uid: string,
  theme: 'light' | 'dark'
): Promise<void> {
  const path = `workspaces/${MAIN_WORKSPACE_ID}`;
  try {
    await updateDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID), {
      theme,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createHostInCloud(uid: string, host: HostProfile): Promise<void> {
  const safeId = sanitizeId(host.id, 'host');
  const path = `workspaces/${MAIN_WORKSPACE_ID}/hosts/${safeId}`;
  const isPaid = host.isPaid !== false;
  try {
    await setDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'hosts', safeId), {
      workspaceId: MAIN_WORKSPACE_ID,
      name: sanitizeText(host.name, 80, 'Sin nombre'),
      experience: host.experience === 'sin_experiencia' ? 'sin_experiencia' : 'con_experiencia',
      hourlyRate: sanitizeRate(host.hourlyRate, isPaid),
      isPaid,
      active: host.active !== false,
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHostInCloud(uid: string, host: HostProfile): Promise<void> {
  const safeId = sanitizeId(host.id, 'host');
  const path = `workspaces/${MAIN_WORKSPACE_ID}/hosts/${safeId}`;
  const isPaid = host.isPaid !== false;
  try {
    await updateDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'hosts', safeId), {
      name: sanitizeText(host.name, 80, 'Sin nombre'),
      experience: host.experience === 'sin_experiencia' ? 'sin_experiencia' : 'con_experiencia',
      hourlyRate: sanitizeRate(host.hourlyRate, isPaid),
      isPaid,
      active: host.active !== false,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHostInCloud(
  uid: string,
  hostId: string,
  fallbackHostId: string | undefined,
  sessionsToReassign: LiveSession[]
): Promise<void> {
  // Reassign primary host or clear secondary host before removing host so hostExists() stays valid
  if (sessionsToReassign.length > 0) {
    const CHUNK_SIZE = 350;
    for (let i = 0; i < sessionsToReassign.length; i += CHUNK_SIZE) {
      const chunk = sessionsToReassign.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const s of chunk) {
        const nextPrimary = s.hostId === hostId && fallbackHostId ? fallbackHostId : s.hostId;
        const nextSecondary =
          s.secondaryHostId === hostId || s.secondaryHostId === nextPrimary
            ? ''
            : s.secondaryHostId || '';
        batch.update(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions', s.id), {
          hostId: nextPrimary,
          secondaryHostId: nextSecondary,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.UPDATE,
          `workspaces/${MAIN_WORKSPACE_ID}/sessions`
        );
      }
    }
  }

  const path = `workspaces/${MAIN_WORKSPACE_ID}/hosts/${hostId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'hosts', hostId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSessionInCloud(
  uid: string,
  session: LiveSession
): Promise<void> {
  const safeId = sanitizeId(session.id, 'live');
  const path = `workspaces/${MAIN_WORKSPACE_ID}/sessions/${safeId}`;
  const cleanHostId = sanitizeId(session.hostId, 'host');
  const cleanSecondaryHostId = sanitizeOptionalHostId(session.secondaryHostId, cleanHostId);
  try {
    await setDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions', safeId), {
      workspaceId: MAIN_WORKSPACE_ID,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      account: session.account === 'multimark' ? 'multimark' : 'casalinda',
      network:
        session.network === 'instagram' || session.network === 'facebook'
          ? session.network
          : 'tiktok',
      hostId: cleanHostId,
      secondaryHostId: cleanSecondaryHostId,
      store: sanitizeText(session.store, 80, 'Breña'),
      notes: sanitizeOptionalNotes(session.notes),
      allowMultistream: Boolean(session.allowMultistream),
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionInCloud(
  uid: string,
  session: LiveSession
): Promise<void> {
  const safeId = sanitizeId(session.id, 'live');
  const path = `workspaces/${MAIN_WORKSPACE_ID}/sessions/${safeId}`;
  const cleanHostId = sanitizeId(session.hostId, 'host');
  const cleanSecondaryHostId = sanitizeOptionalHostId(session.secondaryHostId, cleanHostId);
  try {
    await updateDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions', safeId), {
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      account: session.account === 'multimark' ? 'multimark' : 'casalinda',
      network:
        session.network === 'instagram' || session.network === 'facebook'
          ? session.network
          : 'tiktok',
      hostId: cleanHostId,
      secondaryHostId: cleanSecondaryHostId,
      store: sanitizeText(session.store, 80, 'Breña'),
      notes: sanitizeOptionalNotes(session.notes),
      allowMultistream: Boolean(session.allowMultistream),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSessionInCloud(sessionId: string): Promise<void> {
  const path = `workspaces/${MAIN_WORKSPACE_ID}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function batchReplaceSessionsInCloud(
  uid: string,
  idsToDelete: string[],
  sessionsToCreate: LiveSession[],
  fallbackHostId: string
): Promise<void> {
  const CHUNK_SIZE = 350;

  // Delete phase
  for (let i = 0; i < idsToDelete.length; i += CHUNK_SIZE) {
    const chunk = idsToDelete.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.delete(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `workspaces/${MAIN_WORKSPACE_ID}/sessions`
      );
    }
  }

  // Create phase
  for (let i = 0; i < sessionsToCreate.length; i += CHUNK_SIZE) {
    const chunk = sessionsToCreate.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const s of chunk) {
      const safeId = sanitizeId(s.id, 'live');
      const cleanHostId = sanitizeId(s.hostId || fallbackHostId, 'host');
      const cleanSecondaryHostId = sanitizeOptionalHostId(s.secondaryHostId, cleanHostId);
      batch.set(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'sessions', safeId), {
        workspaceId: MAIN_WORKSPACE_ID,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        account: s.account === 'multimark' ? 'multimark' : 'casalinda',
        network:
          s.network === 'instagram' || s.network === 'facebook'
            ? s.network
            : 'tiktok',
        hostId: cleanHostId,
        secondaryHostId: cleanSecondaryHostId,
        store: sanitizeText(s.store, 80, 'Breña'),
        notes: sanitizeOptionalNotes(s.notes),
        allowMultistream: Boolean(s.allowMultistream),
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `workspaces/${MAIN_WORKSPACE_ID}/sessions`
      );
    }
  }
}

// ── Attendance Log CRUD Helpers ──

export async function createAttendanceLogInCloud(
  uid: string,
  log: AttendanceLog
): Promise<void> {
  const safeId = sanitizeId(log.id, 'att');
  const path = `workspaces/${MAIN_WORKSPACE_ID}/attendanceLogs/${safeId}`;
  try {
    await setDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'attendanceLogs', safeId), {
      workspaceId: MAIN_WORKSPACE_ID,
      hostId: sanitizeId(log.hostId, 'host'),
      date: log.date,
      checkIn: log.checkIn,
      checkOut: sanitizeOptionalTime(log.checkOut),
      breakMinutes: sanitizeBreakMinutes(log.breakMinutes),
      store: sanitizeOptionalStore(log.store),
      notes: sanitizeOptionalNotes(log.notes),
      updatedBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAttendanceLogInCloud(
  uid: string,
  log: AttendanceLog
): Promise<void> {
  const safeId = sanitizeId(log.id, 'att');
  const path = `workspaces/${MAIN_WORKSPACE_ID}/attendanceLogs/${safeId}`;
  try {
    await updateDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'attendanceLogs', safeId), {
      hostId: sanitizeId(log.hostId, 'host'),
      date: log.date,
      checkIn: log.checkIn,
      checkOut: sanitizeOptionalTime(log.checkOut),
      breakMinutes: sanitizeBreakMinutes(log.breakMinutes),
      store: sanitizeOptionalStore(log.store),
      notes: sanitizeOptionalNotes(log.notes),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttendanceLogInCloud(logId: string): Promise<void> {
  const path = `workspaces/${MAIN_WORKSPACE_ID}/attendanceLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', MAIN_WORKSPACE_ID, 'attendanceLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
