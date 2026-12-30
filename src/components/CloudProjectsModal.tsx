import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Cloud,
  FolderOpen,
  HardDrive,
  Loader2,
  LogOut,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  deleteFirestoreProject,
  deleteProjectFromDrive,
  listDriveProjects,
  listFirestoreProjects,
  loadProjectFromDrive,
  saveFirestoreProject,
  saveProjectToDrive,
  type CloudProjectRecord,
  type DriveProjectFile,
} from '../lib/cloudProjects';
import { signInWithGoogle, signOutUser } from '../lib/firebase';

interface CloudProjectsModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  hasDriveToken: boolean;
  currentStudio: string;
  defaultProjectName: string;
  buildSnapshot: () => { summary: string; payload: Record<string, unknown> };
  onRestoreSnapshot: (payload: Record<string, unknown>, name: string) => void;
  onAuthChange: (user: User | null, accessToken: string | null) => void;
  onNotify: (msg: string) => void;
}

export function CloudProjectsModal({
  open,
  onClose,
  user,
  hasDriveToken,
  currentStudio,
  defaultProjectName,
  buildSnapshot,
  onRestoreSnapshot,
  onAuthChange,
  onNotify,
}: CloudProjectsModalProps) {
  const [tab, setTab] = useState<'firestore' | 'drive'>('firestore');
  const [projectName, setProjectName] = useState(defaultProjectName);
  const [firestoreProjects, setFirestoreProjects] = useState<CloudProjectRecord[]>([]);
  const [driveFiles, setDriveFiles] = useState<DriveProjectFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'firestore' | 'drive';
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    setProjectName(defaultProjectName);
  }, [defaultProjectName, open]);

  const refreshLists = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      if (tab === 'firestore') {
        const list = await listFirestoreProjects();
        setFirestoreProjects(list);
      } else if (hasDriveToken) {
        const list = await listDriveProjects();
        setDriveFiles(list);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load cloud projects.');
    } finally {
      setLoading(false);
    }
  }, [user, tab, hasDriveToken]);

  useEffect(() => {
    if (open && user) {
      void refreshLists();
    }
  }, [open, user, tab, hasDriveToken, refreshLists]);

  const handleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await signInWithGoogle();
      onAuthChange(res.user, res.accessToken);
      onNotify(`Signed in as ${res.user.email || 'Google User'}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    onAuthChange(null, null);
    setFirestoreProjects([]);
    setDriveFiles([]);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setError(null);
    const { summary, payload } = buildSnapshot();
    const safeName = projectName.trim() || 'Untitled Studio Project';

    try {
      if (tab === 'firestore') {
        await saveFirestoreProject({
          name: safeName,
          studio: currentStudio,
          summary,
          payload,
        });
        onNotify(`Saved "${safeName}" to Firebase Firestore`);
      } else {
        await saveProjectToDrive(safeName, {
          name: safeName,
          studio: currentStudio,
          summary,
          savedAt: new Date().toISOString(),
          payload,
        });
        onNotify(`Saved "${safeName}.omnistudio.json" to Google Drive`);
      }
      await refreshLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!confirmDelete) return;
    setLoading(true);
    setError(null);
    try {
      if (confirmDelete.kind === 'firestore') {
        await deleteFirestoreProject(confirmDelete.id);
      } else {
        await deleteProjectFromDrive(confirmDelete.id);
      }
      onNotify(`Deleted "${confirmDelete.name}"`);
      setConfirmDelete(null);
      await refreshLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/72 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Cloud Projects"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="relative w-full max-w-[640px] rounded-2xl bg-[#11111A] border border-white/[0.12] shadow-[0_32px_90px_rgba(0,0,0,0.75)] overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Cloud className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-semibold text-[#F4F4F6]">Cloud Projects</h2>
              </div>
              <div className="flex items-center gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="h-7 px-2.5 rounded-lg text-[11px] text-[#9A9AA6] hover:text-white hover:bg-white/[0.06] flex items-center gap-1"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Sign out</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Cloud Projects"
                  className="p-1.5 rounded-lg text-[#8C8C9A] hover:text-white hover:bg-white/[0.06]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!user ? (
              <div className="p-8 text-center space-y-5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center mx-auto text-indigo-300">
                  <Cloud className="w-6 h-6" />
                </div>
                <div className="space-y-1.5 max-w-sm mx-auto">
                  <h3 className="text-base font-semibold text-[#F4F4F6]">
                    Save & reopen studio projects
                  </h3>
                  <p className="text-xs text-[#9A9AA6] leading-relaxed">
                    Sign in with Google to persist your documents, slide decks, node graphs, spatial boards, and synth patches privately to Firebase Firestore and Google Drive.
                  </p>
                </div>
                {error && <p className="text-xs text-rose-300">{error}</p>}
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-3 h-10 px-5 rounded-lg bg-white text-[#1F1F1F] hover:bg-[#F1F3F4] text-sm font-medium transition-colors shadow-sm"
                >
                  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  <span>{loading ? 'Signing in…' : 'Sign in with Google'}</span>
                </button>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                {/* Provider Tabs */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setTab('firestore')}
                      className={`h-7 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        tab === 'firestore'
                          ? 'bg-indigo-500/25 text-white'
                          : 'text-[#8C8C9A] hover:text-white'
                      }`}
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Firestore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('drive')}
                      className={`h-7 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                        tab === 'drive'
                          ? 'bg-indigo-500/25 text-white'
                          : 'text-[#8C8C9A] hover:text-white'
                      }`}
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>Google Drive</span>
                    </button>
                  </div>
                  <span className="text-[11px] text-[#7D7D8C] truncate">{user.email}</span>
                </div>

                {/* Save Form */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="Project name…"
                    aria-label="Project name"
                    className="flex-1 h-9 px-3 rounded-lg bg-[#161622] border border-white/[0.09] text-xs text-[#F4F4F6] focus:outline-none focus:border-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving || (tab === 'drive' && !hasDriveToken)}
                    className="h-9 px-4 rounded-lg bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save Current State</span>
                  </button>
                </div>

                {tab === 'drive' && !hasDriveToken && (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-400/25 text-xs text-amber-200 flex items-center justify-between gap-2">
                    <span>Grant fresh Drive access to list or upload project files.</span>
                    <button
                      type="button"
                      onClick={() => void handleSignIn()}
                      className="px-2.5 py-1 rounded bg-amber-400/20 hover:bg-amber-400/30 text-white font-medium whitespace-nowrap"
                    >
                      Reconnect
                    </button>
                  </div>
                )}

                {error && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-400/25 text-xs text-rose-200">
                    {error}
                  </div>
                )}

                {/* Confirm Delete Inline Modal */}
                {confirmDelete && (
                  <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/35 flex items-center justify-between gap-3 text-xs">
                    <span className="text-rose-100">
                      Permanently delete <strong>{confirmDelete.name}</strong> from{' '}
                      {confirmDelete.kind === 'drive' ? 'Google Drive' : 'Firestore'}?
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="px-2.5 py-1 rounded bg-white/[0.08] text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExecuteDelete()}
                        className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}

                {/* Project List */}
                <div className="rounded-xl border border-white/[0.08] bg-[#0B0B11] max-h-[260px] overflow-y-auto divide-y divide-white/[0.06]">
                  {loading ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#8C8C9A]">
                      <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                      <span>Loading saved projects…</span>
                    </div>
                  ) : tab === 'firestore' ? (
                    firestoreProjects.length === 0 ? (
                      <div className="py-10 text-center text-xs text-[#7D7D8C]">
                        No projects saved to Firestore yet.
                      </div>
                    ) : (
                      firestoreProjects.map((proj) => (
                        <div
                          key={proj.id}
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03]"
                        >
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-[#F4F4F6] truncate">
                              {proj.name}
                            </p>
                            <p className="text-[11px] text-[#7D7D8C] truncate">
                              {proj.studio} · {proj.summary}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onRestoreSnapshot(proj.payload, proj.name);
                                onClose();
                              }}
                              className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-indigo-500/25 text-xs text-[#E4E4EC] flex items-center gap-1"
                            >
                              <FolderOpen className="w-3 h-3" />
                              <span>Open</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  kind: 'firestore',
                                  id: proj.id,
                                  name: proj.name,
                                })
                              }
                              aria-label={`Delete ${proj.name}`}
                              className="h-7 w-7 rounded-md text-[#7D7D8C] hover:text-rose-300 hover:bg-white/[0.05] flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )
                  ) : driveFiles.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#7D7D8C]">
                      No `.omnistudio.json` files found in Google Drive.
                    </div>
                  ) : (
                    driveFiles.map((file) => (
                      <div
                        key={file.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03]"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#F4F4F6] truncate">
                            {file.name.replace(/\.omnistudio\.json$/i, '')}
                          </p>
                          <p className="text-[11px] font-mono text-[#7D7D8C]">
                            {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : 'Drive file'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              void (async () => {
                                try {
                                  const data = await loadProjectFromDrive(file.id);
                                  const payload = (data.payload || data) as Record<string, unknown>;
                                  onRestoreSnapshot(payload, file.name.replace(/\.omnistudio\.json$/i, ''));
                                  onClose();
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Failed to open file.');
                                }
                              })();
                            }}
                            className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-indigo-500/25 text-xs text-[#E4E4EC] flex items-center gap-1"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                kind: 'drive',
                                id: file.id,
                                name: file.name,
                              })
                            }
                            aria-label={`Delete ${file.name}`}
                            className="h-7 w-7 rounded-md text-[#7D7D8C] hover:text-rose-300 hover:bg-white/[0.05] flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
