import { useState } from "react";
import { Button, Checkbox, Input, Select, Tag, Typography } from "antd";
import { draftText, type ComposerDraft } from "./Comments";
import { ArrowRight, ArrowRightLeft, History, UserRound } from "lucide-react";
import {
  catalog,
  deferredRequests,
  handoffItems,
  handoffNoteLimit,
  nextStepLimit,
  money,
  operatorName,
  shiftOperators,
  shiftTotals,
  type Handoff,
  type HandoffItem,
  type Session,
} from "./data";
import { DeskModal } from "./DeskModal";
import { elapsed, WorkTime } from "./Timers";
import { useShiftTime } from "./shift";
import "./handoff.css";

export type HandoffDraft = {
  to: string;
  note: string;
  steps: Record<string, string>;
};

type Props = {
  session: Session;
  mode: "prepare" | "history" | "receive";
  close: () => void;
  blocked?: string;
  warning?: React.ReactNode;
  drafts: ReadonlyMap<string, ComposerDraft>;
  jiraEdits: ReadonlyMap<string, string>;
  preparation?: HandoffDraft;
  keep: (draft: HandoffDraft) => void;
  send: (to: string, note: string, steps: Record<string, string>) => void;
  accept: () => void;
  recall: () => void;
  signOut: () => void;
};

function CharacterCount({
  id,
  value,
  limit,
}: {
  id: string;
  value: string;
  limit: number;
}) {
  const over = value.length - limit;
  return (
    <div id={id} className="handoff-count">
      {over > 0 && (
        <span role="alert" className="handoff-problem">
          Remove {over} {over === 1 ? "character" : "characters"} to continue.
        </span>
      )}
      <span>
        {value.length} / {limit}
      </span>
    </div>
  );
}

export function UnsentDrafts({
  drafts,
  jiraEdits,
}: Pick<Props, "drafts" | "jiraEdits">) {
  if (!drafts.size && !jiraEdits.size) return null;
  return (
    <details className="unsent-comments">
      <summary>
        {jiraEdits.size ? "Review unsaved drafts" : "Review unsent comments"}{" "}
        ({drafts.size + jiraEdits.size})
      </summary>
      <p>Copy anything you need. Continuing deletes these drafts.</p>
      {[...jiraEdits].map(([id, text]) => (
        <div key={"jira-" + id}>
          <strong>{id} · Jira edits</strong>
          {text ? (
            <Typography.Paragraph copyable>{text}</Typography.Paragraph>
          ) : (
            <p>Cleared text. The saved draft is unchanged.</p>
          )}
        </div>
      ))}
      {[...drafts].map(([id, draft]) => {
        const original = draft.original && draftText(draft.original);
        return (
          <div key={id}>
            <strong>
              {id} · {draft.editingId ? "Unsent edit" : "Draft"}
            </strong>
            <Typography.Paragraph copyable>
              {draftText(draft)}
            </Typography.Paragraph>
            {original && (
              <>
                <strong>Draft before editing</strong>
                <Typography.Paragraph copyable>{original}</Typography.Paragraph>
              </>
            )}
          </div>
        );
      })}
    </details>
  );
}

function RequestLine({
  item,
  returned,
  children,
}: {
  item: HandoffItem;
  returned: boolean;
  children?: React.ReactNode;
}) {
  const shift = useShiftTime();
  const deposit = catalog.find((d) => d.id === item.id)!;
  return (
    <li className="handoff-row">
      <div className="handoff-line">
        <div>
          <strong>{item.id}</strong> · {deposit.client}
          <Tag variant="filled">
            {returned ? "Returned" : item.returnAt ? "Skipped" : "Active"}
          </Tag>
        </div>
        <div>
          {item.provider} · <strong>{money(item.amount)} USD</strong>
        </div>
      </div>
      {item.lastAction && (
        <p className="handoff-meta">
          {item.lastAction.title} · {item.lastAction.actor} ·{" "}
          {shift(item.lastAction.at, true)}
        </p>
      )}
      {item.reason && (
        <p className="handoff-skip">
          {item.returnAt && !returned
            ? "Returns " + shift(item.returnAt, true)
            : "Last skip"}{" "}
          · {item.reason}
          {item.comment && " · " + item.comment}
        </p>
      )}
      {item.warnings.length > 0 && (
        <details>
          <summary>
            Needs review · {item.warnings.length}{" "}
            {item.warnings.length === 1 ? "check" : "checks"}
          </summary>
          <ul>
            {item.warnings.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
      )}
      {item.nextStep && (
        <p className="handoff-instruction">
          <strong>Next step</strong> · {item.nextStep}
        </p>
      )}
      {children}
    </li>
  );
}

function Report({ handoff: h, live }: { handoff: Handoff; live?: Session }) {
  const shift = useShiftTime();
  const extra =
    live?.queue.filter((id) => !h.items.some((item) => item.id === id)) ?? [];
  return (
    <>
      <div className="handoff-line">
        <strong>
          {h.from} → {h.to}
        </strong>
        <span>Sent {shift(h.sentAt, true)}</span>
      </div>
      <p className="handoff-meta">
        Work time {elapsed(h.workMs)} · Approved {h.totals.approved} (
        {money(h.totals.total)} USD) · Declined {h.totals.declined}
      </p>
      {h.note && <p className="handoff-instruction">{h.note}</p>}
      {extra.length > 0 && (
        <p className="handoff-instruction">
          Arrived since handoff · {extra.join(", ")}
        </p>
      )}
      <h3>Transferred requests · {h.items.length}</h3>
      <ul className="handoff-list">
        {h.items.map((item) => (
          <RequestLine
            key={item.id}
            item={item}
            returned={!!item.returnAt && !!live?.queue.includes(item.id)}
          />
        ))}
      </ul>
    </>
  );
}

export default function ShiftHandoff({
  session: s,
  mode,
  close,
  blocked,
  warning,
  drafts,
  jiraEdits,
  preparation,
  keep,
  send,
  accept,
  recall,
  signOut,
}: Props) {
  const shift = useShiftTime();
  const operator = operatorName(s);
  const recipients = shiftOperators.filter((name) => name !== operator);
  const [to, choose] = useState(preparation?.to ?? recipients[0]);
  const [note, write] = useState(preparation?.note ?? "");
  const [steps, setSteps] = useState<Record<string, string>>(
    preparation?.steps ?? {},
  );
  const [discard, allowDiscard] = useState(false);
  const history = s.handoffs ?? [];
  const [index, select] = useState(history.length - 1);
  const h = s.pendingHandoff;
  if (mode === "receive" && h)
    return (
      <main className="handoff-wait">
        <section className="handoff-sheet" aria-labelledby="incoming-title">
          <header className="handoff-line">
            <h1 id="incoming-title">
              <ArrowRightLeft size={20} /> Incoming shift
            </h1>
            <Tag variant="filled">Awaiting acceptance</Tag>
          </header>
          <div className="handoff-content">
            <Report handoff={h} live={s} />
          </div>
          <footer>
            {warning}
            <p>
              {s.handoffViewer === h.from
                ? "Sign out so " + h.to + " can accept the handoff."
                : "Accept as " + h.to + " to start a new work timer."}{" "}
              Queue deadlines keep running.
            </p>
            <div className="handoff-line">
              <Button type="text" onClick={signOut}>
                Sign out
              </Button>
              {s.handoffViewer !== h.to && (
                <Button type="text" onClick={recall}>
                  Recall handoff
                </Button>
              )}
              {s.handoffViewer !== h.from && (
                <Button
                  type="primary"
                  icon={<ArrowRight size={16} />}
                  iconPlacement="end"
                  disabled={!!blocked}
                  onClick={accept}
                >
                  Accept as {h.to}
                </Button>
              )}
            </div>
          </footer>
        </section>
      </main>
    );
  if (mode === "history" && history[index])
    return (
      <DeskModal
        title="Handoff history"
        icon={History}
        width={730}
        centered
        className="handoff-modal"
        onCancel={close}
      >
        <Select
          virtual={false}
          className="handoff-picker"
          aria-label="Accepted shift"
          value={index}
          onChange={select}
          options={history
            .map((entry, i) => ({
              value: i,
              label:
                "Shift " +
                (i + 2) +
                " · " +
                entry.to +
                " · Accepted " +
                shift(entry.acceptedAt, true),
            }))
            .reverse()}
        />
        <Report handoff={history[index]} />
      </DeskModal>
    );
  const items = handoffItems(s);
  const unsaved = drafts.size > 0 || jiraEdits.size > 0;
  const totals = shiftTotals(s);
  const tooLong =
    note.length > handoffNoteLimit ||
    items.some(({ id }) => (steps[id]?.length ?? 0) > nextStepLimit);
  function cancel() {
    keep({ to, note, steps });
    close();
  }
  return (
    <DeskModal
      title="Hand over shift"
      icon={ArrowRightLeft}
      width={760}
      centered
      className="handoff-modal"
      onCancel={cancel}
      footer={
        <>
          {blocked && (
            <p role="alert" className="handoff-problem">
              {blocked}
            </p>
          )}
          {unsaved && (
            <Checkbox
              checked={discard}
              onChange={(e) => allowDiscard(e.target.checked)}
            >
              Discard{" "}
              {drafts.size > 0 &&
                "unsent comments on " + [...drafts.keys()].join(", ")}
              {drafts.size > 0 && jiraEdits.size > 0 && " and "}
              {jiraEdits.size > 0 && "unsaved Jira edits"} when handing over
            </Checkbox>
          )}
          <div className="handoff-line">
            <Button type="text" onClick={cancel}>
              Cancel
            </Button>
            <Button
              type="primary"
              disabled={
                !items.length ||
                !!blocked ||
                tooLong ||
                (unsaved && !discard)
              }
              onClick={() => send(to, note, steps)}
            >
              Hand over to {to}
            </Button>
          </div>
        </>
      }
    >
      <div className="handoff-line">
        <strong>
          <UserRound size={16} /> {operator}
        </strong>
        <WorkTime session={s} />
      </div>
      <p className="handoff-meta">
        Approved {totals.approved} ({money(totals.total)} USD) · Declined{" "}
        {totals.declined}
      </p>
      <UnsentDrafts drafts={drafts} jiraEdits={jiraEdits} />
      <div className="handoff-fields">
        <div>
          <label htmlFor="next-operator">Next operator</label>
          <Select
            virtual={false}
            id="next-operator"
            value={to}
            onChange={choose}
            options={recipients.map((value) => ({ value, label: value }))}
          />
        </div>
        <div>
          <label htmlFor="handoff-note">Shift note (optional)</label>
          <Input.TextArea
            id="handoff-note"
            rows={2}
            status={note.length > handoffNoteLimit ? "error" : undefined}
            aria-invalid={note.length > handoffNoteLimit}
            aria-describedby="handoff-note-count"
            value={note}
            onChange={(e) => write(e.target.value)}
            placeholder="What should the next operator check first?"
          />
          <CharacterCount
            id="handoff-note-count"
            value={note}
            limit={handoffNoteLimit}
          />
        </div>
      </div>
      <h3>
        Open requests · {s.queue.length} active · {deferredRequests(s).length}{" "}
        skipped
      </h3>
      <p className="handoff-meta">
        All open requests keep their order and deadlines. The next operator
        accepts in this browser. Saved Jira drafts stay with you. Unsent handoff
        notes stay in this tab until you reload or restart.
      </p>
      <ul className="handoff-list">
        {items.map((item) => (
          <RequestLine key={item.id} item={item} returned={false}>
            <Input
              aria-label={"Next step for " + item.id}
              status={
                steps[item.id]?.length > nextStepLimit ? "error" : undefined
              }
              aria-invalid={(steps[item.id]?.length ?? 0) > nextStepLimit}
              aria-describedby={"step-count-" + item.id}
              placeholder="Next step (optional)"
              value={steps[item.id] ?? ""}
              onChange={(e) =>
                setSteps({ ...steps, [item.id]: e.target.value })
              }
            />
            <CharacterCount
              id={"step-count-" + item.id}
              value={steps[item.id] ?? ""}
              limit={nextStepLimit}
            />
          </RequestLine>
        ))}
      </ul>
    </DeskModal>
  );
}
