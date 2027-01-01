import { useState } from 'react';
import { KeyRound, Plus, Trash2, X } from 'lucide-react';
import type { UserAccount, UserRole } from '../types';
import {
  createUserRecord,
  normalizeUsername,
  updateUserPassword,
  validatePassword,
  validateUsername,
} from '../utils/auth';
import { formatShortTimestamp } from '../utils/localFileDb';

interface UsersViewProps {
  users: UserAccount[];
  currentUser: UserAccount;
  onAddUser: (user: UserAccount) => void;
  onUpdateUser: (user: UserAccount) => void;
  onDeleteUser: (id: string) => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]';

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-[#374151]';

export function UsersView({
  users,
  currentUser,
  onAddUser,
  onUpdateUser,
  onDeleteUser,
}: UsersViewProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [resetTarget, setResetTarget] = useState<UserAccount | null>(null);
  const [newResetPassword, setNewResetPassword] = useState('');
  const [resetError, setResetError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const adminCount = users.filter((u) => u.role === 'admin').length;

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2800);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const uErr = validateUsername(username);
    if (uErr) {
      setFormError(uErr);
      return;
    }
    const normalized = normalizeUsername(username);
    if (users.some((u) => u.username === normalized)) {
      setFormError('That username is already in use.');
      return;
    }
    const pErr = validatePassword(password);
    if (pErr) {
      setFormError(pErr);
      return;
    }

    setSaving(true);
    try {
      const created = await createUserRecord({
        username: normalized,
        displayName: displayName.trim() || normalized,
        password,
        role,
        mustChangePassword: false,
      });
      onAddUser(created);
      setDisplayName('');
      setUsername('');
      setPassword('');
      setRole('user');
      setShowAdd(false);
      flashNotice(`Added user "${created.username}".`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add user.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRole = (target: UserAccount) => {
    if (target.role === 'admin' && adminCount <= 1) return;
    const nextRole: UserRole = target.role === 'admin' ? 'user' : 'admin';
    onUpdateUser({ ...target, role: nextRole });
    flashNotice(`Updated ${target.username} to ${nextRole === 'admin' ? 'Administrator' : 'User'}.`);
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError('');
    const pErr = validatePassword(newResetPassword);
    if (pErr) {
      setResetError(pErr);
      return;
    }
    try {
      const updated = await updateUserPassword(resetTarget, newResetPassword, false);
      onUpdateUser(updated);
      setResetTarget(null);
      setNewResetPassword('');
      flashNotice(`Password reset for "${resetTarget.username}".`);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not reset password.');
    }
  };

  if (currentUser.role !== 'admin') {
    return (
      <div className="mx-auto max-w-[920px] p-4 sm:p-8">
        <div className="rounded-lg border border-[#e2e5eb] bg-white p-8">
          <h1 className="text-xl font-bold tracking-tight text-[#111827]">Users</h1>
          <p className="mt-2 text-sm text-[#4b5563]">
            Administrator access is required to manage local user accounts. You are signed in as{' '}
            <span className="font-mono text-[#111827]">{currentUser.username}</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 p-4 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Users</h1>
          <p className="mt-1 text-sm text-[#4b5563]">
            Create, manage, and assign administrator access for local DeskBill accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError('');
            setShowAdd((prev) => !prev);
          }}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add User</span>
        </button>
      </div>

      {notice && (
        <p className="text-xs font-medium text-[#15803d]" role="status">
          {notice}
        </p>
      )}

      {showAdd && (
        <form
          onSubmit={(e) => void handleCreateUser(e)}
          className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">New Local Account</h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              aria-label="Cancel new user form"
              className="rounded p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {formError && <p className="text-xs font-medium text-[#b91c1c]">{formError}</p>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="usr-name" className={LABEL_CLASS}>
                Full Name
              </label>
              <input
                id="usr-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jordan Ellis"
                className={INPUT_CLASS}
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="usr-username" className={LABEL_CLASS}>
                Username
              </label>
              <input
                id="usr-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="jordan"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="usr-password" className={LABEL_CLASS}>
                Password
              </label>
              <input
                id="usr-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="usr-role" className={LABEL_CLASS}>
                Role
              </label>
              <select
                id="usr-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className={INPUT_CLASS}
              >
                <option value="user">Standard User</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-md border border-[#d1d5db] bg-white px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)] disabled:opacity-60"
            >
              {saving ? 'Adding...' : 'Create User'}
            </button>
          </div>
        </form>
      )}

      {resetTarget && (
        <form
          onSubmit={(e) => void handleResetPassword(e)}
          className="space-y-3 rounded-lg border border-[#e2e5eb] bg-white p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">
              Reset Password for <span className="font-mono">{resetTarget.username}</span>
            </h2>
            <button
              type="button"
              onClick={() => {
                setResetTarget(null);
                setNewResetPassword('');
                setResetError('');
              }}
              aria-label="Cancel password reset"
              className="rounded p-1 text-[#6b7280] hover:bg-[#f3f4f6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {resetError && <p className="text-xs font-medium text-[#b91c1c]">{resetError}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="reset-pw" className={LABEL_CLASS}>
                New Password
              </label>
              <input
                id="reset-pw"
                type="password"
                autoComplete="new-password"
                value={newResetPassword}
                onChange={(e) => setNewResetPassword(e.target.value)}
                placeholder="At least 6 characters"
                className={INPUT_CLASS}
                autoFocus
              />
            </div>
            <button
              type="submit"
              className="whitespace-nowrap rounded-md bg-[#111827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1f2937]"
            >
              Save New Password
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#e2e5eb] bg-white">
        <table className="w-full min-w-[660px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#e2e5eb] bg-[#f9fafb] text-xs font-medium text-[#6b7280]">
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3 whitespace-nowrap">Username</th>
              <th className="px-4 py-3 whitespace-nowrap">Role</th>
              <th className="px-4 py-3 whitespace-nowrap">Last Sign In</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e5eb]">
            {users.map((u) => {
              const isSelf = u.id === currentUser.id;
              const isLastAdmin = u.role === 'admin' && adminCount <= 1;
              const isDeleting = confirmDeleteId === u.id;
              return (
                <tr key={u.id} className="hover:bg-[#f9fafb]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#111827]">
                      {u.displayName}
                      {isSelf && (
                        <span className="ml-2 text-xs font-normal text-[#6b7280]">(you)</span>
                      )}
                    </div>
                    {u.mustChangePassword && (
                      <div className="text-xs text-[#b45309]">Using default password</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#4b5563] whitespace-nowrap">
                    {u.username}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#374151] whitespace-nowrap">
                    {u.role === 'admin' ? 'Administrator' : 'User'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#6b7280] whitespace-nowrap">
                    {u.lastLoginAt ? formatShortTimestamp(u.lastLoginAt) : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {isDeleting ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteUser(u.id);
                            setConfirmDeleteId(null);
                            flashNotice(`Deleted user "${u.username}".`);
                          }}
                          className="rounded bg-[#b91c1c] px-2 py-1 text-xs font-medium text-white hover:bg-[#991b1b]"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded border border-[#d1d5db] px-2 py-1 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isLastAdmin}
                          onClick={() => handleToggleRole(u)}
                          title={isLastAdmin ? 'Keep at least one administrator' : 'Switch role'}
                          className="rounded border border-[#d1d5db] bg-white px-2 py-1 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6] disabled:opacity-40"
                        >
                          {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewResetPassword('');
                            setResetError('');
                          }}
                          aria-label={`Reset password for ${u.username}`}
                          title="Reset password"
                          className="rounded p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf || isLastAdmin}
                          onClick={() => setConfirmDeleteId(u.id)}
                          aria-label={`Delete ${u.username}`}
                          title={
                            isSelf
                              ? 'Cannot delete active user'
                              : isLastAdmin
                                ? 'Cannot delete last administrator'
                                : 'Delete user'
                          }
                          className="rounded p-1.5 text-[#4b5563] hover:bg-[#fef2f2] hover:text-[#b91c1c] disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
