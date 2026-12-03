import type { User } from 'firebase/auth';
import {
  Download,
  ExternalLink,
  FileText,
  FolderSearch,
  Globe,
  Loader2,
  LogOut,
  Paperclip,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { QUARTZ_DOMAINS, QUARTZ_RELEASE_META } from '../config/domains';
import {
  initDriveAuth,
  listOfficialQuartzDriveFiles,
  readDriveFilePreview,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  type DriveFileSummary,
} from '../services/googleDriveAuth';

interface GoogleDriveDrawerProps {
  onAttachDriveContext: (filename: string, excerpt: string) => void;
  showDomainsSection?: boolean;
}

export function GoogleDriveDrawer({
  onAttachDriveContext,
  showDomainsSection = false,
}: GoogleDriveDrawerProps) {
  const [user, setUser] = useState<User | null>(null);
  const [connected, setConnected] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [query, setQuery] = useState('');
  const [files, setFiles] = useState<DriveFileSummary[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<{
    file: DriveFileSummary;
    content: string;
  } | null>(null);

  const fetchFiles = useCallback(async (searchText: string) => {
    setLoadingFiles(true);
    setDriveError(null);
    try {
      const results = await listOfficialQuartzDriveFiles(searchText);
      setFiles(results);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to browse Google Drive files.');
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (authedUser) => {
        setUser(authedUser);
        setConnected(true);
        void fetchFiles('');
      },
      (maybeUser) => {
        setUser(maybeUser);
        setConnected(false);
      }
    );
    return () => unsubscribe();
  }, [fetchFiles]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setDriveError(null);
    try {
      const { user: signedInUser } = await signInWithGoogleDrive();
      setUser(signedInUser);
      setConnected(true);
      await fetchFiles(query);
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleDrive();
    setUser(null);
    setConnected(false);
    setFiles([]);
    setSelectedPreview(null);
    setDriveError(null);
  };

  const handleInspectFile = async (file: DriveFileSummary) => {
    setLoadingFileId(file.id);
    setDriveError(null);
    try {
      const content = await readDriveFilePreview(file);
      setSelectedPreview({ file, content });
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to read file preview.');
    } finally {
      setLoadingFileId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Google Drive (OFFICIAL) Files */}
      <section className={showDomainsSection ? 'border-t border-[#334155]/80 pt-5' : ''}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderSearch className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              Google Drive (OFFICIAL)
            </h3>
          </div>
          {connected && (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-[#1E293B] hover:text-[#F8FAFC]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          )}
        </div>

        <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
          Read-only access to inspect your official FORGEX v1.0 specs and attach excerpts into any mode.
        </p>

        {!connected ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={signingIn}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#CBD5E1]/25 bg-[#FFFFFF] px-4 py-2.5 text-sm font-semibold text-[#1F1F1F] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="h-5 w-5 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>{signingIn ? 'Connecting Google Drive…' : 'Sign in with Google'}</span>
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            {user?.email && (
              <p className="truncate text-[11px] text-[#CBD5E1]">
                Connected as {user.email}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchFiles(query);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter Drive files (e.g. FORGEX)…"
                className="min-h-[38px] flex-1 rounded-lg border border-[#334155] bg-[#0B0D12] px-2.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00D8FF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loadingFiles}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#334155] bg-[#141924] text-[#CBD5E1] transition-colors hover:bg-[#1B2231] hover:text-[#F8FAFC]"
                aria-label="Search Google Drive files"
              >
                {loadingFiles ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </form>

            {files.length === 0 && !loadingFiles && !driveError && (
              <p className="rounded-lg border border-[#334155]/70 bg-[#141924] p-3 text-xs text-[#94A3B8]">
                No matching workspace files found. Try clearing the search filter.
              </p>
            )}

            {files.length > 0 && (
              <ul className="max-h-48 space-y-1.5 overflow-y-auto quartz-scroll pr-0.5">
                {files.map((file) => (
                  <li key={file.id}>
                    <button
                      type="button"
                      onClick={() => void handleInspectFile(file)}
                      disabled={loadingFileId === file.id}
                      className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-[#334155]/70 bg-[#111827] px-2.5 py-2 text-left text-xs transition-colors hover:border-[#2563EB] hover:bg-[#1E293B]/70"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#3B82F6]" aria-hidden="true" />
                        <span className="truncate font-medium text-[#F8FAFC]">
                          {file.name}
                        </span>
                      </span>
                      {loadingFileId === file.id ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#3B82F6]" aria-hidden="true" />
                      ) : (
                        <span className="shrink-0 text-[11px] text-[#94A3B8]">Read</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {selectedPreview && (
              <div className="rounded-xl border border-[#2563EB]/50 bg-[#0B1120] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-semibold text-[#F8FAFC]">
                    {selectedPreview.file.name}
                  </p>
                  {selectedPreview.file.webViewLink && (
                    <a
                      href={selectedPreview.file.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[#93C5FD] hover:underline whitespace-nowrap"
                    >
                      <span>Open</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <pre className="quartz-scroll mt-2 max-h-28 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
                  {selectedPreview.content.slice(0, 800)}
                  {selectedPreview.content.length > 800 ? '…' : ''}
                </pre>
                <button
                  type="button"
                  onClick={() => {
                    onAttachDriveContext(
                      selectedPreview.file.name,
                      selectedPreview.content.slice(0, 2400)
                    );
                    setSelectedPreview(null);
                  }}
                  className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-[#090D16] transition-opacity hover:opacity-90"
                >
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Attach excerpt to prompt</span>
                </button>
              </div>
            )}
          </div>
        )}

        {driveError && (
          <p role="alert" className="mt-2.5 text-xs text-red-300">
            {driveError}
          </p>
        )}
      </section>

      {/* Multi-Domain & /downloads/quartz/ Distribution */}
      {showDomainsSection && (
        <section className="border-t border-[#334155]/80 pt-5">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              Domains &amp; Android Installer
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Release {QUARTZ_RELEASE_META.versionName} · API {QUARTZ_RELEASE_META.targetSdk} ·{' '}
            <span className="font-mono">{QUARTZ_RELEASE_META.installerBasePath}</span>
          </p>

          <ul className="mt-3 space-y-2">
            {QUARTZ_DOMAINS.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-[#334155]/70 bg-[#111827] px-3 py-2.5"
              >
                <p className="font-mono text-xs font-semibold text-[#F8FAFC]">
                  {item.domain}
                </p>
                <p className="mt-0.5 text-[11px] text-[#CBD5E1]">{item.role}</p>
              </li>
            ))}
          </ul>

          <a
            href="/downloads/quartz/manifest.json"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#334155] bg-[#111827] px-3 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#2563EB] hover:text-[#F8FAFC]"
          >
            <Download className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
            <span>Inspect /downloads/quartz/manifest.json</span>
          </a>
        </section>
      )}
    </div>
  );
}
