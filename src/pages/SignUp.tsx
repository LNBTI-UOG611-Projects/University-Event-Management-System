import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const SignUp: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [faculty, setFaculty] = useState('Faculty of Computing');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const navigate = useNavigate();
  const { signUp } = useAuth();

  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const strengthScore = [hasMinLen, hasUpper, hasLower, hasDigit].filter(Boolean).length;
  const strengthLabel =
    strengthScore <= 1 ? 'Weak' : strengthScore === 2 || strengthScore === 3 ? 'Fair' : 'Strong';

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErrorMsg('Please enter a valid campus email address.');
      return;
    }
    if (password.length < 8 || !hasUpper || !hasDigit) {
      setErrorMsg('Password must be at least 8 characters and include an uppercase letter and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setErrorMsg('Please accept the campus code of conduct and privacy policy.');
      return;
    }

    setLoading(true);
    try {
      const res = await signUp({
        email,
        password,
        fullName,
        studentId,
        faculty,
      });

      if (res.success) {
        navigate('/verify', {
          state: {
            fullName,
            identifier: studentId,
            email,
            faculty,
            needsVerification: res.needsVerification,
          },
        });
      } else {
        setErrorMsg(res.error || 'Failed to create student account.');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'An error occurred during account creation.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[#0B0D12] font-body flex flex-col justify-between">
      {/* Matching Full-Bleed LNBTI Main Building Photography */}
      <img
        src="/lnbti-campus-bg.jpg"
        alt=""
        aria-hidden="true"
        {...({ fetchpriority: 'high' } as React.ImgHTMLAttributes<HTMLImageElement>)}
        className="fixed inset-0 w-full h-full object-cover object-[35%_45%] select-none pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-r from-[#0A0C10]/45 via-[#0A0C10]/20 to-[#0A0C10]/60"
      />
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none bg-gradient-to-b from-[#0A0C10]/50 via-transparent to-[#0A0C10]/80"
      />

      {/* Clean Minimal Top Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-lg md:px-xl pt-lg flex items-center">
        <Link to="/login" className="flex items-center gap-sm no-underline">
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
        </Link>
      </header>

      {/* Main Content */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-lg md:px-xl py-lg flex-1 grid grid-cols-1 lg:grid-cols-12 gap-xl items-center">
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-end self-end pb-md max-w-lg gap-md">
          <div className="w-10 h-0.5 bg-[#D9232D] rounded-full" aria-hidden="true" />
          <h2 className="font-headline text-display-lg text-white leading-tight m-0 drop-shadow-sm">
            Join campus life at LNBTI.
          </h2>
          <p className="font-body text-body-lg text-white/85 leading-relaxed m-0 drop-shadow-sm">
            Register once with your student ID and campus email to join societies, book seats, and collect verified attendance badges.
          </p>
        </div>

        {/* Matching Frosted Smoked-Glass Sign-Up Card */}
        <section
          aria-label="Create student account"
          className="lg:col-span-6 w-full max-w-[470px] mx-auto lg:ml-auto lg:mr-0 rounded-lg bg-[#0E1117]/60 backdrop-blur-2xl backdrop-saturate-150 border border-white/20 shadow-[0_24px_64px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.22)] p-lg sm:p-xl flex flex-col gap-lg text-white"
        >
          <div className="flex flex-col items-center text-center gap-2.5 pb-xs">
            <h1 className="font-headline text-headline-md text-white font-bold m-0 tracking-tight">
              Create student account
            </h1>
            <p className="font-body text-body-sm text-white/70 m-0">
              Enter your LNBTI student details to get started.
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

          <form onSubmit={handleSignUp} className="flex flex-col gap-md">
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-white/90">
                Full name
              </span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Nethmi Perera"
                className="w-full rounded border border-white/20 bg-white/[0.09] hover:bg-white/[0.12] focus:bg-white/[0.15] focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[42px] font-body text-body-md text-white placeholder:text-white/45 outline-none transition-colors"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-white/90">
                  Student ID
                </span>
                <input
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="UG/2024/CS/0142"
                  className="w-full rounded border border-white/20 bg-white/[0.09] hover:bg-white/[0.12] focus:bg-white/[0.15] focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[42px] font-mono text-mono-md text-white placeholder:text-white/45 outline-none transition-colors"
                />
              </label>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-white/90">
                  Faculty
                </span>
                <select
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  className="w-full rounded border border-white/20 bg-[#141820]/90 focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[42px] font-body text-body-md text-white outline-none transition-colors"
                >
                  <option value="Faculty of Computing" className="bg-[#141820] text-white">Faculty of Computing</option>
                  <option value="Faculty of Engineering" className="bg-[#141820] text-white">Faculty of Engineering</option>
                  <option value="Faculty of Management" className="bg-[#141820] text-white">Faculty of Management</option>
                  <option value="Faculty of Science" className="bg-[#141820] text-white">Faculty of Science</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md text-white/90">
                Campus email
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                inputMode="email"
                placeholder="name@university.edu"
                className="w-full rounded border border-white/20 bg-white/[0.09] hover:bg-white/[0.12] focus:bg-white/[0.15] focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[42px] font-body text-body-md text-white placeholder:text-white/45 outline-none transition-colors"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <div className="flex flex-col gap-xs">
                <label className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-white/90">
                    Password
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 8 chars"
                    className="w-full rounded border border-white/20 bg-white/[0.09] hover:bg-white/[0.12] focus:bg-white/[0.15] focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[42px] font-body text-body-md text-white placeholder:text-white/45 outline-none transition-colors"
                  />
                </label>
                {password.length > 0 && (
                  <div className="flex items-center justify-between text-label-xs">
                    <div className="flex gap-1 flex-1 mr-sm">
                      {[1, 2, 3, 4].map((step) => (
                        <span
                          key={step}
                          className={`h-1 flex-1 rounded-full ${
                            strengthScore >= step
                              ? strengthScore === 4
                                ? 'bg-[#4ADE80]'
                                : strengthScore >= 2
                                ? 'bg-[#FBBF24]'
                                : 'bg-[#F87171]'
                              : 'bg-white/15'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="font-label text-white/70">{strengthLabel}</span>
                  </div>
                )}
              </div>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md text-white/90">
                  Confirm password
                </span>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full rounded border border-white/20 bg-white/[0.09] hover:bg-white/[0.12] focus:bg-white/[0.15] focus:border-white/55 focus:ring-1 focus:ring-white/30 px-md py-sm min-h-[42px] font-body text-body-md text-white placeholder:text-white/45 outline-none transition-colors"
                />
              </label>
            </div>

            <label className="flex items-start gap-sm cursor-pointer pt-xs">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-white/35 bg-white/10 text-[#D9232D] focus:ring-[#D9232D]/50 focus:ring-offset-0"
              />
              <span className="font-body text-body-xs text-white/70 leading-relaxed">
                I agree to the LNBTI student participation guidelines and CampusPulse privacy terms.
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center px-md py-sm min-h-[44px] rounded bg-[#D9232D] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white shadow-[0_8px_24px_rgba(217,35,45,0.35)] transition-colors duration-state-change font-label text-label-lg cursor-pointer border-0 disabled:opacity-50 mt-xs"
            >
              {loading ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <p className="pt-sm border-t border-white/15 text-center font-body text-body-sm text-white/70 m-0">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-label text-label-md text-white hover:underline no-underline"
            >
              Sign in
            </Link>
          </p>
        </section>
      </div>

      <footer className="relative z-10 w-full max-w-7xl mx-auto px-lg md:px-xl pb-md flex items-center justify-between font-label text-label-xs text-white/60">
        <span>Lanka Nippon BizTech Institute</span>
        <span className="hidden sm:inline">Student Onboarding</span>
      </footer>
    </main>
  );
};

export default SignUp;
