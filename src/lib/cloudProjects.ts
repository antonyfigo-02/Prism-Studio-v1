import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  getDriveAccessToken,
  handleFirestoreError,
} from './firebase';

export interface CloudProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  studio: string;
  summary: string;
  driveFileId?: string;
  payload: Record<string, unknown>;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DriveProjectFile {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

const MAX_NAME_LEN = 120;
const MAX_SUMMARY_LEN = 300;
const VALID_STUDIOS = new Set([
  'docs',
  'slides',
  'pdf',
  'audio',
  'video',
  'converter',
  'transmuter',
  'nodeflow',
  'spatial',
  'synth',
]);

function makeSafeId(): string {
  return `omni-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listFirestoreProjects(): Promise<CloudProjectRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'projects';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Omit<CloudProjectRecord, 'id'>;
        return { id: d.id, ...data };
      })
      .sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() || 0;
        const tb = b.updatedAt?.toMillis?.() || 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFirestoreProject(input: {
  id?: string;
  name: string;
  studio: string;
  summary: string;
  payload: Record<string, unknown>;
  driveFileId?: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in with Google to save projects.');
  const projectId = input.id && /^[a-zA-Z0-9_-]+$/.test(input.id) ? input.id : makeSafeId();
  const safeName = input.name.trim().slice(0, MAX_NAME_LEN) || 'Untitled Studio Project';
  const safeStudio = VALID_STUDIOS.has(input.studio) ? input.studio : 'docs';
  const safeSummary = input.summary.trim().slice(0, MAX_SUMMARY_LEN);
  const docPath = `projects/${projectId}`;

  try {
    if (input.id) {
      const updateBody: Record<string, unknown> = {
        name: safeName,
        studio: safeStudio,
        summary: safeSummary,
        payload: input.payload,
        updatedAt: serverTimestamp(),
      };
      if (input.driveFileId) updateBody.driveFileId = input.driveFileId.slice(0, 128);
      await updateDoc(doc(db, 'projects', projectId), updateBody);
      return projectId;
    }

    const createBody: Record<string, unknown> = {
      ownerId: uid,
      name: safeName,
      studio: safeStudio,
      summary: safeSummary,
      payload: input.payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.driveFileId) createBody.driveFileId = input.driveFileId.slice(0, 128);
    await setDoc(doc(db, 'projects', projectId), createBody);
    return projectId;
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function deleteFirestoreProject(projectId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in with Google.');
  const docPath = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// --- Google Drive API Helpers (client-side Bearer token held in memory) ---

export async function listDriveProjects(): Promise<DriveProjectFile[]> {
  const token = getDriveAccessToken();
  if (!token) throw new Error('Reconnect Google Drive to browse saved Drive files.');
  const q = encodeURIComponent("trashed = false and name contains '.omnistudio.json'");
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime,size)&pageSize=25&orderBy=modifiedTime%20desc`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 401) {
    throw new Error('Google Drive session expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new Error(`Unable to list Drive files (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveProjectFile[] };
  return data.files || [];
}

export async function saveProjectToDrive(
  name: string,
  payload: Record<string, unknown>,
  existingFileId?: string
): Promise<DriveProjectFile> {
  const token = getDriveAccessToken();
  if (!token) throw new Error('Sign in with Google Drive permission to upload projects.');

  const fileName = name.toLowerCase().endsWith('.omnistudio.json')
    ? name
    : `${name.replace(/[^a-zA-Z0-9-_ ]+/g, '').trim() || 'OmniStudio-Project'}.omnistudio.json`;

  const metadata = existingFileId
    ? { name: fileName }
    : { name: fileName, mimeType: 'application/json' };
  const boundary = `omni_${Date.now()}`;
  const content = JSON.stringify(payload, null, 2);

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,modifiedTime,size`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size`;

  const res = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (res.status === 401) {
    throw new Error('Google Drive session expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new Error(`Google Drive upload failed (HTTP ${res.status}).`);
  }
  return (await res.json()) as DriveProjectFile;
}

export async function loadProjectFromDrive(fileId: string): Promise<Record<string, unknown>> {
  const token = getDriveAccessToken();
  if (!token) throw new Error('Sign in with Google Drive permission to open files.');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 401) {
    throw new Error('Google Drive session expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new Error(`Could not download Drive file (HTTP ${res.status}).`);
  }
  return (await res.json()) as Record<string, unknown>;
}

export async function deleteProjectFromDrive(fileId: string): Promise<void> {
  const token = getDriveAccessToken();
  if (!token) throw new Error('Sign in with Google Drive permission to delete files.');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok && res.status !== 204) {
    throw new Error(`Could not delete Drive file (HTTP ${res.status}).`);
  }
}
