import { useSessionUploads } from "./useAttachments";
import { ClientDocuments, type DocumentReview } from "./ClientDocuments";
import DecisionDialog from "./DecisionDialog";
import { CorrectionDialog } from "./CorrectionDialog";
import { DepositChart } from "./DepositChart";
import { Comments, type ComposerDraft } from "./Comments";
import type { HistoryRow } from "./DeskPanel";
import { DeskModal } from "./DeskModal";
import ShiftHandoff, { type HandoffDraft } from "./ShiftHandoff";
import {
  Button,
  Card,
  Drawer,
  ConfigProvider,
  Input,
  Spin,
  Tooltip,
  theme as antTheme,
} from "antd";
import {
  HeaderChecks,
  ReferenceMatches,
  ClientActions,
  DeskTools,
  ShiftSettings,
  exportQueue,
  type Tool,
} from "./DeskTools";
import { DecisionHistory } from "./Decisions";
import { DeferredButton, DeferredList, ReturnContext } from "./DeferredQueue";
import { TimerDisplay, WorkTime } from "./Timers";
import { ShiftStart, useShiftTime } from "./shift";
import type { DeskView } from "./LiveDesk";
import { trackChanges } from "./events";
import { theme } from "./theme";
import {
  ProviderSelect,
  CopyText,
  AmountField,
  TagSelect,
  defaultTags,
} from "./ReviewFields";
import {
  useMemo,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import { lazyPanel } from "./LazyPanel";
import {
  RecoveryScreen,
  RestartDemo,
  useSessionStorage,
} from "./SessionStorage";
import { ShiftEntry, ShiftOverview } from "./ShiftEntry";
import { LeaveShift } from "./LeaveShift";
import {
  Check,
  History,
  ArrowRight,
  CalendarDays,
  UserRound,
  SlidersHorizontal,
  Pause,
  Play,
  Menu,
  MessageSquare,
  Pencil,
  Search,
  SkipForward,
  Layers,
  X,
} from "lucide-react";

import {
  deferredRequests,
  editRequest,
  saveCorrection,
  recordDecision,
  reviewPayment,
  advanceQueue,
  beginWork,
  returnWithHistory,
  setIntake,
  receiveNext,
  receivedAt,
  logEvent,
  needsUploadReview,
  operatorName,
  sendHandoff,
  acceptHandoff,
  recallHandoff,
  type EventGroup,
  undoDecision,
  type Deferral,
  requestDetails,
  paymentMethod,
  catalog,
  incoming,
  unopened,
  leaveWork,
  saveSession,
  type ExitAction,
  type DecisionInput,
  shiftTotals,
  latestReturn,
  type Outcome,
  type PaymentEdit,
  readSession,
  sessionKey,
  preferencesKey,
  money,
  type Session,
  type Note,
} from "./data";
import "./index.css";
import "./workstation.css";

const LiveDesk = lazyPanel(() => import("./LiveDesk"));
const DeskPanel = lazyPanel(async () => ({
  default: (await import("./DeskPanel")).DeskPanel,
}));
const HistoryDetails = lazyPanel(async () => ({
  default: (await import("./DeskPanel")).HistoryDetails,
}));

type UndoAction =
  | {
      kind: "comment";
      depositId: string;
      note: Note;
      following: Note[];
    }
  | {
      kind: "decision";
      depositId: string;
      outcome: Outcome;
    };

function DetailsList({
  rows,
}: {
  rows: [string, string, boolean?, boolean?][];
}) {
  return (
    <dl className="details">
      {rows.map(([label, value, copyable, warning]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className={warning ? "review-warning" : undefined}>
            {copyable ? <CopyText value={value} /> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function App({ writable }: { writable: boolean }) {
  const [s, set] = useState(() => readSession(writable));
  const [overviewOperator, showOverview] = useState<string>();
  const commit = useCallback((action: React.SetStateAction<Session>) => {
    set((prev) => {
      if (!prev) return prev;
      return typeof action === "function" ? action(prev) : action;
    });
  }, []);
  useEffect(() => {
    if (writable) return;
    const sync = (event: StorageEvent) => {
      if (
        event.key === sessionKey ||
        event.key === preferencesKey ||
        event.key === null
      )
        set(readSession(false));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [writable]);
  // Mount Ant's motion provider up front. Inserting it later remounts the desk
  // and discards open dialogs when the system preference changes.
  const [motion, setMotion] = useState(false);
  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMotion(!media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const theme = s?.dark ? "dark" : "light";
    if (root.dataset.theme === theme) return;
    const switching = !!root.dataset.theme;
    if (switching) root.setAttribute("data-switching-theme", "");
    root.dataset.theme = theme;
    if (!switching) return;
    // Apply the new palette to Ant portals and the desk in the same frame.
    void root.offsetWidth;
    const frame = requestAnimationFrame(() =>
      root.removeAttribute("data-switching-theme"),
    );
    return () => {
      cancelAnimationFrame(frame);
      root.removeAttribute("data-switching-theme");
    };
  }, [s?.dark]);
  if (!s)
    return (
      <RecoveryScreen
        reset={
          writable
            ? () => {
                localStorage.removeItem(sessionKey);
                set(unopened());
              }
            : undefined
        }
      />
    );
  return (
    <ConfigProvider
      wave={{ disabled: !motion }}
      variant="filled"
      theme={
        s.dark
          ? {
              algorithm: antTheme.darkAlgorithm,
              token: {
                motion,
                fontFamily: theme.token?.fontFamily,
                colorPrimary: "#b8cddd",
                colorError: "#ff8293",
                colorSuccess: "#43d5bb",
                colorLink: "#b8cddd",
                colorLinkHover: "#e5eef5",
                colorFillTertiary: "#2d2e2b",
                colorBgContainer: "#20211f",
                colorBgElevated: "#292a27",
                colorText: "#f0efeb",
                colorTextSecondary: "#b9b9b2",
                colorBorder: "#53544d",
                borderRadius: 6,
                controlHeight: 36,
                controlHeightLG: 44,
              },
              components: {
                Button: theme.components?.Button,
                Select: { optionHeight: 42 },
              },
            }
          : { ...theme, token: { ...theme.token, motion } }
      }
    >
      <ShiftStart.Provider value={s.startedAt}>
        {!writable ? (
          <ReadOnly session={s} />
        ) : s.access === "working" || overviewOperator ? (
          <>
            <Workstation
              key={s.access + ":" + (s.handoffs?.length ?? 0)}
              s={s}
              overview={!!overviewOperator}
              set={commit}
              exit={(next) => {
                showOverview(
                  next.endedAt === undefined ? undefined : operatorName(next),
                );
                set(next);
              }}
            />
            {overviewOperator && (
              <ShiftOverview
                s={s}
                operator={overviewOperator}
                close={() => showOverview(undefined)}
                open={(next) => {
                  showOverview(undefined);
                  set(next);
                }}
              />
            )}
          </>
        ) : (
          <ShiftEntry
            session={s}
            theme={() => set({ ...s, dark: !s.dark })}
            enter={(operator) => {
              const now = Date.now();
              if (s.access === "new") {
                set({ ...s, startedAt: now, pausedAt: now });
              } else if (s.endedAt !== undefined) {
                set(advanceQueue(s, now));
              } else {
                set(beginWork(s, operator, "Queue order", false, now));
              }
              if (!s.pendingHandoff) showOverview(operator);
            }}
          />
        )}
      </ShiftStart.Provider>
    </ConfigProvider>
  );
}

function ReadOnly({ session }: { session: Session }) {
  const [view, navigate] = useState<DeskView>();
  const [history, showHistory] = useState(false);
  if (session.access !== "working")
    return (
      <main className="session-end">
        <h1>Operator workspace</h1>
        <p>
          {navigator.locks
            ? "Close the other tab and refresh here to sign in."
            : "Open this desk on HTTPS or localhost in a browser with Web Locks."}
        </p>
        <Button type="primary" onClick={() => location.reload()}>
          Refresh
        </Button>
      </main>
    );
  return (
    <div className="session-end">
      <h1>Read-only queue</h1>
      {session.pendingHandoff && (
        <p>Awaiting acceptance by {session.pendingHandoff.to}</p>
      )}
      {view && (
        <LiveDesk
          dismiss={() => navigate(undefined)}
          session={session}
          view={view}
          navigate={navigate}
        />
      )}
      <Button
        className="read-only-events"
        onClick={() => navigate({ mode: "events" })}
      >
        Event history
      </Button>
      <p role="status">
        {navigator.locks
          ? "Close the other working tab, then refresh here to continue."
          : "Open this desk on HTTPS or localhost in a browser with Web Locks to make changes."}
      </p>
      <p>
        Active {session.queue.length} · Skipped{" "}
        {deferredRequests(session).length}
      </p>
      <Button onClick={() => showHistory(true)}>Decision history</Button>
      <Button type="primary" onClick={() => location.reload()}>
        Refresh
      </Button>
      {history && (
        <DecisionHistory session={session} close={() => showHistory(false)} />
      )}
    </div>
  );
}

function Workstation({
  s,
  overview,
  set: commit,
  exit,
}: {
  s: Session;
  overview: boolean;
  set: React.Dispatch<React.SetStateAction<Session>>;
  exit: (next: Session) => void;
}) {
  const [leaving, askExit] = useState<ExitAction>();
  const [drafts] = useState(() => new Map<string, ComposerDraft>());
  // Like comment drafts, edits belong to this operator's workstation only.
  const [jiraEdits] = useState(() => new Map<string, string>());
  const [handoff, showHandoff] = useState<"prepare" | "history">();
  const [preparation, keepPreparation] = useState<HandoffDraft>();
  const previous = s.handoffs?.at(-1);
  const currentOperator = operatorName(s);
  const set = useCallback(
    (action: React.SetStateAction<Session>) => {
      const now = Date.now();
      commit((prev) =>
        trackChanges(
          prev,
          typeof action === "function" ? action(prev) : action,
          now,
        ),
      );
    },
    [commit],
  );
  const [view, navigate] = useState<DeskView>();
  const record = useCallback(
    (
      id: string,
      group: EventGroup,
      title: string,
      detail?: string,
      attachmentId?: string,
    ) => {
      const at = Date.now();
      commit((prev) =>
        logEvent(prev, {
          at,
          id,
          group,
          title,
          detail,
          attachmentId,
          actor: currentOperator,
        }),
      );
    },
    [commit, currentOperator],
  );
  const shiftTime = useShiftTime();
  const [restartOpen, showRestart] = useState(false);
  const [previewAmount, preview] = useState<number | null>();
  const lastControl = useRef<HTMLElement | null>(null);
  const [panel, setPanel] = useState<"menu" | "requests" | null>(null);
  const [tool, showTool] = useState<Tool>();
  const [history, showHistory] = useState<HistoryRow>();
  const [receipt, showReceipt] = useState(false);
  const [decision, confirm] = useState<Outcome>();
  const [correctionDialog, showCorrection] = useState<"edit" | "reset">();
  const [decisionsOpen, showDecisions] = useState(false);
  const [deferredOpen, showDeferred] = useState(false);
  const [invalidId, setInvalid] = useState<string>();
  const [revision, reset] = useState(0);
  const { typingExternal, flush, unsaved, warning } = useSessionStorage(s);
  const [status, announce] = useState<{ text: string; error?: boolean }>();
  const notice = useMemo(
    () => ({
      success: (text: string) => announce({ text }),
      error: (text: string) => announce({ text, error: true }),
    }),
    [],
  );
  useEffect(() => {
    if (!status || status.error) return;
    const timeout = window.setTimeout(() => announce(undefined), 3500);
    return () => clearTimeout(timeout);
  }, [status]);
  function update(patch: Partial<Session>) {
    set((prev) => {
      if (!patch.queue) return { ...prev, ...patch };
      // A timer may have appended a request since the picker rendered.
      const selected = patch.queue.filter((id) => prev.queue.includes(id));
      return {
        ...prev,
        ...patch,
        queue: [
          ...selected,
          ...prev.queue.filter((id) => !selected.includes(id)),
        ],
      };
    });
  }
  function openTool(next: Tool) {
    setPanel(null);
    showTool(next);
  }
  const [width, setWidth] = useState(window.innerWidth);
  const compact = width >= 640 && width < 1360;
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [focusComment, setFocusComment] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const sideWidth = width < 1360 || collapsed ? 0 : width < 1500 ? 272 : 312;
  useEffect(() => {
    if (!compact) setCommentsOpen(false);
  }, [compact]);
  const d = s.pendingHandoff
    ? undefined
    : catalog.find((item) => item.id === s.queue[0]);
  const transferred =
    !s.period && previous?.items.find((item) => item.id === d?.id);

  const [loaded, setLoaded] = useState<string>();
  const working = s.access === "working";
  const loading = working && !!d && d.id !== loaded;
  useEffect(() => {
    if (!working || !d) {
      setLoaded(undefined);
      return;
    }
    setLoaded(undefined);
    const handle = window.setTimeout(() => {
      setLoaded(d.id);
      const at = Date.now();
      commit((prev) => {
        const last = prev.events.at(-1);
        if (
          prev.queue[0] !== d.id ||
          (last?.id === d.id && last.title === "Request opened")
        )
          return prev;
        return logEvent(prev, {
          at,
          id: d.id,
          group: "Review",
          title: "Request opened",
          actor: currentOperator,
        });
      });
    }, 420);
    return () => window.clearTimeout(handle);
  }, [d, commit, s.startedAt, currentOperator, working]);
  const uploads = useSessionUploads(
    s.startedAt,
    d?.id,
    notice,
    (id, title, detail, attachmentId) =>
      record(id, "Documents", title, detail, attachmentId),
  );
  const [documentReview, setDocumentReview] = useState<DocumentReview>();
  const documents =
    documentReview?.key === uploads.key ? documentReview : undefined;
  const processing = uploads.busy || !documents || documents.busy;
  const attachment =
    documents && !documents.unavailable
      ? documents.snapshot.files.find(
          (file) => file.id === documents.snapshot.selected,
        )
      : undefined;
  const deferred = deferredRequests(s);
  const nextReturn = deferred[0]?.returnAt;
  const intakeAt = !restartOpen ? s.nextArrival : undefined;
  const lastCount = useRef(s.arrivals.length);
  useEffect(() => {
    const count = s.arrivals.length - lastCount.current;
    lastCount.current = s.arrivals.length;
    if (count > 0)
      notice.success(
        count === 1
          ? incoming[s.arrivals.length - 1].id + " added to the queue"
          : count + " new requests added",
      );
  }, [s.arrivals, notice]);
  useEffect(() => {
    if (!nextReturn) showDeferred(false);
    if (!nextReturn && !intakeAt) return;
    const deadline = Math.min(
      nextReturn ? Date.parse(nextReturn) : Infinity,
      intakeAt ?? Infinity,
    );
    let timer: number;
    function checkQueue() {
      window.clearTimeout(timer);
      const now = Date.now();
      const remaining = deadline - now;
      if (remaining > 0) {
        timer = window.setTimeout(checkQueue, Math.min(remaining, 60000));
      } else {
        set((prev) =>
          intakeAt ? advanceQueue(prev, now) : returnWithHistory(prev, now),
        );
      }
    }
    checkQueue();
    document.addEventListener("visibilitychange", checkQueue);
    window.addEventListener("pageshow", checkQueue);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkQueue);
      window.removeEventListener("pageshow", checkQueue);
    };
  }, [nextReturn, intakeAt, set]);
  function bringBack(item: Deferral) {
    const now = Date.now();
    set((prev) => returnWithHistory(prev, now, item));
    notice.success(item.id + " returned to the queue");
  }
  const [undoStack, setUndoStack] = useState<UndoAction[]>([]);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const latest = undoStack.at(-1);
  const overlay = !!(
    overview ||
    leaving ||
    handoff ||
    s.pendingHandoff ||
    view ||
    loading ||
    restartOpen ||
    commentsOpen ||
    panel ||
    tool ||
    history ||
    receipt ||
    decision ||
    correctionDialog ||
    decisionsOpen ||
    deferredOpen ||
    s.paused
  );
  useEffect(() => {
    if (overlay) return;
    if (document.activeElement === document.body && lastControl.current) {
      const target = lastControl.current.isConnected
        ? lastControl.current
        : document.querySelector<HTMLElement>(".request-title .copy-text");
      target?.focus({ preventScroll: true });
    }
    function searchShortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (d) openTool("Search requests");
        else showDecisions(true);
      }
    }
    window.addEventListener("keydown", searchShortcut);
    return () => window.removeEventListener("keydown", searchShortcut);
  }, [overlay, d]);
  useEffect(() => {
    setInvalid(undefined);
    preview(undefined);
  }, [d?.id]);
  useLayoutEffect(() => {
    // Applying an amount replaces the input and removes the triggering button.
    if (revision) document.getElementById("deposit-amount")?.focus();
  }, [revision]);
  useEffect(() => {
    if (!latest || hovering || focused || overlay) return;
    const timer = window.setTimeout(() => setUndoStack([]), 8000);
    return () => window.clearTimeout(timer);
  }, [latest, hovering, focused, overlay]);

  function undoLastAction() {
    const restoreTime = Date.now();
    if (!latest) return;
    const { depositId } = latest;
    set((prev) => {
      if (latest.kind === "decision") {
        return undoDecision(prev, depositId);
      }
      const { note, following } = latest;
      const notes = [...prev.notes[depositId]];
      // New comments are prepended. Anchor the restored item to its next sibling.
      const index = notes.findIndex((item) =>
        following.some((next) =>
          next.id ? next.id === item.id : next.at === item.at,
        ),
      );
      notes.splice(index === -1 ? notes.length : index, 0, note);
      return logEvent(
        { ...prev, notes: { ...prev.notes, [depositId]: notes } },
        {
          at: restoreTime,
          actor: currentOperator,
          id: depositId,
          group: "Comments",
          title: "Comment restored",
          noteId: note.id,
        },
      );
    });
    setUndoStack((items) => items.slice(0, -1));
    if (undoStack.length === 1) {
      setHovering(false);
      setFocused(false);
    }
  }
  useEffect(() => {
    if (!latest || overlay) return;
    function shortcut(event: KeyboardEvent) {
      if (
        event.ctrlKey &&
        event.altKey &&
        event.code === "KeyZ" &&
        !event.shiftKey &&
        !event.metaKey &&
        !event.repeat &&
        !event.isComposing &&
        !(
          event.target instanceof Element &&
          event.target.closest("input,textarea,[contenteditable=true]")
        ) &&
        !event.defaultPrevented &&
        !document.querySelector(".ant-popover:not(.ant-popover-hidden)")
      ) {
        event.preventDefault();
        undoLastAction();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [latest, overlay, undoStack.length]);
  const message = !unsaved && status && !status.error && status.text;
  const feedback = (
    <div className={warning || status || latest ? "desk-feedback" : "sr-only"}>
      {warning}
      <div role="status" className={message ? "desk-status" : "sr-only"}>
        {message}
      </div>
      {status?.error && (
        <div className="save-warning">
          <span role="alert">{status.text}</span>
          <Button size="small" onClick={() => announce(undefined)}>
            Dismiss message
          </Button>
        </div>
      )}
      {latest && (
        <div
          className="undo-snackbar"
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        >
          <span role="status">
            {unsaved
              ? "Unsaved change"
              : latest.kind === "comment"
                ? "Comment deleted"
                : latest.outcome}{" "}
            · {latest.depositId}
          </span>
          {latest.kind === "decision" && (
            <Button
              size="small"
              type="text"
              onClick={() => showDecisions(true)}
            >
              View decision
            </Button>
          )}
          <Button
            size="small"
            type="text"
            aria-keyshortcuts="Control+Alt+z"
            title="Undo (Ctrl+Alt+Z)"
            onClick={undoLastAction}
          >
            Undo <kbd aria-hidden="true">Ctrl+Alt+Z</kbd>
          </Button>
        </div>
      )}
    </div>
  );
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const decisionHistory = decisionsOpen && (
    <DecisionHistory
      session={s}
      undo={
        latest?.kind === "decision" &&
        latest.depositId === s.decisions.at(-1)?.id
          ? () => {
              showDecisions(false);
              undoLastAction();
            }
          : undefined
      }
      autoFocus={!d}
      close={() => showDecisions(false)}
    />
  );
  const livePanel = view && (
    <LiveDesk
      dismiss={() => navigate(undefined)}
      view={view}
      navigate={navigate}
      session={s}
      receive={() => {
        const now = Date.now();
        set((prev) => receiveNext(prev, now));
      }}
      toggle={(enabled) => {
        const now = Date.now();
        set((prev) => setIntake(prev, enabled, now));
      }}
      openRequest={(id) => {
        set((prev) =>
          prev.queue.includes(id)
            ? {
                ...prev,
                queue: [id, ...prev.queue.filter((key) => key !== id)],
              }
            : prev,
        );
        navigate(undefined);
      }}
      returnEarly={bringBack}
    />
  );
  const exitDialog = leaving && (
    <LeaveShift
      s={s}
      action={leaving}
      drafts={drafts}
      jiraEdits={jiraEdits}
      hasNote={
        !!preparation &&
        !!(preparation.note || Object.values(preparation.steps).some(Boolean))
      }
      blocked={
        unsaved
          ? "Cancel and retry saving the shift before leaving."
          : uploads.savingFiles
            ? "Wait for uploads to finish."
            : d && invalidId === d.id
              ? "Cancel and correct the amount before leaving."
              : undefined
      }
      close={() => askExit(undefined)}
      leave={() => {
        flush();
        const next = leaveWork(s, leaving, Date.now());
        saveSession(next);
        exit(next);
      }}
    />
  );
  const exitButtons = (
    <>
      <Button onClick={() => askExit("End shift")}>End shift</Button>
      <Button onClick={() => askExit("Sign out")}>Sign out</Button>
    </>
  );
  const pauseDialog = s.paused && working && !leaving && (
    <DeskModal
      icon={Pause}
      title="Work paused"
      closable={false}
      keyboard={false}
    >
      <div className="tool-content pause-info">
        <p>
          {unsaved ? "Your shift has unsaved changes." : "Your queue is saved."}{" "}
          Pending time continues while you’re away.
        </p>
        <WorkTime session={s} />
        <TimerDisplay label="Break" start={s.pausedAt ?? s.startedAt} />
        <Button
          type="primary"
          icon={<Play size={16} />}
          onClick={() => {
            const now = Date.now();
            update({
              paused: false,
              pausedMs: s.pausedMs + Math.max(0, now - (s.pausedAt ?? now)),
              pausedAt: undefined,
              activitySince:
                s.activitySince + Math.max(0, now - (s.pausedAt ?? now)),
            });
          }}
        >
          Resume work
        </Button>
        {exitButtons}
      </div>
    </DeskModal>
  );
  const blocked = unsaved
    ? "Retry saving the shift before handing over."
    : uploads.savingFiles || (d && processing)
      ? "Wait for documents to finish processing."
      : d && invalidId === d.id
        ? "Correct the amount before handing over."
        : undefined;
  const mode = s.pendingHandoff ? "receive" : handoff;
  const handoffPanel = mode && (
    <ShiftHandoff
      mode={mode}
      session={s}
      blocked={blocked}
      warning={warning}
      drafts={drafts}
      jiraEdits={jiraEdits}
      preparation={preparation}
      keep={keepPreparation}
      signOut={() => askExit("Sign out")}
      close={() => showHandoff(undefined)}
      send={(to, note, steps) => {
        if (blocked) return;
        const now = Date.now();
        set((prev) => sendHandoff(prev, to, note, steps, now));
        keepPreparation(undefined);
        showHandoff(undefined);
        drafts.clear();
        jiraEdits.clear();
        setUndoStack([]);
        announce(undefined);
      }}
      accept={() => {
        if (unsaved) return;
        const now = Date.now();
        set((prev) => acceptHandoff(prev, now));
      }}
      recall={() => {
        const now = Date.now();
        set((prev) => recallHandoff(prev, now));
        notice.success("Handoff recalled · Work resumed");
      }}
    />
  );
  if (s.pendingHandoff)
    return (
      <>
        {handoffPanel}
        {exitDialog}
      </>
    );
  if (!d) {
    const remaining = incoming.length - s.arrivals.length;
    const { approved, declined, total } = shiftTotals(s);
    return (
      <>
        {handoffPanel}
        {exitDialog}
        <div className="session-end" inert={overview}>
          {livePanel}
          {pauseDialog}
          {tool === "Settings" && (
            <DeskModal
              title="Settings"
              icon={SlidersHorizontal}
              onCancel={() => showTool(undefined)}
            >
              <ShiftSettings session={s} update={update} />
            </DeskModal>
          )}
          <section className="shift-summary" aria-label="Shift summary">
            <div className="shift-heading">
              <h1>Shift summary · {currentOperator}</h1>
              <WorkTime session={s} />
            </div>
            <dl>
              <div>
                <dt>Approved</dt>
                <dd>{approved}</dd>
              </div>
              <div>
                <dt>Approved amount</dt>
                <dd>{money(total)} USD</dd>
              </div>
              <div>
                <dt>Declined</dt>
                <dd>{declined}</dd>
              </div>
              <div>
                <dt>Skipped</dt>
                <dd>{deferred.length}</dd>
              </div>
            </dl>
            <div className="shift-actions">
              <Button
                icon={<Layers size={16} />}
                onClick={() => navigate({ mode: "queue" })}
              >
                Live queue
              </Button>
              <Button
                icon={<History size={16} />}
                onClick={() => showDecisions(true)}
                title="Search decisions (Ctrl+K)"
              >
                Decision history
              </Button>
              <Button type="primary" onClick={() => exportQueue(s)}>
                Export CSV
              </Button>
              <Button
                onClick={() => update({ paused: true, pausedAt: Date.now() })}
              >
                Stop work
              </Button>
              <Button onClick={() => showTool("Settings")}>Settings</Button>
              {exitButtons}
              {previous && (
                <Button onClick={() => showHandoff("history")}>
                  Handoff history
                </Button>
              )}
              {!!deferred.length && (
                <Button onClick={() => showHandoff("prepare")}>
                  Hand over shift
                </Button>
              )}
            </div>
          </section>

          {deferred.length ? (
            <>
              <p role="status">Waiting for skipped deposits</p>
              <DeferredList items={deferred} bringBack={bringBack} />
            </>
          ) : (
            <p role="status">
              {s.nextArrival
                ? "Queue clear · Next arrival at " +
                  shiftTime(s.nextArrival, true).slice(-8)
                : remaining > 0
                  ? "No active requests"
                  : "All deposits have been processed."}
            </p>
          )}
          {!s.nextArrival && remaining > 0 && (
            <>
              <p>Automatic arrivals paused · {remaining} remaining</p>
              <Button
                onClick={() => {
                  const now = Date.now();
                  set((prev) => receiveNext(prev, now));
                }}
              >
                Receive next
              </Button>
            </>
          )}
          {feedback}
          {decisionHistory}
          {!deferred.length && (
            <>
              <Button
                type="text"
                size="large"
                onClick={() => showRestart(true)}
              >
                Restart demo
              </Button>
              <small>Restarting clears this session’s data and settings.</small>
              {restartOpen && (
                <RestartDemo
                  clearFiles={uploads.reset}
                  cancel={() => showRestart(false)}
                  done={() => exit(unopened())}
                />
              )}
            </>
          )}
        </div>
      </>
    );
  }
  const noteCount = (s.notes[d.id] ?? d.comments).length;
  const comments = (
    <Comments
      currentOperator={currentOperator}
      focusRequested={focusComment}
      onFocused={() => setFocusComment(false)}
      inDrawer={compact}
      collapse={width >= 1360 ? () => setCollapsed(true) : undefined}
      depositId={d.id}
      drafts={drafts}
      key={d.id}
      notes={s.notes[d.id] ?? d.comments}
      remove={(index) => {
        const notes = s.notes[d.id] ?? d.comments;
        setUndoStack((items) => [
          ...items,
          {
            kind: "comment",
            depositId: d.id,
            note: notes[index],
            following: notes.slice(index + 1),
          },
        ]);
        set((prev) => ({
          ...prev,
          notes: {
            ...prev.notes,
            [d.id]: notes.filter((_, i) => i !== index),
          },
        }));
      }}
      change={(notes) =>
        set((prev) => ({
          ...prev,
          notes: { ...prev.notes, [d.id]: notes },
        }))
      }
    />
  );
  const current = d;
  const details = requestDetails(s, current);
  const displayedDetails = {
    ...details,
    amount: previewAmount ?? details.amount,
  };
  const review = reviewPayment(current, displayedDetails, s);
  const requested = details.requestedAmount ?? current.amount;
  const mismatch = previewAmount !== null && review.amountWarning;
  const canResetAmount =
    previewAmount === null || displayedDetails.amount !== requested;
  const canExplain =
    previewAmount !== null && displayedDetails.amount !== requested;
  const explanation =
    displayedDetails.amount === details.amount &&
    (details.correction?.reason || details.correction?.comment);
  const corrected =
    requested !== current.amount && previewAmount !== null && !mismatch;
  function applyAmount(amount: number, message: string) {
    edit({ amount });
    reset((v) => v + 1);
    preview(undefined);
    setInvalid(undefined);
    notice.success(message);
  }
  function resetAmount() {
    showCorrection(undefined);
    applyAmount(requested, "Amount restored");
  }
  function edit(patch: PaymentEdit) {
    set((prev) => editRequest(prev, current, patch));
  }
  function decide(outcome: Outcome) {
    if (invalidId === current.id) {
      document.getElementById("deposit-amount")?.focus();
      return;
    }
    if (outcome === "Approved" && processing) return;
    if (
      outcome !== "Approved" ||
      s.confirmDecision ||
      review.warnings.length ||
      attachment ||
      documents?.failed
    )
      confirm(outcome);
    else processRequest({ outcome });
  }
  function processRequest(input: DecisionInput) {
    if (input.outcome === "Approved" && processing) return;
    const now = Date.now();
    setUndoStack((items) => [
      ...items,
      { kind: "decision", depositId: current.id, outcome: input.outcome },
    ]);
    const snapshot = documents?.snapshot;
    set((prev) => recordDecision(prev, current, input, now, snapshot));
  }
  return (
    <>
      {handoffPanel}
      {livePanel}
      {loading && (
        <div role="status" className="ticket-loading">
          <Spin size="small" /> Loading {d.id}…
        </div>
      )}
      <div
        style={{
          minHeight: "100dvh",
        }}
      >
        <div
          key={d.id}
          className="fig-screen"
          aria-busy={loading}
          inert={loading || overview}
          style={
            width >= 1024
              ? { paddingRight: sideWidth ? sideWidth + 4 : 0 }
              : undefined
          }
          onFocusCapture={(e) => {
            if (!overlay) lastControl.current = e.target;
          }}
        >
          <main className="workspace">
            <div className="review-scroll">
              <header className="desk-header">
                <Button
                  type="text"
                  aria-label="Open operator menu"
                  icon={<Menu size={24} />}
                  onClick={() => setPanel("menu")}
                />
                <div className="request-title">
                  <div>
                    Deposit <CopyText value={d.id} />
                    <Button
                      className="event-trigger"
                      type="text"
                      size="small"
                      title="Event history"
                      aria-label="Event history"
                      icon={<History size={16} />}
                      onClick={() => navigate({ mode: "events", id: d.id })}
                    />
                  </div>
                  <HeaderChecks
                    review={review}
                    onInspect={(name) =>
                      record(d.id, "Review", name + " opened")
                    }
                    d={d}
                    details={displayedDetails}
                    invalidAmount={previewAmount === null}
                  />
                  <div className="timing">
                    Created: {shiftTime(receivedAt(s, d))}
                    <TimerDisplay label="Pending" start={receivedAt(s, d)} />
                  </div>
                </div>
                <Button
                  className="live-trigger"
                  type="text"
                  icon={<Layers size={18} />}
                  aria-label={"Live queue · " + s.queue.length + " active"}
                  title={"Live queue · " + s.queue.length + " active"}
                  onClick={() => navigate({ mode: "queue" })}
                >
                  {s.queue.length}
                </Button>
                {(compact || collapsed) && (
                  <Button
                    type="text"
                    className="show-comments"
                    icon={<MessageSquare size={18} />}
                    title="Open comments"
                    onClick={() =>
                      compact ? setCommentsOpen(true) : setCollapsed(false)
                    }
                  >
                    <span>
                      <span className="sr-only">Open comments </span>
                      {noteCount}
                    </span>
                  </Button>
                )}
                <Button
                  type="text"
                  title="Search requests (Ctrl+K)"
                  aria-keyshortcuts="Control+k Meta+k"
                  aria-label="Search requests"
                  icon={<Search size={23} />}
                  onClick={() => openTool("Search requests")}
                />
              </header>

              {previous && transferred && (
                <div className="handoff-context">
                  <strong>From {previous.from}</strong>
                  <span>
                    {transferred.nextStep ||
                      previous.note ||
                      "Transferred at " + shiftTime(previous.acceptedAt, true)}
                  </span>
                  <Button
                    type="link"
                    size="small"
                    onClick={() => showHandoff("history")}
                  >
                    View handoff
                  </Button>
                </div>
              )}
              <ReturnContext entry={latestReturn(s, d.id)} />
              <div className="work-area">
                <Card
                  variant="borderless"
                  className="desk-card"
                  classNames={{ body: "panel" }}
                >
                  <h2 className="panel-title">
                    <CalendarDays size={20} />
                    Deposit history
                  </h2>
                  <div className="payment-date">
                    <div>
                      <p className="caption">Payment date</p>
                      <p className="panel-value">
                        {details.date.split("-").reverse().join(".")}
                      </p>
                    </div>
                    <Button
                      type="text"
                      aria-label="Edit payment date"
                      icon={<Pencil size={20} />}
                      onClick={() => openTool("Edit payment date")}
                    />
                    <Tooltip title="Restore receipt date">
                      <Button
                        type="text"
                        aria-label="Restore receipt date"
                        icon={<History size={22} />}
                        onClick={() => {
                          edit({ date: d.paymentDate });
                          notice.success("Receipt date restored");
                        }}
                      />
                    </Tooltip>
                  </div>
                  <div className="history">
                    <p className="caption">Recent deposits</p>
                    {!d.previous.length && <p>No previous deposits</p>}
                    <div className="deposit-list">
                      {d.previous.map((entry) => (
                        <Button
                          type="text"
                          className="deposit-row"
                          key={entry.id}
                          onClick={() =>
                            showHistory({ ...entry, kind: "Deposits" })
                          }
                        >
                          <span>{entry.id}</span>
                          <span>{entry.provider}</span>
                          <span>{entry.date}</span>
                          <span>{d.trading}</span>
                          <span data-status={entry.status}>{entry.status}</span>
                          <strong>{money(entry.amount)} USD</strong>
                        </Button>
                      ))}
                    </div>
                  </div>
                  <DepositChart
                    entries={d.previous}
                    open={(entry) =>
                      showHistory({ ...entry, kind: "Deposits" })
                    }
                  />
                  <Button
                    block
                    size="large"
                    variant="filled"
                    color="default"
                    icon={<ArrowRight size={17} />}
                    iconPlacement="end"
                    onClick={() => setPanel("requests")}
                  >
                    Show all deposits
                  </Button>
                </Card>

                <Card
                  variant="borderless"
                  className="desk-card"
                  classNames={{ body: "panel" }}
                >
                  <h2 className="panel-title">
                    <UserRound size={20} />
                    Client profile
                  </h2>
                  <div>
                    <p className="panel-value">{d.client}</p>
                    <ClientActions
                      d={d}
                      session={s}
                      jiraEdits={jiraEdits}
                      update={update}
                      onInspect={(name) =>
                        record(d.id, "Review", name + " opened")
                      }
                    />
                  </div>
                  <DetailsList
                    rows={[
                      ["Account type", "Partner"],
                      ["Receipt provider", d.provider],
                      ["Payment account", d.account, true],
                      ["Receipt payer", d.referenceClient, true],
                      [
                        "Payer check",
                        review.payerMismatch ? "Names differ" : "Match",
                        false,
                        review.payerMismatch,
                      ],
                    ]}
                  />
                  <div className="client-fields">
                    <label className="caption" htmlFor="client-tags">
                      Client tags
                    </label>
                    <TagSelect
                      tags={
                        s.tags?.[d.id] ?? defaultTags(catalog.indexOf(d) % 4)
                      }
                      change={(tags) =>
                        set((prev) => ({
                          ...prev,
                          tags: { ...prev.tags, [d.id]: tags },
                        }))
                      }
                    />
                  </div>
                </Card>

                <Card
                  variant="borderless"
                  className="desk-card"
                  classNames={{ body: "panel summary" }}
                >
                  <h2 className="panel-title">
                    <SlidersHorizontal size={20} />
                    Payment details
                  </h2>
                  <div className="fields">
                    <div className="amount-field">
                      <label className="caption" htmlFor="deposit-amount">
                        Amount in USD
                      </label>
                      <AmountField
                        key={revision}
                        preview={preview}
                        amount={details.amount}
                        save={(amount) => edit({ amount })}
                        onValidity={(valid) =>
                          setInvalid(valid ? undefined : d.id)
                        }
                      />
                      <div className="supporting-text">
                        <span
                          id="amount-summary"
                          aria-live="polite"
                          className={mismatch ? "review-warning" : undefined}
                        >
                          {mismatch ||
                            (corrected
                              ? money(requested) +
                                " → " +
                                money(d.amount) +
                                " USD"
                              : "Receipt · " + money(d.amount) + " USD")}
                        </span>
                        {canResetAmount && (
                          <Button
                            type="link"
                            className="reset-amount"
                            aria-haspopup={explanation ? "dialog" : undefined}
                            onClick={() => {
                              if (explanation) showCorrection("reset");
                              else resetAmount();
                            }}
                          >
                            Reset amount
                          </Button>
                        )}
                      </div>
                      {mismatch && (
                        <Button
                          type="link"
                          className="receipt-amount"
                          onClick={() =>
                            applyAmount(d.amount, "Receipt amount applied")
                          }
                        >
                          Use receipt amount · {money(d.amount)} USD
                        </Button>
                      )}
                      {canExplain && (
                        <Button
                          type="link"
                          className="correction-link"
                          icon={
                            explanation ? (
                              <Check size={15} />
                            ) : (
                              <Pencil size={14} />
                            )
                          }
                          aria-haspopup="dialog"
                          onClick={() => showCorrection("edit")}
                        >
                          {explanation
                            ? "Edit correction details"
                            : "Add correction details"}
                        </Button>
                      )}
                    </div>
                    <ProviderSelect
                      value={details.provider}
                      change={(provider) => edit({ provider })}
                    />
                    <div>
                      <label className="caption" htmlFor="external-id">
                        External ID
                      </label>
                      <Input
                        id="external-id"
                        size="large"
                        className="desk-input"
                        aria-label="External ID"
                        value={details.external}
                        placeholder="Enter a reference"
                        allowClear
                        aria-describedby={
                          review.matches.length
                            ? "reference-matches"
                            : undefined
                        }
                        onBlur={flush}
                        onChange={(e) => {
                          typingExternal.current = true;
                          edit({ external: e.target.value });
                        }}
                      />
                      <ReferenceMatches
                        matches={review.matches}
                        onInspect={(label) =>
                          record(
                            d.id,
                            "Review",
                            "Related request opened",
                            label,
                          )
                        }
                      />
                    </div>
                  </div>
                  <DetailsList
                    rows={[
                      ["Payment method", paymentMethod(details.provider)],
                      ["Description", d.reference, true],
                      [
                        "Payment date",
                        details.date.split("-").reverse().join("."),
                      ],
                      ["Payment reference", d.receiptId, true],
                      ["Trading account", d.trading, true],
                      ["Account currency", "USD"],
                    ]}
                  />
                </Card>

                <ClientDocuments
                  uploadFailed={needsUploadReview(s, d.id)}
                  onReview={setDocumentReview}
                  session={uploads}
                  deposit={d}
                  expanded={receipt}
                  onExpand={showReceipt}
                />
              </div>
            </div>

            {feedback}
            <footer className="decision-bar">
              <div className="work-controls">
                <Button
                  size="large"
                  type="text"
                  icon={<Pause size={17} />}
                  onClick={() => update({ paused: true, pausedAt: Date.now() })}
                >
                  Stop work
                </Button>
                <WorkTime session={s} />
                {s.decisions.length > 0 && (
                  <Button
                    type="link"
                    icon={<History size={16} />}
                    onClick={() => showDecisions(true)}
                  >
                    Decision history
                  </Button>
                )}
              </div>
              <div className="skip-controls">
                {deferred.length > 0 && (
                  <DeferredButton
                    items={deferred}
                    bringBack={bringBack}
                    open={deferredOpen}
                    onOpenChange={showDeferred}
                  />
                )}
                <Button
                  size="large"
                  type="text"
                  iconPlacement="end"
                  icon={<SkipForward size={17} />}
                  onClick={() => decide("Skipped")}
                >
                  Skip
                </Button>
              </div>
              <div className="decisions">
                <Button
                  size="large"
                  color="danger"
                  variant="solid"
                  icon={<X size={20} />}
                  onClick={() => decide("Declined")}
                >
                  Decline
                </Button>
                <Button
                  size="large"
                  color="green"
                  variant="solid"
                  icon={<Check size={20} />}
                  disabled={processing}
                  onClick={() => decide("Approved")}
                >
                  Approve
                </Button>
              </div>
            </footer>
          </main>
          {compact ? (
            <Drawer
              title={`Comments · ${noteCount}`}
              open={commentsOpen}
              onClose={() => setCommentsOpen(false)}
              size={360}
              className="comments-drawer"
              destroyOnHidden
              styles={{ body: { padding: 0, position: "relative" } }}
            >
              {comments}
            </Drawer>
          ) : !collapsed || width < 1024 ? (
            comments
          ) : null}
        </div>
      </div>
      {decisionHistory}
      {exitDialog}
      {panel && (
        <DeskPanel
          leave={(action) => {
            setPanel(null);
            askExit(action);
          }}
          openHandoff={(mode) => {
            setPanel(null);
            showHandoff(mode);
          }}
          dismiss={() => setPanel(null)}
          openQueue={() => {
            setPanel(null);
            navigate({ mode: "queue" });
          }}
          mode={panel}
          deposit={d}
          session={s}
          update={update}
          openTool={openTool}
          openDecisions={() => {
            setPanel(null);
            showDecisions(true);
          }}
          close={() => setPanel(null)}
        />
      )}
      {tool && (
        <DeskTools
          writeComment={() => {
            showTool(undefined);
            setCollapsed(false);
            setCommentsOpen(compact);
            setFocusComment(true);
          }}
          tool={tool}
          d={d}
          session={s}
          jiraEdits={jiraEdits}
          update={update}
          edit={edit}
          close={() => showTool(undefined)}
        />
      )}
      {history && (
        <HistoryDetails
          dismiss={() => showHistory(undefined)}
          row={history}
          trading={d.trading}
          close={() => showHistory(undefined)}
        />
      )}
      {correctionDialog === "reset" && (
        <DeskModal
          title={`Reset amount to ${money(requested)} USD?`}
          centered
          width={440}
          aria-describedby="reset-amount-warning"
          okText="Reset amount"
          onOk={resetAmount}
          onCancel={() => showCorrection(undefined)}
        >
          <p id="reset-amount-warning">
            This clears the current correction details. Other fields stay as
            entered. You can still find the correction in Event history.
          </p>
        </DeskModal>
      )}
      {correctionDialog === "edit" && (
        <CorrectionDialog
          deposit={d}
          details={details}
          close={() => showCorrection(undefined)}
          save={(note) => {
            const at = Date.now();
            set((prev) =>
              saveCorrection(prev, current, details.amount, note, at),
            );
            showCorrection(undefined);
            notice.success("Correction details saved");
          }}
        />
      )}
      {decision && (
        <DecisionDialog
          warnings={review.warnings}
          processing={processing}
          failed={documents?.failed}
          unavailable={documents?.unavailable}
          attachment={attachment}
          page={documents?.snapshot.page}
          outcome={decision}
          deposit={d}
          details={details}
          close={() => confirm(undefined)}
          submit={(input) => {
            processRequest(input);
            confirm(undefined);
          }}
        />
      )}
      {pauseDialog}
    </>
  );
}
// Acquire before reading the session. Only the owner mounts effects that
// persist decisions, return deferred requests or change local documents.
const root = createRoot(document.getElementById("root")!);
const renderReader = () => root.render(<App writable={false} />);
if (navigator.locks) {
  void navigator.locks
    .request(sessionKey, { ifAvailable: true }, async (lock) => {
      if (!lock) return renderReader();
      root.render(<App writable />);
      await new Promise<void>((release) => {
        window.addEventListener(
          "pagehide",
          () => {
            // Unmount flushes pending input before another tab can acquire the lock.
            root.unmount();
            release();
          },
          { once: true },
        );
      });
    })
    .catch(renderReader);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
} else {
  renderReader();
}
