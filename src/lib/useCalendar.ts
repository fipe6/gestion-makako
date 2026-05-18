import { useState, useEffect, useCallback, useRef } from "react";
import {
  initGoogleCalendar, createTokenClient, setAccessToken,
  loadCalendarSession, saveCalendarSession, clearCalendarSession,
  isTokenValid, formatGoogleError, testCalendarSync,
  createCalendarEvent, updateCalendarEvent, deleteCalendarEvent,
  bulkSyncTasks, loadSyncLogs, BULK_SYNC_TIMEOUT,
  type CalendarSession, type SyncLog, type BulkSyncResult, type TestSyncResult,
} from "./googleCalendar";
import type { Task } from "./types";

export type ConnectStatus = "idle" | "loading" | "connected" | "error";

export interface UseCalendarReturn {
  status: ConnectStatus;
  session: CalendarSession | null;
  syncLogs: SyncLog[];
  syncing: boolean;
  syncProgress: { done: number; total: number } | null;
  lastSyncResult: BulkSyncResult | null;
  tokenExpired: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  syncTask: (task: Task) => Promise<{ eventId: string }>;
  resyncTask: (task: Task) => Promise<void>;
  removeTaskEvent: (task: Task) => Promise<void>;
  syncAllTasks: (tasks: Task[], onSynced: (id: string, eventId: string, ok: boolean) => Promise<void>) => Promise<BulkSyncResult>;
  runTestSync: () => Promise<TestSyncResult>;
  refreshLogs: () => void;
  error: string;
}

export type { TestSyncResult };

export function useCalendar(): UseCalendarReturn {
  const [status, setStatus] = useState<ConnectStatus>("idle");
  const [session, setSession] = useState<CalendarSession | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<BulkSyncResult | null>(null);
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>(() => loadSyncLogs());
  const [error, setError] = useState("");
  const [tokenExpired, setTokenExpired] = useState(false);
  const gapiInitialized = useRef(false);

  // ─── Initialize from saved session ──────────────────────────
  useEffect(() => {
    const existing = loadCalendarSession();
    if (!existing) return;

    // Check token validity before declaring "connected"
    if (!isTokenValid(existing)) {
      clearCalendarSession();
      setTokenExpired(true);
      return;
    }

    // Init GAPI, THEN set status connected (no premature "connected")
    initGoogleCalendar()
      .then(() => {
        setAccessToken(existing.accessToken);
        gapiInitialized.current = true;
        setSession(existing);
        setStatus("connected");
        setTokenExpired(false);
      })
      .catch((err) => {
        console.error("[Calendar] GAPI init failed:", err);
        clearCalendarSession();
        setStatus("idle");
        setError("No se pudo conectar con Google Calendar. Reconectá.");
      });
  }, []);

  const refreshLogs = useCallback(() => {
    setSyncLogs(loadSyncLogs());
  }, []);

  // ─── Connect (OAuth flow) ────────────────────────────────────
  const connect = useCallback(async () => {
    setStatus("loading");
    setError("");
    setTokenExpired(false);
    try {
      if (!gapiInitialized.current) {
        await initGoogleCalendar();
        gapiInitialized.current = true;
      }

      await new Promise<void>((resolve, reject) => {
        // Always create a fresh token client so callbacks are current
        const tc = createTokenClient(
          async (tokenResp) => {
            const token = tokenResp.access_token;
            setAccessToken(token);
            const expiresIn = (tokenResp as unknown as { expires_in?: number }).expires_in ?? 3600;
            const expiresAt = Date.now() + expiresIn * 1000 - 60_000;

            let email = "";
            let name = "";
            let picture = "";
            try {
              const info = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                headers: { Authorization: `Bearer ${token}` },
              }).then((r) => r.json());
              email = info.email ?? "";
              name = info.name ?? "";
              picture = info.picture ?? "";
            } catch { /* non-fatal */ }

            const s: CalendarSession = {
              connected: true,
              userEmail: email,
              userName: name,
              userPicture: picture,
              accessToken: token,
              expiresAt,
            };
            saveCalendarSession(s);
            setSession(s);
            setStatus("connected");
            resolve();
          },
          (err) => {
            const msg = formatGoogleError(err);
            setError(msg);
            setStatus("error");
            reject(new Error(msg));
          },
        );
        tc.requestAccessToken({ prompt: "consent" });
      });
    } catch (err) {
      // Only overwrite if no error was already set by the onError callback
      if (!error) setError(formatGoogleError(err));
      setStatus("error");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Disconnect ──────────────────────────────────────────────
  const disconnect = useCallback(() => {
    clearCalendarSession();
    setSession(null);
    setStatus("idle");
    setLastSyncResult(null);
    setError("");
    setTokenExpired(false);
    setSyncProgress(null);
    if (window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(session?.accessToken ?? "", () => {});
    }
  }, [session]);

  // ─── Single task sync ────────────────────────────────────────
  const syncTask = useCallback(async (task: Task) => {
    const result = await createCalendarEvent(task);
    refreshLogs();
    return result;
  }, [refreshLogs]);

  const resyncTask = useCallback(async (task: Task) => {
    if (!task.calendarEventId) {
      await createCalendarEvent(task);
    } else {
      await updateCalendarEvent(task, task.calendarEventId);
    }
    refreshLogs();
  }, [refreshLogs]);

  const removeTaskEvent = useCallback(async (task: Task) => {
    if (!task.calendarEventId) return;
    await deleteCalendarEvent(task.calendarEventId, task.id, task.title);
    refreshLogs();
  }, [refreshLogs]);

  const runTestSync = useCallback(async (): Promise<TestSyncResult> => {
    const result = await testCalendarSync();
    refreshLogs();
    return result;
  }, [refreshLogs]);

  // ─── Bulk sync with timeout + progress ──────────────────────
  const syncAllTasks = useCallback(async (
    tasks: Task[],
    onSynced: (id: string, eventId: string, ok: boolean) => Promise<void>,
  ) => {
    // Guard: check token is still valid
    if (!session || !isTokenValid(session)) {
      clearCalendarSession();
      setSession(null);
      setStatus("idle");
      setTokenExpired(true);
      setError("Tu sesión de Google expiró. Reconectá el calendario para sincronizar.");
      throw new Error("token_expired");
    }

    setSyncing(true);
    setSyncProgress({ done: 0, total: 0 });
    setError("");

    // Race the bulk sync against a hard timeout
    let timeoutId: ReturnType<typeof setTimeout>;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() =>
        reject(new Error(`La sincronización tardó demasiado (${BULK_SYNC_TIMEOUT / 1000}s). Verificá tu conexión e intentá de nuevo.`)),
        BULK_SYNC_TIMEOUT
      );
    });

    try {
      const syncPromise = bulkSyncTasks(
        tasks,
        onSynced,
        (done, total) => setSyncProgress({ done, total }),
      );

      const result = await Promise.race([syncPromise, timeoutPromise]);
      clearTimeout(timeoutId!);

      setLastSyncResult(result);
      refreshLogs();

      // Surface errors if any tasks failed
      if (result.failed > 0) {
        const sample = result.errors[0]?.slice(0, 100) ?? "error desconocido";
        setError(`${result.failed} tarea(s) fallaron: ${sample}`);
      }

      return result;
    } catch (err) {
      clearTimeout(timeoutId!);
      const msg = String(err).replace(/^Error: /, "");
      setError(msg);

      // If it looks like an auth error, clear session
      if (msg.toLowerCase().includes("401") || msg.toLowerCase().includes("token") || msg.toLowerCase().includes("expired")) {
        clearCalendarSession();
        setSession(null);
        setStatus("idle");
        setTokenExpired(true);
      }

      throw err;
    } finally {
      setSyncing(false);
      setSyncProgress(null);
    }
  }, [session, refreshLogs]);

  return {
    status, session, syncLogs, syncing, syncProgress, lastSyncResult, tokenExpired,
    connect, disconnect, syncTask, resyncTask, removeTaskEvent, syncAllTasks,
    runTestSync, refreshLogs, error,
  };
}
