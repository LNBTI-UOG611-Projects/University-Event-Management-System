import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { ListSkeleton } from '../components/LoadingSkeleton';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { RegistrationItem } from '../types';
import { generateQRMatrix } from '../utils/qrGenerator';
import { mintQrToken, qrSigningSecret } from '../utils/qrSigning';

export const MyQR: React.FC = () => {
  const { user } = useAuth();
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [selectedRegId, setSelectedRegId] = useState<string>('');
  const [ttlSeconds, setTtlSeconds] = useState(30);
  const [issuedAtMs, setIssuedAtMs] = useState<number>(Date.now());
  const [secondsLeft, setSecondsLeft] = useState<number>(30);
  const [signedPayload, setSignedPayload] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  const mintPass = async (regCode: string, eventId: string, when: number) => {
    try {
      const cfg = await dataService.getSystemConfig();
      const token = await mintQrToken(regCode, eventId, qrSigningSecret(cfg), when);
      setSignedPayload(token.payload);
    } catch {
      setSignedPayload('');
    }
  };

  useEffect(() => {
    const loadPasses = async () => {
      try {
        const [regs, cfg] = await Promise.all([
          dataService.getRegistrations({ userId: user?.id, userEmail: user?.email }),
          dataService.getSystemConfig(),
        ]);
        const eligible = regs.filter((r) => r.status === 'confirmed' || r.status === 'checked_in');
        setRegistrations(eligible);
        if (eligible.length > 0) {
          setSelectedRegId(eligible[0].id);
          await mintPass(eligible[0].reg_code, eligible[0].event_id, Date.now());
        }
        const ttl = cfg.qr_ttl_seconds || 30;
        setTtlSeconds(ttl);
        setSecondsLeft(ttl);
      } finally {
        setLoading(false);
      }
    };
    loadPasses();
  }, [user?.id, user?.email]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - issuedAtMs) / 1000);
      const remaining = Math.max(0, ttlSeconds - elapsed);
      setSecondsLeft(remaining);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [issuedAtMs, ttlSeconds]);

  const activeReg = registrations.find((r) => r.id === selectedRegId) || registrations[0] || null;
  const isExpired = secondsLeft === 0;
  const qrPayload = !activeReg || isExpired ? '' : signedPayload;

  const matrix = useMemo(() => {
    if (!qrPayload) return [];
    return generateQRMatrix(qrPayload);
  }, [qrPayload]);

  const handleRefreshToken = async () => {
    const when = Date.now();
    setIssuedAtMs(when);
    setSecondsLeft(ttlSeconds);
    setCopied(false);
    if (activeReg) await mintPass(activeReg.reg_code, activeReg.event_id, when);
  };

  const handleCopyPayload = async () => {
    if (!qrPayload) return;
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <AppLayout>
      <main className="p-lg md:p-xl max-w-4xl w-full mx-auto flex flex-col gap-xl">
        <header className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
            My QR Pass
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant m-0">
            Show this pass at the venue entrance. Codes refresh every {ttlSeconds} seconds for security.
          </p>
        </header>

        {loading ? (
          <ListSkeleton rows={2} />
        ) : !activeReg ? (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-xl text-center flex flex-col items-center gap-md">
            <span className="material-symbols-outlined text-[40px] text-light-on-surface-variant">qr_code_2</span>
            <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
              No active passes yet
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md m-0">
              Your QR pass appears here as soon as an event registration is confirmed.
            </p>
            <Link
              to="/events"
              className="px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md no-underline hover:bg-light-primary-container transition-colors"
            >
              Browse events
            </Link>
          </section>
        ) : (
          <section className="relative bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-hidden max-w-lg w-full mx-auto">
            <span aria-hidden="true" className="block h-1 w-full bg-light-primary" />

            <div className="p-lg md:p-xl flex flex-col items-center gap-lg">
              {registrations.length > 1 && (
                <label className="w-full flex flex-col gap-xs">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Event ticket
                  </span>
                  <select
                    value={activeReg.id}
                    onChange={async (e) => {
                      const next = registrations.find((r) => r.id === e.target.value) || activeReg;
                      setSelectedRegId(e.target.value);
                      const when = Date.now();
                      setIssuedAtMs(when);
                      setSecondsLeft(ttlSeconds);
                      setCopied(false);
                      await mintPass(next.reg_code, next.event_id, when);
                    }}
                    className="px-md py-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md"
                  >
                    {registrations.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.reg_code} · {r.event_title}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="text-center flex flex-col gap-1">
                <span className="font-mono text-mono-sm text-light-primary">
                  {activeReg.reg_code}
                </span>
                <h2 className="font-headline text-headline-sm text-light-on-surface m-0">
                  {activeReg.event_title}
                </h2>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {user?.name} ({user?.student_id}) · {activeReg.venue}
                </span>
              </div>

              {/* Crisp QR Matrix */}
              <div className="relative p-md bg-white rounded-md border border-light-outline-variant">
                {matrix.length > 0 && (
                  <svg
                    width="224"
                    height="224"
                    viewBox={`0 0 ${matrix.length + 4} ${matrix.length + 4}`}
                    role="img"
                    aria-label={`Check-in QR code for ${activeReg.reg_code}`}
                    className={`block transition-opacity ${isExpired ? 'opacity-20 blur-[1px]' : 'opacity-100'}`}
                  >
                    <rect width={matrix.length + 4} height={matrix.length + 4} fill="#ffffff" />
                    {matrix.map((row, r) =>
                      row.map((cell, c) =>
                        cell ? <rect key={`${r}-${c}`} x={c + 2} y={r + 2} width={1} height={1} fill="#111827" /> : null
                      )
                    )}
                  </svg>
                )}

                {isExpired && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-md text-center bg-white/90 rounded-md">
                    <span className="material-symbols-outlined text-[32px] text-light-error">timer_off</span>
                    <span className="font-label text-label-md text-light-error mt-1">Pass expired</span>
                    <button
                      type="button"
                      onClick={handleRefreshToken}
                      className="mt-sm px-md py-xs rounded bg-light-primary text-light-on-primary font-label text-label-md border-0 cursor-pointer"
                    >
                      Refresh pass
                    </button>
                  </div>
                )}
              </div>

              {/* Countdown & Actions */}
              <div className="w-full pt-md border-t border-light-outline-variant flex items-center justify-between gap-sm flex-wrap">
                <div className="flex items-center gap-xs">
                  <span className={`material-symbols-outlined text-[18px] ${isExpired ? 'text-light-error' : 'text-success'}`}>
                    {isExpired ? 'error' : 'schedule'}
                  </span>
                  <span className="font-label text-label-md text-light-on-surface tabular-nums">
                    {isExpired ? 'Expired' : `Valid for ${secondsLeft}s`}
                  </span>
                </div>

                <div className="flex items-center gap-sm">
                  <button
                    type="button"
                    disabled={!qrPayload}
                    onClick={handleCopyPayload}
                    className="inline-flex items-center gap-1 px-sm py-xs rounded border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-on-surface font-label text-label-sm cursor-pointer disabled:opacity-40 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]">
                      {copied ? 'check' : 'content_copy'}
                    </span>
                    <span>{copied ? 'Copied' : 'Copy code'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRefreshToken}
                    className="inline-flex items-center gap-1 px-sm py-xs rounded border border-light-outline-variant bg-transparent hover:bg-light-surface-container-low text-light-primary font-label text-label-sm cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]">refresh</span>
                    <span>Refresh</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </AppLayout>
  );
};

export default MyQR;
