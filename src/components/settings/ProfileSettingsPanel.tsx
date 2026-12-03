import { Check, Copy, LogOut, Package, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { WORK_ROLE_OPTIONS } from '../../config/settings';
import type {
  AuthSessionContract,
  BackendHealth,
  LicenseContract,
  QuartzSettings,
} from '../../types/quartz';
import { StudioToggle } from './StudioSettingsPanels';

interface ProfileAccountPanelProps {
  settings: QuartzSettings;
  health: BackendHealth | null;
  authSession: AuthSessionContract | null;
  license: LicenseContract | null;
  onUpdateSettings: (patch: Partial<QuartzSettings>) => void;
  onResetSettings: () => void;
  onExportWorkspace: () => void;
  onClearAllLocalData: () => void;
  onResetProjects: () => void;
}

const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function ProfileAccountPanel({
  settings,
  health,
  authSession,
  license,
  onUpdateSettings,
  onResetSettings,
  onExportWorkspace,
  onClearAllLocalData,
  onResetProjects,
}: ProfileAccountPanelProps) {
  const [copiedOrgId, setCopiedOrgId] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    'clear_data' | 'reset_projects' | 'logout_others' | null
  >(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setPhotoError('Please choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setPhotoError('Image must be 10 MB or smaller.');
      return;
    }
    setPhotoError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        onUpdateSettings({ profilePhotoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyOrgId = async () => {
    try {
      await navigator.clipboard.writeText(settings.organizationId);
      setCopiedOrgId(true);
      window.setTimeout(() => setCopiedOrgId(false), 1600);
    } catch {
      setCopiedOrgId(false);
    }
  };

  const revokeSession = (id: string) => {
    onUpdateSettings({
      activeSessions: settings.activeSessions.filter((s) => s.id !== id || s.current),
    });
  };

  const revokeAllOtherSessions = () => {
    onUpdateSettings({
      activeSessions: settings.activeSessions.filter((s) => s.current),
    });
    setConfirmAction(null);
  };

  const otherSessionCount = settings.activeSessions.filter((s) => !s.current).length;
  const initials = (settings.preferredName || settings.fullName || 'Q')
    .trim()
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="space-y-6">
      {/* Profile Identity */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">Profile</h3>
        <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          {/* Profile Photo */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Profile photo</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">PNG, JPEG, or WebP, up to 10MB.</p>
              {photoError && <p className="mt-1 text-xs text-red-400">{photoError}</p>}
            </div>
            <div className="flex items-center gap-3">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoChange}
                className="hidden"
              />
              {settings.profilePhotoDataUrl ? (
                <img
                  src={settings.profilePhotoDataUrl}
                  alt="Profile avatar"
                  referrerPolicy="no-referrer"
                  className="h-11 w-11 rounded-full border border-[var(--q-border)] object-cover"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--q-accent)] text-sm font-bold text-[var(--q-accent-fg)]">
                  {initials}
                </span>
              )}
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)] hover:border-[var(--q-accent)]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload</span>
              </button>
              {settings.profilePhotoDataUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ profilePhotoDataUrl: '' })}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--q-fg-subtle)] hover:text-red-400"
                  aria-label="Remove profile photo"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Full Name */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <label htmlFor="quartz-full-name" className="text-sm font-medium text-[var(--q-fg)]">
              Full name
            </label>
            <input
              id="quartz-full-name"
              type="text"
              value={settings.fullName}
              onChange={(e) => onUpdateSettings({ fullName: e.target.value })}
              className="min-h-[36px] w-full max-w-[260px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 text-xs text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
            />
          </div>

          {/* Preferred Display / Call Name */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <label
              htmlFor="quartz-preferred-name"
              className="text-sm font-medium text-[var(--q-fg)]"
            >
              What should FORGEX call you?
            </label>
            <input
              id="quartz-preferred-name"
              type="text"
              value={settings.preferredName}
              onChange={(e) => onUpdateSettings({ preferredName: e.target.value })}
              placeholder="Preferred name or handle"
              className="min-h-[36px] w-full max-w-[260px] rounded-lg border border-[var(--q-border)] bg-[var(--q-canvas)] px-3 text-xs text-[var(--q-fg)] placeholder:text-[var(--q-fg-subtle)] focus:border-[var(--q-accent)] focus:outline-none"
            />
          </div>

          {/* Work Role */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <label htmlFor="quartz-work-role" className="text-sm font-medium text-[var(--q-fg)]">
              What best describes your work?
            </label>
            <select
              id="quartz-work-role"
              value={settings.workRole}
              onChange={(e) => onUpdateSettings({ workRole: e.target.value })}
              className="min-h-[36px] w-full max-w-[260px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3 text-xs font-medium text-[var(--q-fg)] focus:border-[var(--q-accent)] focus:outline-none"
            >
              {WORK_ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          {/* Organization / Workspace ID */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <span className="text-sm font-medium text-[var(--q-fg)]">Organization ID</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-[var(--q-fg-muted)]">
                {settings.organizationId}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyOrgId()}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] text-[var(--q-fg-muted)] hover:border-[var(--q-accent)] hover:text-[var(--q-fg)]"
                aria-label="Copy Organization ID"
                title="Copy Organization ID"
              >
                {copiedOrgId ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Where You're Logged In */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
            Where you&apos;re logged in
          </h3>
          {otherSessionCount > 0 &&
            (confirmAction === 'logout_others' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={revokeAllOtherSessions}
                  className="min-h-[30px] rounded-lg bg-red-600 px-2.5 text-xs font-semibold text-white"
                >
                  Confirm Revoke
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="text-xs text-[var(--q-fg-subtle)]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('logout_others')}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[var(--q-border)] bg-[var(--q-card)] px-2.5 text-xs font-medium text-[var(--q-fg)] hover:border-red-500/60"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log out of all other devices</span>
              </button>
            ))}
        </div>

        <div className="mt-2.5 overflow-x-auto rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--q-border-subtle)] text-[11px] text-[var(--q-fg-subtle)]">
                <th className="px-4 py-2.5 font-medium">Device</th>
                <th className="px-3 py-2.5 font-medium">Location</th>
                <th className="px-3 py-2.5 font-medium">Last active</th>
                <th className="px-4 py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--q-border-subtle)]">
              {settings.activeSessions.map((sess) => (
                <tr key={sess.id}>
                  <td className="px-4 py-3 font-medium text-[var(--q-fg)]">
                    <span>{sess.device}</span>
                    {sess.current && (
                      <span className="ml-2 font-mono text-[10px] font-semibold text-[var(--q-accent)]">
                        Current
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-[var(--q-fg-muted)]">{sess.location}</td>
                  <td className="px-3 py-3 font-mono tabular-nums text-[var(--q-fg-subtle)]">
                    {sess.lastActive}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {sess.current ? (
                      <span className="text-[11px] text-[var(--q-fg-subtle)]">Active</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => revokeSession(sess.id)}
                        className="text-xs font-medium text-red-400 hover:underline"
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Telemetry & Session Plan */}
      <section>
        <h3 className="text-xs font-semibold text-[var(--q-fg-muted)]">
          Privacy, Plan &amp; Workspace Data
        </h3>
        <div className="mt-2.5 divide-y divide-[var(--q-border-subtle)] rounded-xl border border-[var(--q-border)] bg-[var(--q-card)]">
          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Enable telemetry</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Opt in to anonymous diagnostics to help improve FORGEX performance.
              </p>
            </div>
            <StudioToggle
              checked={settings.telemetryEnabled}
              onChange={(next) => onUpdateSettings({ telemetryEnabled: next })}
              label="Enable telemetry"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">Release updates &amp; notes</p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Surface changelog alerts for FORGEX v1.0 (Engine {health?.version ?? '10.21.0'}).
              </p>
            </div>
            <StudioToggle
              checked={settings.releaseUpdatesEnabled}
              onChange={(next) => onUpdateSettings({ releaseUpdatesEnabled: next })}
              label="Release updates"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">
                Session: {authSession ? authSession.entitlementMode.replace('_', ' ') : 'Guest Preview'}
              </p>
              <p className="font-mono text-xs text-[var(--q-fg-subtle)]">
                Policy {license ? license.policyKeyId.slice(0, 12) : 'fecef81a7f13'} ·{' '}
                {authSession?.surface ?? 'threadforgeofficial.com'}
              </p>
            </div>
            <button
              type="button"
              onClick={onExportWorkspace}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[var(--q-accent)] px-3.5 text-xs font-semibold text-[var(--q-accent-fg)] whitespace-nowrap"
            >
              <Package className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export Workspace</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">
                Clear local conversations &amp; history
              </p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Clears threads, queued prompts, and browsing history stored in this browser.
              </p>
            </div>
            {confirmAction === 'clear_data' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllLocalData();
                    setConfirmAction(null);
                  }}
                  className="min-h-[34px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[34px] rounded-lg px-2.5 text-xs text-[var(--q-fg-muted)]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('clear_data')}
                className="min-h-[34px] rounded-lg bg-red-600/90 px-3.5 text-xs font-semibold text-white hover:bg-red-600 whitespace-nowrap"
              >
                Clear Local Data
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-[var(--q-fg)]">
                Reset projects &amp; settings to defaults
              </p>
              <p className="text-xs text-[var(--q-fg-subtle)]">
                Restores starter workspace projects, plugins, and default preferences.
              </p>
            </div>
            {confirmAction === 'reset_projects' ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProjects();
                    onResetSettings();
                    setConfirmAction(null);
                  }}
                  className="min-h-[34px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[34px] rounded-lg px-2.5 text-xs text-[var(--q-fg-muted)]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmAction('reset_projects')}
                className="min-h-[34px] rounded-lg border border-[var(--q-border)] bg-[var(--q-surface)] px-3.5 text-xs font-medium text-[var(--q-fg)] hover:border-red-500 hover:text-red-400 whitespace-nowrap"
              >
                Reset Defaults
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
