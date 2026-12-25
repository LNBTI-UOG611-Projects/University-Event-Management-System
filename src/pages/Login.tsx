import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, UserRole, getRoleHomeRoute, isDemoModeEnabled } from '../context/AuthContext';
import { isLocalPreviewMode } from '../supabaseClient';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showDemoAccounts, setShowDemoAccounts] = useState(isDemoModeEnabled);
  const navigate = useNavigate();
  const { signIn, signInDemoPreset, resetPassword } = useAuth();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await signIn(email, password, rememberMe);
      if (res.success) {
        navigate(getRoleHomeRoute(res.role));
      } else {
        setErrorMsg(res.error || 'Invalid email or password.');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'An unexpected error occurred during login');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (presetEmail: string) => {
    setEmail(presetEmail);
    setPassword('password123');
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await signInDemoPreset(presetEmail);
      if (res.success) {
        navigate(getRoleHomeRoute(res.role));
      } else {
        setErrorMsg(res.error || 'Demo sign-in unavailable.');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetStatus(null);
    const res = await resetPassword(resetEmail || email);
    if (res.success) {
      setResetStatus({
        type: 'success',
        text: `Reset instructions sent to ${(resetEmail || email).trim()}.`,
      });
    } else {
      setResetStatus({
        type: 'error',
        text: res.error || 'Could not send reset instructions.',
      });
    }
  };

  const quickRoles: Array<{ label: string; email: string; role: UserRole; icon: string }> = [
    { label: 'Student', email: 'nethmi.p@university.edu', role: 'student', icon: 'person' },
    { label: 'Club Officer', email: 'organizer@university.edu', role: 'organizer', icon: 'sports_score' },
    { label: 'Committee', email: 'chamod.p@university.edu', role: 'committee', icon: 'fact_check' },
    { label: 'Coordinator', email: 'kavinda.s@university.edu', role: 'coordinator', icon: 'co_present' },
    { label: 'Higher Authority', email: 'maheshika.p@university.edu', role: 'authority', icon: 'verified_user' },
    { label: 'Verification', email: 'rohan.v@university.edu', role: 'verification', icon: 'task_alt' },
    { label: 'Admin', email: 'amila.d@university.edu', role: 'admin', icon: 'admin_panel_settings' },
  ];

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[#0B0D12] font-body flex flex-col justify-between">
      {/* Full-Bleed LNBTI Main Building Photography */}
      <img
        src="/lnbti-campus-bg.jpg"
        alt=""
        aria-hidden="true"
        {...({ fetchpriority: 'high' } as React.ImgHTMLAttributes<HTMLImageElement>)}
        className="fixed inset-0 w-full h-full object-cover object-[35%_45%] select-none pointer-events-none"
      />

      {/* Balanced Multi-Layer Architectural Scrim — keeps the campus vivid while anchoring glass depth */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-r from-[#0A0C10]/45 via-[#0A0C10]/20 to-[#0A0C10]/60"
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#0A0C10]/50 via-transparent to-[#0A0C10]/80"
      />

      {/* Clean Minimal Top Bar — Brand Identity Only */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-lg md:px-xl pt-lg flex items-center">
        <div className="flex items-center gap-sm">
          <div className="w-10 h-10 rounded bg-white p-1 flex items-center justify-center shrink-0 shadow-sm">
            <img src="/lnbti-emblem.png" alt="LNBTI Emblem" className="w-full h-full object-contain" />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-title-md font-bold tracking-tight text-white drop-shadow-sm">
              CampusPulse
            </span>
            <span className="font-label text-label-xs text-white/80 drop-shadow-sm">
              Lanka Nippon BizTech Institute
            </span>
          </div>
        </div>
      </header>

      {/* Main Content: Open Campus Canvas (Left) + Smoked Frosted Glass Sign-In Portal (Right) */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-lg md:px-xl py-lg md:py-xl flex-1 grid grid-cols-1 lg:grid-cols-12 gap-xl items-center">
        {/* Left Editorial Caption anchored low so the curved LNBTI facade stays unobstructed */}
        <div className="hidden lg:flex lg:col-span-7 flex-col justify-end self-end pb-md max-w-lg gap-md">
          <div className="w-10 h-0.5 bg-[#D9232D] rounded-full" aria-hidden="true" />
          <h2 className="font-headline text-display-lg text-white leading-tight m-0 drop-shadow-sm">
            LNBTI Club &amp; Event Portal
          </h2>
          <p className="font-body text-body-lg text-white/85 leading-relaxed m-0 drop-shadow-sm">
            Explore chartered student societies, coordinate event approvals, and check in across campus with verified QR passes.
          </p>
          <div className="flex items-center gap-md pt-xs font-label text-label-sm text-white/65">
            <span>Maharagama Campus</span>
            <span aria-hidden="true">·</span>
            <span>Academic Year 2026</span>
          </div>
        </div>

        {/* Right Frosted Smoked-Glass Sign-In Card */}
        <section
          aria-label="Sign in"
          className="lg:col-span-5 w-full max-w-[420px] mx-auto lg:ml-auto lg:mr-0 rounded-lg bg-[#0E1117]/60 backdrop-blur-2xl backdrop-saturate-150 border border-white/20 shadow-[0_24px_64px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.22)] p-lg sm:p-xl flex flex-col gap-lg text-white"
        >
          <div className="flex flex-col items-center text-center gap-2.5 pb-xs">
            <h1 className="font-headline text-headline-md text-white font-bold m-0 tracking-tight">
              Sign in
            </h1>
            <p className="font-body text-body-sm text-white/70 m-0">
              Use your LNBTI campus email to continue.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="bg-[#DC2626]/20 text-[#FECACA] px-md py-sm rounded text-body-sm border border-[#F87171]/40 backdrop-blur-sm flex items-center gap-xs"
            >
              <span className="material-symbols-outlined text-[18px] shrink-0 text-[#FCA5A5]">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="flex flex-col gap-md">
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-white/90">
                Campus email
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                inputMode="email"
                required
                className="w-full rounded border border-white/20 bg-white/[0.09] hover:bg-white/[0.12] focus:bg-white/[0.15] focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[44px] font-body text-body-md text-white placeholder:text-white/45 outline-none transition-colors"
                placeholder="name@university.edu"
              />
            </label>

            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between gap-sm">
                <label
                  htmlFor="login-password"
                  className="font-label text-label-md text-white/90"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetStatus(null);
                    setShowForgotModal((prev) => !prev);
                  }}
                  className="font-label text-label-sm text-white/70 hover:text-white bg-transparent border-0 cursor-pointer p-0 transition-colors"
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded border border-white/20 bg-white/[0.09] hover:bg-white/[0.12] focus:bg-white/[0.15] focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[44px] font-body text-body-md text-white placeholder:text-white/45 outline-none transition-colors"
                placeholder="••••••••"
              />
            </div>

            <label className="flex items-center gap-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-white/35 bg-white/10 text-[#D9232D] focus:ring-[#D9232D]/50 focus:ring-offset-0"
              />
              <span className="font-body text-body-sm text-white/75">
                Keep me signed in
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center px-md py-sm min-h-[44px] rounded bg-[#D9232D] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white shadow-[0_8px_24px_rgba(217,35,45,0.35)] transition-colors duration-state-change font-label text-label-lg cursor-pointer border-0 disabled:opacity-50 mt-xs"
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          {/* Inline Forgot Password Recovery */}
          {showForgotModal && (
            <form
              onSubmit={handleForgotSubmit}
              className="bg-white/[0.07] border border-white/15 rounded-md p-md flex flex-col gap-sm"
            >
              <span className="font-title text-title-sm text-white">
                Reset password
              </span>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Enter registered campus email"
                className="w-full rounded border border-white/20 bg-white/[0.08] px-md py-xs font-body text-body-md text-white placeholder:text-white/45 focus:border-white/50 outline-none"
              />
              {resetStatus && (
                <p
                  className={`text-body-xs m-0 ${
                    resetStatus.type === 'success' ? 'text-[#86EFAC]' : 'text-[#FECACA]'
                  }`}
                >
                  {resetStatus.text}
                </p>
              )}
              <div className="flex items-center justify-end gap-xs">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-sm py-1 text-label-sm rounded border border-white/20 bg-white/[0.06] hover:bg-white/[0.12] text-white/85 cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-md py-1 text-label-sm rounded border-0 bg-[#D9232D] hover:bg-[#B91C1C] text-white cursor-pointer transition-colors"
                >
                  Send reset link
                </button>
              </div>
            </form>
          )}

          {/* Demo Quick Role Switcher (visible when VITE_DEMO_MODE=true or in local preview mode) */}
          {(isDemoModeEnabled || isLocalPreviewMode) && (
            <div className="flex flex-col gap-xs pt-sm border-t border-white/15">
              <button
                type="button"
                onClick={() => setShowDemoAccounts((prev) => !prev)}
                className="flex items-center justify-between w-full py-1 text-left bg-transparent border-0 cursor-pointer p-0 text-white/75 hover:text-white transition-colors"
              >
                <span className="font-label text-label-sm flex items-center gap-xs">
                  <span className="material-symbols-outlined text-[16px]">
                    {showDemoAccounts ? 'expand_less' : 'expand_more'}
                  </span>
                  <span>{showDemoAccounts ? 'Hide demo accounts' : 'Quick demo sign-in'}</span>
                </span>
                <span className="font-mono text-mono-xs text-white/55">
                  Demo mode
                </span>
              </button>
              {showDemoAccounts && (
                <div className="grid grid-cols-2 gap-xs pt-xs animate-fadeIn">
                  {quickRoles.map((qr) => (
                    <button
                      key={qr.email}
                      type="button"
                      onClick={() => handleQuickLogin(qr.email)}
                      disabled={loading}
                      className="flex items-center gap-xs px-sm py-xs rounded bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 text-left transition-colors cursor-pointer text-white/90"
                    >
                      <span className="material-symbols-outlined text-[15px] text-[#F87171] shrink-0" aria-hidden="true">
                        {qr.icon}
                      </span>
                      <span className="font-label text-label-sm truncate">{qr.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="pt-sm border-t border-white/15 text-center font-body text-body-sm text-white/70 m-0">
            New student?{' '}
            <Link
              to="/signup"
              className="font-label text-label-md text-white hover:underline no-underline"
            >
              Create an account
            </Link>
          </p>
        </section>
      </div>

      {/* Subtle Bottom Footer */}
      <footer className="relative z-10 w-full max-w-7xl mx-auto px-lg md:px-xl pb-md flex items-center justify-between font-label text-label-xs text-white/60">
        <span>Lanka Nippon BizTech Institute</span>
        <span className="hidden sm:inline">Student Affairs &amp; Club Governance</span>
      </footer>
    </main>
  );
};

export default Login;
