import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "antd";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { DeskModal } from "./DeskModal";
import {
  preferencesKey,
  sessionKey,
  savePreferences,
  saveSession,
  type Session,
} from "./data";

export function RestartDemo({
  clearFiles,
  cancel,
  done,
}: {
  clearFiles: () => Promise<void>;
  cancel: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState(false);
  return (
    <DeskModal
      icon={RotateCcw}
      title="Restart demo?"
      okText="Restart demo"
      okButtonProps={{ danger: true, loading: busy }}
      cancelButtonProps={{ disabled: busy }}
      onCancel={() => {
        if (!busy) cancel();
      }}
      onOk={async () => {
        setBusy(true);
        try {
          await clearFiles();
          localStorage.removeItem(preferencesKey);
          localStorage.removeItem(sessionKey);
          done();
        } catch {
          setBusy(false);
          fail(true);
        }
      }}
    >
      <p>
        This clears your decision history, uploaded files, comments, drafts,
        tags and payment edits. It also resets your settings and work timer. You
        can’t undo this action.
      </p>
      {error && (
        <p role="alert">
          Couldn’t clear local data. Check browser storage and try again.
        </p>
      )}
    </DeskModal>
  );
}

export function RecoveryScreen({ reset }: { reset?: () => void }) {
  const [confirm, ask] = useState(false);
  const [blocked, fail] = useState(false);
  return (
    <main className="session-end">
      <h1>Couldn’t open the saved shift</h1>
      <p role="alert">
        Your saved data hasn’t been replaced. Check browser storage and try
        again.
      </p>
      <Button type="primary" onClick={() => location.reload()}>
        Try again
      </Button>
      {reset && (
        <Button type="text" danger onClick={() => ask(true)}>
          Start a new shift
        </Button>
      )}
      {confirm && reset && (
        <DeskModal
          icon={AlertTriangle}
          title="Replace saved shift?"
          okText="Replace shift"
          okButtonProps={{ danger: true }}
          onCancel={() => ask(false)}
          onOk={() => {
            try {
              reset();
            } catch {
              fail(true);
            }
          }}
        >
          This will replace the queue, comments and decision history in this
          browser. You won’t be able to undo this.
          {blocked && <p role="alert">Check browser storage and try again.</p>}
        </DeskModal>
      )}
    </main>
  );
}

// Mounted only by the tab holding the Web Lock. Retry writes the latest snapshot
// directly, without replaying a decision or generating another event.
export function useSessionStorage(session: Session) {
  const typingExternal = useRef(false);
  const pending = useRef<Session | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const [unsaved, markUnsaved] = useState(false);
  const [settingsError, markSettingsError] = useState(false);
  const flush = useCallback(() => {
    typingExternal.current = false;
    clearTimeout(timer.current);
    const snapshot = pending.current;
    if (!snapshot) return;
    try {
      saveSession(snapshot);
      pending.current = undefined;
      markUnsaved(false);
    } catch {
      markUnsaved(true);
    }
  }, []);
  const persistSettings = useCallback(() => {
    try {
      savePreferences({
        dark: session.dark,
        confirmDecision: session.confirmDecision,
      });
      markSettingsError(false);
    } catch {
      markSettingsError(true);
    }
  }, [session.dark, session.confirmDecision]);
  useLayoutEffect(() => {
    if (session.access === "working") persistSettings();
  }, [persistSettings, session.access]);
  useLayoutEffect(() => {
    if (session.access !== "working") return;
    pending.current = session;
    if (!typingExternal.current) return flush();
    typingExternal.current = false;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 200);
  }, [session, flush]);
  useEffect(() => {
    const hidden = () => {
      if (document.hidden) flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hidden);
      flush();
    };
  }, [flush]);
  useEffect(() => {
    if (!unsaved) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
  const warning = (unsaved || settingsError) && (
    <div className="save-warning">
      <span role="alert">
        {unsaved
          ? "Shift not saved. Free up browser storage and retry before leaving."
          : "Settings not saved. Your shift is saved."}
      </span>
      <Button size="small" onClick={unsaved ? flush : persistSettings}>
        Retry save
      </Button>
    </div>
  );
  return { typingExternal, flush, unsaved, warning };
}
