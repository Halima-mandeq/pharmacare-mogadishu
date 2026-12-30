import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, MapPin, Moon, Phone, Sun } from 'lucide-react';
import { useState } from 'react';
import { api } from '../lib/api';
import type { ThemeMode } from '../lib/theme';
import type { AuthSessionPayload, AuthStatusPayload } from '../types/pharmacy';

type AuthMode = 'login' | 'setup' | 'forgot-email' | 'forgot-reset' | 'forgot-done';

interface AuthViewProps {
  status: AuthStatusPayload;
  sessionMessage?: string | null;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onAuthenticated: (session: AuthSessionPayload) => void;
  onRefreshStatus: () => Promise<void>;
}

export function AuthView({
  status,
  sessionMessage,
  theme = 'light',
  onToggleTheme,
  onAuthenticated,
  onRefreshStatus,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(status.setupRequired ? 'setup' : 'login');
  const [email, setEmail] = useState(status.adminEmail || 'halima@pharmacare.so');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const session = await api.login({ email: email.trim(), password });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const session = await api.setupAdmin({ email: email.trim(), password });
      await onRefreshStatus();
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to configure admin password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.forgotPassword(email.trim());
      setNotice(res.message);
      setMode('forgot-reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.resetPassword({
        email: email.trim(),
        code: resetCode.trim(),
        newPassword: password,
      });
      setNotice(res.message);
      setPassword('');
      setConfirmPassword('');
      setResetCode('');
      setMode('forgot-done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setError(null);
    setNotice(null);
    setPassword('');
    setConfirmPassword('');
    setMode(next);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Auth Form Panel */}
      <div className="lg:col-span-6 relative flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16 bg-white border-r border-[#E5EAF1]">
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="absolute top-5 right-5 w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            {theme === 'dark' ? (
              <Sun className="w-[18px] h-[18px] text-[#FBBF24]" />
            ) : (
              <Moon className="w-[18px] h-[18px]" />
            )}
          </button>
        )}
        <div className="w-full max-w-[420px] mx-auto">
          {/* Brand Logo */}
          <div className="flex items-center gap-3 mb-10">
            <span className="w-10 h-10 rounded-xl bg-[#2563EB] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
                <path d="M12 5V19M5 12H19" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
              </svg>
            </span>
            <div>
              <p className="font-display font-bold text-xl tracking-tight text-slate-900 leading-tight">
                PharmaCare
              </p>
              <p className="text-xs text-slate-500 leading-tight mt-0.5">{status.pharmacyName}</p>
            </div>
          </div>

          {/* Setup Admin Mode (First Run) */}
          {mode === 'setup' && (
            <>
              <div className="mb-7">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Set Admin Password
                </h1>
                <p className="text-sm text-slate-500 mt-1.5">
                  Create your administrator password to secure access to {status.pharmacyName}.
                </p>
              </div>
              <form onSubmit={handleSetup} className="space-y-4">
                <div>
                  <label htmlFor="setup-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Admin Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="setup-email"
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full h-11 pl-10 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="setup-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Create Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="setup-password"
                      required
                      minLength={6}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-11 pl-10 pr-10 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="setup-confirm" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="setup-confirm"
                      required
                      minLength={6}
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full h-11 pl-10 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? 'Setting up...' : 'Save Password & Sign In'}
                </button>
              </form>
            </>
          )}

          {/* Login Mode */}
          {mode === 'login' && (
            <>
              <div className="mb-7">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sign In</h1>
                <p className="text-sm text-slate-500 mt-1.5">
                  Enter your staff email and password to open the pharmacy workspace.
                </p>
              </div>
              {sessionMessage && !error && (
                <p className="mb-4 text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2.5">
                  {sessionMessage}
                </p>
              )}
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-email"
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@pharmacare.so"
                      className="w-full h-11 pl-10 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot-email')}
                      className="text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      required
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-11 pl-10 pr-10 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            </>
          )}

          {/* Forgot Password Step 1: Request Code */}
          {mode === 'forgot-email' && (
            <>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-6"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
              <div className="mb-7">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Forgot Password</h1>
                <p className="text-sm text-slate-500 mt-1.5">
                  Enter your registered staff email to receive a 6-digit verification code.
                </p>
              </div>
              <form onSubmit={handleForgotEmail} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Staff Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="forgot-email"
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@pharmacare.so"
                      className="w-full h-11 pl-10 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? 'Sending Code...' : 'Send Reset Code'}
                </button>
              </form>
            </>
          )}

          {/* Forgot Password Step 2: Enter Code + New Password */}
          {mode === 'forgot-reset' && (
            <>
              <button
                type="button"
                onClick={() => switchMode('forgot-email')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-6"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Change Email
              </button>
              <div className="mb-6">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reset Password</h1>
                <p className="text-sm text-slate-500 mt-1.5">
                  Enter the 6-digit code for <span className="font-medium text-slate-800">{email}</span> and choose a new password.
                </p>
              </div>
              {notice && (
                <p className="mb-4 text-xs text-[#15803D] bg-[#ECFDF5] border border-[#BBF7D0] rounded-lg px-3 py-2.5">
                  {notice}
                </p>
              )}
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label htmlFor="reset-code" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Verification Code (6 digits)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reset-code"
                      required
                      maxLength={6}
                      inputMode="numeric"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full h-11 pl-10 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm font-mono tracking-widest text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="new-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="new-password"
                      required
                      minLength={6}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-11 pl-10 pr-10 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="confirm-new-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="confirm-new-password"
                      required
                      minLength={6}
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full h-11 pl-10 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm text-slate-900 focus:bg-white focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                {error && (
                  <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2.5">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? 'Updating Password...' : 'Reset Password'}
                </button>
              </form>
            </>
          )}

          {/* Forgot Password Done */}
          {mode === 'forgot-done' && (
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-full bg-[#ECFDF5] text-[#15803D] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Password Updated</h1>
                <p className="text-sm text-slate-500 mt-1.5">
                  {notice || 'Your password has been updated. You can sign in now with your new password.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full h-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
              >
                Return to Sign In
              </button>
            </div>
          )}

          <p className="mt-10 text-xs text-slate-400">
            {status.pharmacyName} · Secure Staff Access
          </p>
        </div>
      </div>

      {/* Right: Clinical Brand Panel */}
      <div className="hidden lg:flex lg:col-span-6 bg-[#0F172A] text-white flex-col justify-between p-14 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, #2563EB 0%, transparent 48%), radial-gradient(circle at 80% 80%, #0EA5E9 0%, transparent 42%)',
          }}
        />
        <div className="relative z-10">
          <p className="text-sm font-semibold text-[#93C5FD]">Pharmacy Management System</p>
          <h2 className="text-3xl font-bold tracking-tight leading-snug mt-3 max-w-md">
            Inventory, Point of Sale, and Financial Reports in one workspace.
          </h2>
          <p className="text-sm text-slate-300 mt-4 max-w-md leading-relaxed">
            Built for daily dispensing counters across Muqdisho, Hargeysa, Garoowe, and Kismaayo with batch expiry alerts, supplier orders, and patient history.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-6 py-8 border-y border-white/10 max-w-lg">
          <div>
            <p className="text-2xl font-bold tabular-nums">POS</p>
            <p className="text-xs text-slate-400 mt-1">Queue & rack checkout</p>
          </div>
          <div>
            <p className="text-2xl font-bold tabular-nums">Stock</p>
            <p className="text-xs text-slate-400 mt-1">Batch & expiry tracking</p>
          </div>
          <div>
            <p className="text-2xl font-bold tabular-nums">Reports</p>
            <p className="text-xs text-slate-400 mt-1">Sales & payment ledger</p>
          </div>
        </div>

        <div className="relative z-10 space-y-2 text-xs text-slate-300">
          <p className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#93C5FD] shrink-0" />
            <span>{status.address || 'Wadada Maka Al-Mukarama, Hodan, Muqdisho, Soomaaliya'}</span>
          </p>
          <p className="flex items-center gap-2 tabular-nums">
            <Phone className="w-4 h-4 text-[#93C5FD] shrink-0" />
            <span>{status.supportPhone || '+252 61 520 4890'}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
