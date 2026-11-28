import React, { useState } from 'react';
import {
  User,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  MailCheck,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';

interface LoginScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

function mapFirebaseAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos. Verifica tus datos o pide al administrador restablecer tu clave.';
    case 'auth/invalid-email':
      return 'Ingresa un correo electrónico válido.';
    case 'auth/user-disabled':
      return 'Esta cuenta fue deshabilitada. Comunícate con el administrador.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera unos minutos o usa "¿Olvidaste tu contraseña?".';
    case 'auth/operation-not-allowed':
      return 'El inicio de sesión con correo y contraseña aún no está activado en Firebase. El administrador debe habilitarlo en Firebase Console → Authentication → Sign-in method → Correo electrónico/contraseña.';
    case 'auth/unauthorized-domain':
      return 'Este dominio no está autorizado en Firebase Auth. Agrégalo en Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/popup-closed-by-user':
      return 'Se cerró la ventana de Google antes de completar el ingreso.';
    case 'auth/network-request-failed':
      return 'Sin conexión a internet. Verifica tu red e intenta nuevamente.';
    default:
      return 'No se pudo iniciar sesión. Intenta nuevamente en unos segundos.';
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isDark,
  onToggleTheme,
}) => {
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMsg('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      setErrorMsg(mapFirebaseAuthError(code));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMsg('Ingresa el correo asociado a tu cuenta.');
      return;
    }

    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(
        `Si el correo ${cleanEmail} está registrado, recibirás un enlace para crear una nueva contraseña.`
      );
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      setErrorMsg(mapFirebaseAuthError(code));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code = (error as { code?: string })?.code || '';
      setErrorMsg(mapFirebaseAuthError(code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between p-4 sm:p-6 transition-colors">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {isDark ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400" />
              <span>Tema claro</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-slate-500" />
              <span>Tema oscuro</span>
            </>
          )}
        </button>
      </div>

      <div className="w-full max-w-md mx-auto my-auto py-8">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight text-crimson-700 dark:text-periwinkle-300">
              Cronograma Live
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-crimson-700 dark:text-crimson-300">CasaLinda</span>
              <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="font-medium text-periwinkle-700 dark:text-periwinkle-300">MultiMark</span>
              <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span>Acceso privado de equipo</span>
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 text-xs text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md"
            >
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Correo electrónico
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@ejemplo.com"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-2 cursor-pointer"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 pr-10 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{busy ? 'Ingresando…' : 'Ingresar'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Correo electrónico de tu cuenta
                </label>
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@ejemplo.com"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{busy ? 'Enviando…' : 'Enviar enlace de recuperación'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full text-center text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 py-1 cursor-pointer"
              >
                Volver al inicio de sesión
              </button>
            </form>
          )}

          <div className="relative">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-2.5 bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500">
                o acceso administrador
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <span>Ingresar con Google</span>
          </button>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed">
            Las cuentas nuevas son creadas por el administrador desde el panel de usuarios.
          </p>
        </div>
      </div>

      <div className="text-center text-[11px] text-slate-400 dark:text-slate-500">
        Sincronizado con Firebase · Control de accesos por rol
      </div>
    </div>
  );
};

interface EmailVerificationGateProps {
  user: User;
  onVerified: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const EmailVerificationGate: React.FC<EmailVerificationGateProps> = ({
  user,
  onVerified,
  onSignOut,
}) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCheckVerified = async () => {
    setBusy(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await user.reload();
      await user.getIdToken(true);
      if (auth.currentUser?.emailVerified) {
        await onVerified();
      } else {
        setErrorMsg(
          'Aún no aparece verificado. Abre el enlace que llegó a tu correo (revisa también Spam) e intenta de nuevo.'
        );
      }
    } catch {
      setErrorMsg('No se pudo comprobar la verificación. Intenta nuevamente.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await sendEmailVerification(user);
      setMessage(`Reenviamos el correo de verificación a ${user.email}.`);
    } catch {
      setErrorMsg('Espera un momento antes de solicitar otro correo de verificación.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100">
          <MailCheck className="w-5 h-5 text-crimson-700 dark:text-periwinkle-300 shrink-0" />
          <h1 className="text-base font-bold">Verifica tu correo electrónico</h1>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Por seguridad, antes de ingresar al cronograma debes confirmar tu dirección{' '}
          <strong className="font-semibold text-slate-900 dark:text-slate-100">
            {user.email}
          </strong>{' '}
          haciendo clic en el enlace que enviamos a tu bandeja de entrada.
        </p>

        {errorMsg && (
          <div className="p-3 text-xs text-red-800 dark:text-red-200 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md">
            {errorMsg}
          </div>
        )}

        {message && (
          <div className="p-3 text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-md">
            {message}
          </div>
        )}

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleCheckVerified}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{busy ? 'Comprobando…' : 'Ya verifiqué, ingresar'}</span>
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={busy}
            className="w-full px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            Reenviar correo de verificación
          </button>

          <button
            type="button"
            onClick={onSignOut}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface UnauthorizedAccessGateProps {
  email: string;
  suspended?: boolean;
  onSignOut: () => Promise<void>;
}

export const UnauthorizedAccessGate: React.FC<UnauthorizedAccessGateProps> = ({
  email,
  suspended = false,
  onSignOut,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100">
          <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
          <h1 className="text-base font-bold">
            {suspended ? 'Acceso suspendido' : 'Cuenta sin autorización'}
          </h1>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {suspended ? (
            <>
              El acceso para{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {email}
              </strong>{' '}
              fue desactivado por el administrador del cronograma.
            </>
          ) : (
            <>
              La cuenta{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                {email}
              </strong>{' '}
              no está registrada en este equipo. Solicita al administrador que cree tu usuario.
            </>
          )}
        </p>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-50 dark:text-slate-950 bg-crimson-700 dark:bg-periwinkle-300 rounded-md hover:bg-crimson-800 dark:hover:bg-periwinkle-200 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Cerrar sesión y cambiar de cuenta</span>
        </button>
      </div>
    </div>
  );
};
