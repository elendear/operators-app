import { DeskModal } from "./DeskModal";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Button, Descriptions, Empty, Input } from "antd";
import { ChevronDown, History, Paperclip, Search } from "lucide-react";
import { ReviewedDocuments } from "./ClientDocuments";
import { FormattedNote } from "./FormattedNote";
import dayjs from "dayjs";
import { useShiftTime } from "./shift";
import {
  catalog,
  currentOperator,
  money,
  requestDetails,
  type Decision,
  type Deposit,
  type Session,
} from "./data";
import "./decisions.css";

export function DecisionDetails({
  session,
  deposit,
  decision,
  filterById,
}: {
  session: Session;
  deposit: Deposit;
  decision: Decision;
  filterById?: (id: string) => void;
}) {
  const [documentsOpen, showDocuments] = useState(false);
  const notes = session.notes[deposit.id] ?? deposit.comments;
  const details = decision.snapshot ?? requestDetails(session, deposit);
  const requested = details.requestedAmount ?? deposit.amount;
  const skipped = decision.outcome === "Skipped";
  const shiftTime = useShiftTime();
  const formatTime = (at: string) => shiftTime(at, true);
  const basis = decision.basis;
  const evidence =
    basis?.kind === "attachment"
      ? decision.documents?.files.find((file) => file.id === basis.id)
      : undefined;
  const rows = [
    [
      "Approval based on",
      basis?.kind === "original"
        ? "Original " +
          deposit.documents[0].label.toLowerCase() +
          " · " +
          deposit.receiptId
        : basis?.kind === "attachment"
          ? "Manually verified · " +
            (evidence?.name ?? "Attachment") +
            " · #" +
            basis.id.slice(0, 8) +
            (decision.documents?.page
              ? " · Page " + decision.documents.page
              : "")
          : undefined,
    ],
    [skipped ? "Skipped at" : "Processed", formatTime(decision.at)],
    ["Operator", decision.operator],
    [
      "Decline reason",
      decision.outcome === "Declined"
        ? decision.reason || "Not recorded"
        : undefined,
    ],
    ...(skipped
      ? [
          ["Skip reason", decision.reason],
          [
            "Delay",
            decision.minutes +
              (decision.minutes === 1 ? " minute" : " minutes"),
          ],
          ["Scheduled return", formatTime(decision.returnAt)],
          [
            "Returned to queue",
            decision.returnedAt ? formatTime(decision.returnedAt) : "Waiting",
          ],
        ]
      : []),
    ["Approval warnings", decision.reviewWarnings?.join("\n")],
    ["Internal comment", decision.comment],
    ...(requested !== details.amount || requested !== deposit.amount
      ? [
          ["Requested amount", money(requested) + " USD"],
          ["Original receipt", money(deposit.amount) + " USD"],
          [
            "Previous amount",
            details.correction && details.correction.previous !== requested
              ? money(details.correction.previous) + " USD"
              : undefined,
          ],
          ["Amount at decision", money(details.amount) + " USD"],
          ["Correction reason", details.correction?.reason],
          ["Correction comment", details.correction?.comment],
        ]
      : []),
    ["Payment date", dayjs(details.date).format("DD.MM.YYYY")],
    ["Payment provider", details.provider],
    ["Reference", deposit.receiptId],
    ["External ID", details.external || "—"],
  ];
  return (
    <>
      <Descriptions
        className="decision-details"
        size="small"
        colon={false}
        column={1}
        items={rows
          .filter(([, value]) => value)
          .map(([label, children]) => ({ key: label, label, children }))}
      />
      <div className="review-actions">
        <Button
          type="text"
          icon={<Paperclip size={16} />}
          onClick={() => showDocuments(true)}
        >
          View reviewed documents
        </Button>
        {filterById && (
          <Button type="link" onClick={() => filterById(deposit.id)}>
            All decisions for {deposit.id}
          </Button>
        )}
      </div>
      <details className="review-notes">
        <summary>
          Current discussion · {deposit.id} ({notes.length})
        </summary>
        {notes.length === 0 && <p>No comments yet</p>}
        {notes.map((note, i) => (
          <article key={note.id ?? i}>
            <strong>{note.author}</strong> · {shiftTime(note.at)}{" "}
            {note.private && "· Team"}
            {note.doc ? <FormattedNote doc={note.doc} /> : <p>{note.text}</p>}
          </article>
        ))}
      </details>
      {documentsOpen && (
        <ReviewedDocuments
          deposit={deposit}
          snapshot={decision.documents}
          startedAt={session.startedAt}
          close={() => showDocuments(false)}
        />
      )}
    </>
  );
}

function DecisionPanel({
  open,
  id,
  children,
}: {
  open: boolean;
  id: string;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [retained, retain] = useState(open);
  useLayoutEffect(() => {
    if (open) {
      retain(true);
      return;
    }
    if (!retained) return;
    // Keep details visible only for the exit. A rapid reopen cancels cleanup.
    const transitions = panel.current!.getAnimations();
    if (!transitions.length) {
      retain(false);
      return;
    }
    let active = true;
    Promise.allSettled(transitions.map((item) => item.finished)).then(() => {
      if (active) retain(false);
    });
    return () => {
      active = false;
    };
  }, [open, retained]);
  return (
    <div ref={panel} id={id} className="decision-panel" inert={!open}>
      <div>{(open || retained) && children}</div>
    </div>
  );
}

export function DecisionHistory({
  session,
  close,
  autoFocus,
  undo,
}: {
  session: Session;
  close: () => void;
  autoFocus?: boolean;
  undo?: () => void;
}) {
  const [expanded, expand] = useState(session.decisions.length - 1);
  const shared = !!session.handoffs?.length || !!session.period?.decisionCount;
  const panelPrefix = useId();
  const shiftTime = useShiftTime();
  const [query, search] = useState("");
  const term = query.trim().toLowerCase();
  const matches = session.decisions.flatMap((decision, index) => {
    const deposit = catalog.find((item) => item.id === decision.id);
    if (!deposit) return [];
    const fields = [
      deposit.id,
      deposit.client,
      deposit.receiptId,
      deposit.referenceClient,
      decision.snapshot?.external,
      decision.snapshot?.provider ?? deposit.provider,
      decision.snapshot?.correction?.reason,
      decision.snapshot?.correction?.comment,
      decision.outcome,
      decision.operator ?? currentOperator,
    ];
    return fields.some((value) => value?.toLowerCase().includes(term))
      ? [{ deposit, decision, index }]
      : [];
  });
  return (
    <DeskModal
      icon={History}
      onCancel={close}
      title={shared ? "Decision history" : "My decisions"}
      width={600}
    >
      <Input
        prefix={<Search size={16} />}
        allowClear
        autoFocus={autoFocus}
        aria-label="Search decisions"
        placeholder="Request ID, client, reference, operator or status"
        value={query}
        onChange={(event) => search(event.target.value)}
      />
      <div className="decision-log">
        {!matches.length && (
          <Empty
            description={term ? "No matching decisions" : "No decisions yet"}
          />
        )}
        {matches
          .map(({ decision, index, deposit }) => {
            const open = expanded === index;
            const panelId = panelPrefix + "-" + index;
            return (
              <div key={index}>
                <Button
                  block
                  type="text"
                  className="decision-entry"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => expand(open ? -1 : index)}
                >
                  <span className="request-row">
                    <span className="request-identity">
                      <strong>{deposit.client}</strong>
                      <small>
                        {deposit.id} · {shiftTime(decision.at)}
                        {shared &&
                          " · " + (decision.operator ?? currentOperator)}
                      </small>
                    </span>
                    <span className="request-amount">
                      <strong>
                        {money(
                          decision.snapshot?.amount ??
                            requestDetails(session, deposit).amount,
                        )}{" "}
                        USD
                      </strong>
                      <small data-state={decision.outcome}>
                        {decision.outcome}
                      </small>
                    </span>
                    <ChevronDown className="decision-chevron" size={16} />
                  </span>
                </Button>
                <DecisionPanel open={open} id={panelId}>
                  {undo && index === session.decisions.length - 1 && (
                    <Button onClick={undo}>Undo decision · {deposit.id}</Button>
                  )}
                  <DecisionDetails
                    filterById={search}
                    session={session}
                    deposit={deposit}
                    decision={decision}
                  />
                </DecisionPanel>
              </div>
            );
          })
          .reverse()}
      </div>
    </DeskModal>
  );
}
