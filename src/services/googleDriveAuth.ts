import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  provider.addScope(scope);
}

// Strictly in-memory OAuth access token cache (never persisted to localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export function initDriveAuth(
  onAuthReady: (user: User, token: string) => void,
  onNeedsAuth: (user: User | null) => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthReady(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onNeedsAuth(user);
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google sign-in completed without returning a Drive access token. Please try again.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export async function signOutGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export async function listOfficialQuartzDriveFiles(
  searchQuery = ''
): Promise<DriveFileSummary[]> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('Sign in with Google Drive first to inspect your official Quartz files.');
  }

  const trimmed = searchQuery.trim().replace(/'/g, "\\'");
  const baseFilter = 'trashed = false';
  const queryClause = trimmed
    ? `${baseFilter} and name contains '${trimmed}'`
    : `${baseFilter} and (name contains 'Quartz' or name contains 'ThreadForge' or name contains 'OFFICIAL' or name contains 'ARCHITECTURE' or name contains 'MASTER')`;

  const params = new URLSearchParams({
    q: queryClause,
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new Error('Google Drive session expired. Please sign in again.');
  }
  if (!response.ok) {
    throw new Error(`Google Drive returned HTTP ${response.status} while listing files.`);
  }

  const data = (await response.json()) as { files?: DriveFileSummary[] };
  return Array.isArray(data.files) ? data.files : [];
}

export async function readDriveFilePreview(file: DriveFileSummary): Promise<string> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('Sign in with Google Drive first to read file content.');
  }

  const isGoogleDoc = file.mimeType === 'application/vnd.google-apps.document';
  const isGoogleSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
  const isFolder = file.mimeType === 'application/vnd.google-apps.folder';

  if (isFolder) {
    throw new Error('Selected item is a folder. Search by file name inside this folder to inspect its contents.');
  }

  const url = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`
    : isGoogleSheet
      ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/csv`
      : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new Error('Google Drive session expired. Please sign in again.');
  }
  if (!response.ok) {
    throw new Error(`Unable to read "${file.name}" (HTTP ${response.status}).`);
  }

  const text = await response.text();
  return text.slice(0, 6000);
}
