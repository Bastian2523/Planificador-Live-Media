import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { TeamMember, UserRole } from '../types/schedule';
import {
  createTeamUserAccount,
  deleteTeamMemberInCloud,
  sendMemberPasswordReset,
  updateTeamMemberInCloud,
} from '../services/firestoreService';

interface UserManagementViewProps {
  currentAdminUid: string;
  members: TeamMember[];
  onNotify: (message: string) => void;
  onFatalError: (err: Error) => void;
}

interface CreatedCredentialSummary {
  displayName: string;
  email: string;
  password: string;
  role: UserRole;
  verificationEmailSent: boolean;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  editor: 'Editor',
  viewer: 'Solo lectura',
};

function generateReadablePassword(): string {
  const words = ['Live', 'Casa', 'Multi', 'Canal', 'Turno', 'Red'];
  const word = words[Math.floor(Math.random() * words.length)];
  const digits = Math.floor(1000 + Math.random() * 9000);
  const symbols = ['!', '#', '*', '@'];
  const sym = symbols[Math.floor(Math.random() * symbols.length)];
  return `${word}${digits}${sym}`;
}

function mapCreateUserError(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Ese correo ya existe en Firebase Authentication. Usa otro correo o pídele al usuario restablecer su contraseña.';
    case 'auth/invalid-email':
      return 'El formato del correo electrónico no es válido.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/operation-not-allowed':
      return 'Debes habilitar "Correo electrónico/contraseña" en Firebase Console → Authentication → Sign-in method antes de crear usuarios.';
    default:
      return 'No se pudo crear la cuenta. Revisa la conexión y que el proveedor Correo electrónico/contraseña esté activo en Firebase.';
  }
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  currentAdminUid,
  members,
  onNotify,
  onFatalError,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(() => generateReadablePassword());
  const [showPassword, setShowPassword] = useState(true);
  const [role, setRole] = useState<UserRole>('editor');
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<CreatedCredentialSummary | null>(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const activeCount = members.filter((m) => m.active).length;

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = displayName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setFormError('Ingresa el nombre de la persona.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Ingresa un correo electrónico válido.');
      return;
    }
    if (password.length < 6) {
      setFormError('La contraseña debe tener mínimo 6 caracteres.');
      return;
    }

    setCreating(true);
    try {
      const { member, verificationEmailSent } = await createTeamUserAccount(
        currentAdminUid,
        {
          displayName: cleanName,
          email: cleanEmail,
          password,
          role,
        }
      );

      setLastCreated({
        displayName: member.displayName,
        email: member.email,
        password,
        role: member.role,
        verificationEmailSent,
      });
      setCopiedCredentials(false);
      setDisplayName('');
      setEmail('');
      setPassword(generateReadablePassword());
      setRole('editor');
      onNotify(`Usuario "${member.displayName}" creado correctamente`);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      if (code.startsWith('auth/')) {
        setFormError(mapCreateUserError(code));
      } else {
        onFatalError(error instanceof Error ? error : new Error(String(error)));
      }
    } finally {
      setCreating(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!lastCreated) return;
    const appUrl = window.location.origin;
    const text = [
      `Acceso Cronograma Live (CasaLinda & MultiMark)`,
      `Enlace: ${appUrl}`,
      `Correo: ${lastCreated.email}`,
      `Contraseña temporal: ${lastCreated.password}`,
      `Rol: ${ROLE_LABELS[lastCreated.role]}`,
      `Nota: Antes de entrar, confirma el enlace de verificación enviado a tu correo.`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedCredentials(true);
      onNotify('Credenciales copiadas al portapapeles');
      window.setTimeout(() => setCopiedCredentials(false), 2500);
    } catch {
      onNotify('No se pudo copiar automáticamente; selecciona el texto manualmente.');
    }
  };

  const handleRoleChange = async (member: TeamMember, nextRole: UserRole) => {
    if (member.uid === currentAdminUid) return;
    setBusyUid(member.uid);
    try {
      await updateTeamMemberInCloud(member.uid, {
        displayName: member.displayName,
        role: nextRole,
        active: member.active,
      });
      onNotify(`Rol de ${member.displayName} actualizado a ${ROLE_LABELS[nextRole]}`);
    } catch (err) {
      onFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleActive = async (member: TeamMember) => {
    if (member.uid === currentAdminUid) return;
    setBusyUid(member.uid);
    try {
      const nextActive = !member.active;
      await updateTeamMemberInCloud(member.uid, {
        displayName: member.displayName,
        role: member.role,
        active: nextActive,
      });
      onNotify(
        nextActive
          ? `Acceso reactivado para ${member.displayName}`
          : `Acceso suspendido para ${member.displayName}`
      );
    } catch (err) {
      onFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusyUid(null);
    }
  };

  const handleSendReset = async (member: TeamMember) => {
    setBusyUid(member.uid);
    try {
      await sendMemberPasswordReset(member.email);
      onNotify(`Enlace para cambiar contraseña enviado a ${member.email}`);
    } catch {
      onNotify('No se pudo enviar el correo de recuperación.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteMember = async (member: TeamMember) => {
    if (member.uid === currentAdminUid) return;
    setBusyUid(member.uid);
    try {
      await deleteTeamMemberInCloud(member.uid);
      setConfirmDeleteUid(null);
      onNotify(`Acceso eliminado para ${member.displayName}`);
    } catch (err) {
      onFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Create User Form */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Crear nuevo usuario
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Genera un correo y contraseña para que otra persona ingrese al cronograma compartido sin cerrar tu sesión de administrador.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {activeCount} activos · {members.length} registrados
          </span>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 text-xs text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md"
          >
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label
              htmlFor="new-member-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Nombre
            </label>
            <input
              id="new-member-name"
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ej. Angélica o Coordinadora"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="new-member-email"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Correo electrónico
            </label>
            <input
              id="new-member-email"
              type="email"
              required
              maxLength={120}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="persona@gmail.com"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
            />
          </div>

          <div className="md:col-span-3">
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="new-member-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Contraseña temporal
              </label>
              <button
                type="button"
                onClick={() => setPassword(generateReadablePassword())}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Generar</span>
              </button>
            </div>
            <div className="relative">
              <input
                id="new-member-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 pr-9 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute inset-y-0 right-0 px-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="new-member-role"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Permisos
            </label>
            <select
              id="new-member-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
            >
              <option value="editor">Editor</option>
              <option value="viewer">Solo lectura</option>
              <option value="admin">Administrador</option>
            </select>
          </div>

          <div className="md:col-span-1">
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>{creating ? '…' : 'Crear'}</span>
            </button>
          </div>
        </form>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1 pt-1">
          <span>
            <strong className="font-medium text-slate-700 dark:text-slate-300">Editor:</strong>{' '}
            edita cronograma, personal y pagos.
          </span>
          <span>
            <strong className="font-medium text-slate-700 dark:text-slate-300">Solo lectura:</strong>{' '}
            consulta calendario, matriz y tabla (sin ver pagos ni editar).
          </span>
          <span>
            <strong className="font-medium text-slate-700 dark:text-slate-300">Administrador:</strong>{' '}
            acceso total y gestión de usuarios.
          </span>
        </div>

        {/* Newly Created Credentials Copy Box */}
        {lastCreated && (
          <div className="mt-2 p-4 bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 rounded-md flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                Cuenta creada para {lastCreated.displayName} ({ROLE_LABELS[lastCreated.role]})
              </div>
              <div className="font-mono text-slate-700 dark:text-slate-300">
                Correo: {lastCreated.email} · Clave: {lastCreated.password}
              </div>
              <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                {lastCreated.verificationEmailSent
                  ? 'Se envió un correo de verificación automática. La persona debe confirmar ese enlace antes de entrar.'
                  : 'Indícale a la persona verificar su correo al iniciar sesión por primera vez.'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyCredentials}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-950 dark:text-emerald-100 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-md hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedCredentials ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar acceso</span>
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* Team Members Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-crimson-700 dark:text-periwinkle-300" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Usuarios con acceso al cronograma
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Al suspender un usuario, su acceso se revoca al instante
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-4">Nombre</th>
                <th className="py-2.5 px-4">Correo</th>
                <th className="py-2.5 px-4">Rol</th>
                <th className="py-2.5 px-4">Estado</th>
                <th className="py-2.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {members.map((member) => {
                const isSelf = member.uid === currentAdminUid;
                const isBusy = busyUid === member.uid;
                const confirmingDelete = confirmDeleteUid === member.uid;

                return (
                  <tr
                    key={member.uid}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {member.displayName}
                      {isSelf && (
                        <span className="ml-1.5 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                          (Tú)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {member.email}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isSelf ? (
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {ROLE_LABELS[member.role]}
                        </span>
                      ) : (
                        <select
                          aria-label={`Rol de ${member.displayName}`}
                          value={member.role}
                          disabled={isBusy}
                          onChange={(e) =>
                            handleRoleChange(member, e.target.value as UserRole)
                          }
                          className="px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300 disabled:opacity-50"
                        >
                          <option value="admin">Administrador</option>
                          <option value="editor">Editor</option>
                          <option value="viewer">Solo lectura</option>
                        </select>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isSelf ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          Activo
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleActive(member)}
                          className={`text-xs font-medium underline underline-offset-2 disabled:opacity-50 cursor-pointer ${
                            member.active
                              ? 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-300'
                              : 'text-red-700 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300'
                          }`}
                        >
                          {member.active ? 'Activo (suspender)' : 'Suspendido (reactivar)'}
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSendReset(member)}
                          title="Enviar enlace para restablecer contraseña"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Reset clave</span>
                        </button>

                        {!isSelf &&
                          (confirmingDelete ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteMember(member)}
                                className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUid(null)}
                                className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteUid(member.uid)}
                              title="Revocar y eliminar usuario del equipo"
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors disabled:opacity-50 cursor-pointer"
                              aria-label={`Quitar acceso de ${member.displayName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {members.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    Cargando lista de usuarios…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
