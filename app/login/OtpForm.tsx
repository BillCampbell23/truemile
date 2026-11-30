'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { GradientButton } from '@/components/elite/GradientButton';

const RESEND_COOLDOWN_SECONDS = 30;

type Step = 'email' | 'code';

/**
 * Two-step OTP login form. Step 1 sends a 6-digit code to the given email
 * (`signInWithOtp`); step 2 verifies it (`verifyOtp`). Deliberately not a
 * magic link — a link opens in the system browser and strands the session
 * outside the installed PWA, while a code keeps the whole flow in-app.
 */
export function OtpForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  async function sendCode(targetEmail: string) {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: { shouldCreateUser: true },
      });
      if (otpError) {
        setError(otpError.message);
        return;
      }
      setStep('code');
      setCode('');
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send code. Try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email || loading) return;
    await sendCode(email);
  }

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.length !== 6 || loading) return;

    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: 'email',
      });
      if (verifyError) {
        setError(verifyError.message);
        return;
      }
      router.replace('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed. Try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleUseDifferentEmail() {
    setStep('email');
    setCode('');
    setError(null);
    setCooldown(0);
  }

  function handleResend() {
    if (cooldown > 0 || loading) return;
    void sendCode(email);
  }

  if (step === 'email') {
    return (
      <form onSubmit={handleEmailSubmit} className="flex flex-col gap-4" noValidate>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus-within:border-emerald-400/50 focus-within:ring-2 focus-within:ring-emerald-400/15">
          <label htmlFor="email" className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="mt-1 min-h-[48px] w-full bg-transparent text-lg text-zinc-50 placeholder:text-zinc-600 focus:outline-none"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <GradientButton type="submit" withArrow disabled={loading || !email} className="py-4 text-lg">
          {loading ? 'Sending code…' : 'Send code'}
        </GradientButton>
      </form>
    );
  }

  return (
    <form onSubmit={handleCodeSubmit} className="flex flex-col gap-4" noValidate>
      <div className="text-center">
        <p className="text-sm text-zinc-400">Code sent to</p>
        <p className="text-base font-medium text-zinc-50">{email}</p>
        <button
          type="button"
          onClick={handleUseDifferentEmail}
          className="mt-1 text-sm text-zinc-400 underline underline-offset-2"
        >
          Use a different email
        </button>
      </div>
      <label htmlFor="code" className="sr-only">
        6-digit code
      </label>
      <input
        id="code"
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        required
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder="••••••"
        className="min-h-[48px] w-full rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-4 text-center text-3xl tabular-nums tracking-[0.5em] text-zinc-50 placeholder:text-zinc-600 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] focus:border-emerald-400/50 focus:outline-none focus:ring-2 focus:ring-emerald-400/15"
      />
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <GradientButton type="submit" disabled={loading || code.length !== 6} className="py-4 text-lg">
        {loading ? 'Verifying…' : 'Verify code'}
      </GradientButton>
      <button
        type="button"
        onClick={handleResend}
        disabled={cooldown > 0 || loading}
        className="tm-press min-h-[48px] w-full py-2 text-sm text-zinc-400 hover:text-zinc-200 disabled:opacity-50"
      >
        {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
      </button>
    </form>
  );
}
