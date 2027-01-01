import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import type { BusinessProfile, UserAccount } from '../types';
import { normalizeUsername, verifyPassword } from '../utils/auth';
import { getDisplayBrandName, getEffectiveLogoUrl } from '../utils/branding';

interface LoginViewProps {
  profile: BusinessProfile;
  users: UserAccount[];
  onSignIn: (user: UserAccount) => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]';

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-[#374151]';

export function LoginView({ profile, users, onSignIn }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const logoUrl = getEffectiveLogoUrl(profile);
  const brandName = getDisplayBrandName(profile);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalized = normalizeUsername(username);
    if (!normalized || !password) {
      setError('Enter both your username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const account = users.find((u) => u.username === normalized);
      if (!account) {
        setError('Invalid username or password.');
        return;
      }
      const ok = await verifyPassword(account, password);
      if (!ok) {
        setError('Invalid username or password.');
        return;
      }
      setPassword('');
      onSignIn(account);
    } catch {
      setError('Could not verify your password in this browser.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f7f9] p-4">
      <div className="w-full max-w-[400px] rounded-lg border border-[#e2e5eb] bg-white p-7 sm:p-8">
        <div className="mb-6">
          <img
            src={logoUrl}
            alt={brandName}
            className="mb-4 block h-auto max-h-20 w-auto max-w-[240px] rounded-md object-contain object-left mix-blend-multiply"
          />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight text-[#111827]">{brandName}</h1>
            <p className="mt-0.5 text-xs text-[#4b5563]">
              Invoicing &amp; client billing
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSignInSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="login-username" className={LABEL_CLASS}>
              Username
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              className={INPUT_CLASS}
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="login-password" className={LABEL_CLASS}>
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className={`${INPUT_CLASS} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#6b7280] hover:text-[#111827]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#b91c1c]" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[var(--brand-color)] px-4 py-2.5 text-sm font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] focus-visible:ring-offset-2"
          >
            <Lock className="h-4 w-4" />
            <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
