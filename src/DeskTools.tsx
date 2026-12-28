import { DeskModal } from "./DeskModal";
import { useRef, useState } from "react";
import {
  Button,
  type ButtonProps,
  DatePicker,
  Descriptions,
  Empty,
  Input,
  type InputRef,
  Popover,
  Space,
  Switch,
  Tag,
  Typography,
} from "antd";
import {
  Check,
  CircleAlert,
  ArrowRight,
  BookOpen,
  CalendarDays,
  MessageSquare,
  Settings,
  Ticket,
  ListPlus,
  ChevronDown,
  ChevronUp,
  Search,
  CircleCheck,
  Users,
  X,
} from "lucide-react";
import dayjs from "dayjs";
import { useShiftTime } from "./shift";
import {
  received,
  ticketKey,
  currentDecision,
  searchRequests,
  reviewPayment,
  money,
  requestDetails,
  paymentMethod,
  type Deposit,
  type Session,
  type Details,
  type PaymentEdit,
} from "./data";
import { CopyText } from "./ReviewFields";
import { DecisionDetails } from "./Decisions";

export type Tool =
  | "Search requests"
  | "Reorder queue"
  | "Jira"
  | "Review guide"
  | "Settings"
  | "Messages"
  | "Edit payment date";

const toolIcons = {
  "Search requests": Search,
  "Reorder queue": ListPlus,
  Jira: Ticket,
  "Review guide": BookOpen,
  Settings,
  Messages: MessageSquare,
  "Edit payment date": CalendarDays,
};

function RequestPicker({
  session,
  assign,
  update,
  close,
}: ToolProps & { assign: boolean }) {
  const [query, search] = useState("");
  const shiftTime = useShiftTime();
  const [chosen, choose] = useState<string[]>([]);
  const [expanded, expand] = useState<string>();
  const searchInput = useRef<InputRef>(null);
  const visible = searchRequests(session, query, assign);
  let hint = "";
  if (assign)
    hint = "Select active requests in the order to move them to the front.";
  else if (visible.length === 1)
    hint = visible[0].decision
      ? "Press Enter to toggle details"
      : "Press Enter to open";
  else if (visible.length > 1)
    hint = visible.some((row) => !row.decision)
      ? "Opening a pending request moves it to the front of your queue."
      : "Select a request to review the decision.";
  function prioritize(ids: string[]) {
    update({
      queue: [...ids, ...session.queue.filter((id) => !ids.includes(id))],
    });
    close();
  }
  function select(id: string) {
    if (assign) {
      choose(
        chosen.includes(id)
          ? chosen.filter((value) => value !== id)
          : [...chosen, id],
      );
    } else if (session.queue.includes(id)) {
      prioritize([id]);
    } else {
      expand(expanded === id ? undefined : id);
    }
  }
  return (
    <div className="tool-content request-picker">
      <Input
        ref={searchInput}
        autoFocus
        size="large"
        allowClear
        aria-label="Search requests"
        prefix={<Search size={18} />}
        placeholder="Name, ID, provider or reference"
        value={query}
        onChange={(e) => {
          search(e.target.value);
          expand(undefined);
        }}
        onPressEnter={(e) => {
          if (!assign && !e.nativeEvent.isComposing && visible.length === 1)
            select(visible[0].item.id);
        }}
      />
      <div className="search-info">
        <span role="status">
          {visible.length} {visible.length === 1 ? "request" : "requests"}
        </span>
        {hint}
      </div>
      {!visible.length && (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No matching requests"
        >
          <Button
            type="link"
            onClick={() => {
              search("");
              searchInput.current?.focus();
            }}
          >
            Clear search
          </Button>
        </Empty>
      )}
      <ul className="request-results">
        {visible.map(({ item, decision, details, match }) => {
          const selected = chosen.includes(item.id);
          const current = item.id === session.queue[0];
          const open = expanded === item.id;
          const state = decision
            ? decision.outcome
            : current
              ? "Current request"
              : "Pending";
          return (
            <li key={item.id}>
              <Button
                type="text"
                block
                className="queue-item"
                aria-pressed={assign ? selected : undefined}
                aria-expanded={decision ? open : undefined}
                aria-current={current ? "true" : undefined}
                onClick={() => select(item.id)}
              >
                <span className="request-row">
                  {assign && (
                    <Tag>{selected ? chosen.indexOf(item.id) + 1 : "+"}</Tag>
                  )}
                  <span className="request-identity">
                    <strong>{item.client}</strong>
                    <small>
                      {item.id} · {details.provider}
                    </small>
                    {match && <small>{match.join(" · ")}</small>}
                  </span>
                  <span className="request-amount">
                    <strong>{money(details.amount)} USD</strong>
                    <small data-state={state}>
                      {state}
                      {decision?.outcome === "Skipped" &&
                        " until " + shiftTime(decision.returnAt)}
                    </small>
                  </span>
                  {!assign &&
                    (decision ? (
                      open ? (
                        <ChevronUp size={18} />
                      ) : (
                        <ChevronDown size={18} />
                      )
                    ) : (
                      <ArrowRight size={18} />
                    ))}
                </span>
              </Button>
              {decision && open && (
                <DecisionDetails
                  session={session}
                  deposit={item}
                  decision={decision}
                />
              )}
            </li>
          );
        })}
      </ul>
      {assign && (
        <div className="dialog-actions">
          <Button type="text" onClick={close}>
            Cancel
          </Button>
          <Button
            type="primary"
            disabled={!chosen.length}
            onClick={() => prioritize(chosen)}
          >
            Move to front ({chosen.length})
          </Button>
        </div>
      )}
    </div>
  );
}

type ToolProps = {
  writeComment: () => void;
  jiraEdits: Map<string, string>;
  tool: Tool;
  d: Deposit;
  session: Session;
  update: (patch: Partial<Session>) => void;
  close: () => void;
  edit: (patch: PaymentEdit) => void;
};

function depositTotals(d: Deposit) {
  const completed = d.previous.filter((row) => row.status === "Completed");
  return {
    count: completed.length,
    total: completed.reduce((sum, row) => sum + row.amount, 0),
  };
}
type ClientProps = Pick<ToolProps, "d" | "session" | "update" | "jiraEdits">;

function JiraDraft({
  d,
  session: s,
  jiraEdits,
  update,
  close,
}: ClientProps & { close: () => void }) {
  const key = ticketKey(s, d.id);
  const saved = s.tickets?.[key] ?? "";
  const [ticket, setTicket] = useState(() => jiraEdits.get(d.id) ?? saved);
  const dirty = ticket !== saved;
  function write(text: string) {
    setTicket(text);
    if (text === saved) jiraEdits.delete(d.id);
    else jiraEdits.set(d.id, text);
  }
  return (
    <div className="tool-content jira-draft">
      <p>
        Draft for {d.id} · {d.client}
        <br />
        {dirty
          ? "Unsaved edits stay in this tab until reload."
          : "Drafts are saved only in this browser."}
      </p>
      <Input.TextArea
        aria-label="Issue description"
        value={ticket}
        onChange={(e) => write(e.target.value)}
        rows={4}
        placeholder="Use demo IDs only…"
      />
      <Space className="jira-actions" wrap>
        {dirty && (
          <Button type="text" danger onClick={() => write(saved)}>
            Discard edits
          </Button>
        )}
        {ticket.trim() && (
          <Typography.Text copyable={{ text: d.id + " · " + ticket }}>
            Copy issue
          </Typography.Text>
        )}
        <Button
          type="primary"
          disabled={!dirty}
          onClick={() => {
            jiraEdits.delete(d.id);
            update({ tickets: { ...s.tickets, [key]: ticket } });
            close();
          }}
        >
          Save draft
        </Button>
      </Space>
    </div>
  );
}

const clientActions = [
  "Verified",
  "Partner",
  "Client ID",
  "Payer check",
  "Jira",
  "Wallet",
] as const;

export function ClientActions(
  props: ClientProps & { onInspect: (name: string) => void },
) {
  const { d, session } = props;
  const details = requestDetails(session, d);
  const { payerMismatch } = reviewPayment(d, details);
  const { total } = depositTotals(d);
  const info = {
    "Client ID": [
      ["Client", d.client],
      ["Customer ID", d.customerId],
    ],
    Verified: [
      ["Client", d.client],
      ["Customer ID", d.customerId],
      ["Phone", "Verified"],
      ["Email", "Verified"],
    ],
    Partner: [
      ["Customer ID", d.customerId],
      ["Account type", "Partner"],
      ["Trading account", d.trading],
    ],
    "Payer check": [
      ["Original " + d.documents[0].label.toLowerCase(), d.receiptId],
      ["Account holder", d.client],
      ["Receipt payer", d.referenceClient],
      ["Payer check", payerMismatch ? "Names differ" : "Match"],
      ["Receipt provider", d.provider],
      ["Account", d.account],
    ],
    Wallet: [
      ["Trading account", d.trading],
      ["Currency", "USD"],
      ["Completed deposits shown", money(total) + " USD"],
      ["Pending", money(details.amount) + " USD"],
    ],
  };
  return (
    <DetailButtons
      onInspect={props.onInspect}
      className="client-tags"
      items={clientActions.map((action) => ({
        title: action,
        button: {
          title:
            action === "Payer check" && payerMismatch
              ? "Payer name differs from client name"
              : undefined,
          color:
            action === "Payer check" && payerMismatch
              ? "danger"
              : action === "Verified"
                ? "green"
                : action === "Client ID"
                  ? "default"
                  : "primary",
          variant: "filled",
          icon:
            action === "Verified" ? (
              <CircleCheck size={16} />
            ) : action === "Partner" ? (
              <Users size={16} />
            ) : undefined,
          children: action === "Client ID" ? d.customerId : action,
        },
        rows: action === "Jira" ? [] : info[action],
        content:
          action === "Jira"
            ? (close) => <JiraDraft {...props} close={close} />
            : undefined,
      }))}
    />
  );
}

export function HeaderChecks({
  review,
  onInspect,
  d,
  details,
  invalidAmount,
}: {
  d: Deposit;
  details: Details;
  review: ReturnType<typeof reviewPayment>;
  invalidAmount: boolean;
  onInspect: (name: string) => void;
}) {
  const { count, total } = depositTotals(d);
  const info = {
    General: [
      ["Review", review.generalFlagged ? "Needs review" : "Passed"],
      ...(review.payerMismatch ? [["Receipt payer", d.referenceClient]] : []),
      ...(review.providerChanged ? [["Original provider", d.provider]] : []),
      ...(review.dateChanged
        ? [
            ["Original date", d.paymentDate],
            ["Entered date", details.date],
          ]
        : []),
      ["Client", d.client],
      ...(review.matches.length
        ? [
            [
              "Same External ID",
              review.matches.map((match) => match.label).join(", "),
            ],
          ]
        : []),
      ["Verification", "Verified"],
      ["Payment method", paymentMethod(details.provider)],
      ["Payment provider", details.provider],
      ["Receipt", d.receiptId],
    ],
    Trade: [
      ["Trading account", d.trading],
      ["Currency", "USD"],
      [
        "Deposit",
        invalidAmount ? "Invalid amount" : money(details.amount) + " USD",
      ],
    ],
    Balance: [
      [
        "Review",
        invalidAmount
          ? "Correct the amount"
          : review.balanceFlagged
            ? "Needs review"
            : "Passed",
      ],
      ["Original check", d.balanceFlag ? "Manual review required" : "No flag"],
      [
        "Original " + d.documents[0].label.toLowerCase() + " · " + d.receiptId,
        money(d.amount) + " USD",
      ],
      [
        "Entered",
        invalidAmount ? "Invalid amount" : money(details.amount) + " USD",
      ],
      ["Difference", invalidAmount ? "—" : review.amountWarning || "0.00 USD"],
    ],
    "Deposit totals": [
      ["Completed deposits shown", String(count)],
      ["Completed amount", money(total) + " USD"],
      [
        "Including this request",
        invalidAmount
          ? "Correct the amount"
          : money(total + details.amount) + " USD",
      ],
    ],
  };

  return (
    <DetailButtons
      onInspect={onInspect}
      className="checks"
      items={Object.entries(info).map(([title, rows]) => {
        const flagged =
          (title === "Balance" && (review.balanceFlagged || invalidAmount)) ||
          (title === "General" && review.generalFlagged);
        return {
          title,
          rows,
          button: {
            "aria-description": flagged ? "Needs review" : "Passed",
            color: flagged ? "danger" : "green",
            variant: flagged ? "filled" : "text",
            icon: flagged ? <CircleAlert size={15} /> : <Check size={16} />,
            children: title,
          },
        };
      })}
    />
  );
}

export function ReferenceMatches({
  matches,
  onInspect,
}: {
  matches: ReturnType<typeof reviewPayment>["matches"];
  onInspect: (name: string) => void;
}) {
  if (!matches.length) return null;
  return (
    <div id="reference-matches" className="reference-matches" role="status">
      Same External ID
      <DetailButtons
        className="reference-links"
        onInspect={onInspect}
        items={matches.map((match) => ({
          title: match.label,
          button: { type: "link", size: "small", children: match.label },
          rows: [
            ["Client", match.client],
            ["Payment provider", match.provider],
            ["Amount", money(match.amount) + " USD"],
            ["Payment date", match.date],
            ["Payment reference", match.receipt],
          ],
        }))}
      />
    </div>
  );
}

type DetailButton = {
  title: string;
  button: ButtonProps;
  rows: string[][];
  content?: (close: () => void) => React.ReactNode;
};

function DetailButtons({
  onInspect,
  className,
  items,
}: {
  className: string;
  items: DetailButton[];
  onInspect: (name: string) => void;
}) {
  const [active, setActive] = useState<string>();
  const trigger = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLElement>(null);
  function close() {
    trigger.current
      ?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
      ?.focus({ preventScroll: true });
    setActive(undefined);
  }
  return (
    <div
      className={className}
      ref={trigger}
      onBlur={(e) => {
        if (
          e.relatedTarget &&
          !trigger.current?.contains(e.relatedTarget) &&
          !popup.current?.contains(e.relatedTarget)
        )
          setActive(undefined);
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")
          setActive(undefined);
        if (e.key === "Escape" && active) {
          e.stopPropagation();
          close();
        }
      }}
    >
      {items.map(({ title: action, button, rows, content }) => (
        <Popover
          key={action}
          trigger="click"
          motion={{ motionName: "" }}
          styles={{ root: { willChange: "auto" } }}
          placement="bottom"
          destroyOnHidden
          open={active === action}
          onOpenChange={(open) => {
            if (open) onInspect(action);
            setActive((current) =>
              open ? action : current === action ? undefined : current,
            );
          }}
          content={
            <section
              ref={active === action ? popup : undefined}
              aria-label={action}
              className="details-popover"
            >
              <header>
                <strong>{action}</strong>
                <Button
                  type="text"
                  size="small"
                  aria-label="Close details"
                  icon={<X size={16} />}
                  onClick={close}
                />
              </header>
              {content ? (
                content(close)
              ) : (
                <Descriptions
                  size="small"
                  colon={false}
                  column={1}
                  items={rows.map(([label, value]) => ({
                    key: label,
                    label,
                    children:
                      label === "Customer ID" ? (
                        <CopyText value={value} />
                      ) : (
                        value
                      ),
                  }))}
                />
              )}
            </section>
          }
          afterOpenChange={(open) => {
            if (open && !popup.current?.contains(document.activeElement))
              popup.current
                ?.querySelector<HTMLElement>(
                  content ? "textarea" : "header button",
                )
                ?.focus({ preventScroll: true });
          }}
        >
          <Button {...button} aria-expanded={active === action} />
        </Popover>
      ))}
    </div>
  );
}

export function DeskTools(props: ToolProps) {
  const shiftTime = useShiftTime();
  const { tool, d, session: s, update, close, edit } = props;
  const details = requestDetails(s, d);
  const [date, setDate] = useState(dayjs(details.date));
  const picker = tool === "Search requests" || tool === "Reorder queue";
  return (
    <DeskModal
      icon={toolIcons[tool]}
      onCancel={close}
      title={tool}
      width={picker ? 640 : 520}
      className="desk-tool"
    >
      {picker && <RequestPicker {...props} assign={tool === "Reorder queue"} />}
      {tool === "Edit payment date" && (
        <div className="tool-content date-editor">
          <label htmlFor="payment-date">Payment date</label>
          <DatePicker
            id="payment-date"
            format="DD.MM.YYYY"
            value={date}
            allowClear={false}
            onChange={(value) => {
              if (value) setDate(value);
            }}
          />
          <small>
            Receipt date · {dayjs(d.paymentDate).format("DD.MM.YYYY")}
          </small>
          <div className="dialog-actions">
            <Button type="text" onClick={close}>
              Cancel
            </Button>
            <Button
              type="primary"
              onClick={() => {
                edit({ date: date.format("YYYY-MM-DD") });
                close();
              }}
            >
              Save date
            </Button>
          </div>
        </div>
      )}
      {tool === "Jira" && <JiraDraft {...props} />}
      {tool === "Review guide" && (
        <div className="tool-content review-guide">
          <p>
            <strong>Payer check</strong> compares the client’s name with the
            payer’s name on the receipt. Open Balance to compare the entered
            amount with the receipt and see any manual review flag.
          </p>
          <p>
            Edit <strong>Amount in USD</strong> to correct a mismatch. Select{" "}
            <strong>Use receipt amount</strong> to copy the value from the
            original receipt. For an uploaded document, enter the amount
            manually. Use <strong>Add correction details</strong> to record a
            reason or an internal comment. <strong>Reset amount</strong> restores
            the requested amount and clears the current correction details.
            Other fields and past decisions stay unchanged.
          </p>
          <p>
            <strong>Approve</strong> completes the deposit. If the payer,
            amount, date or provider differs, or the balance check is flagged,
            review the warning before confirming. General also flags matching
            External IDs at the same provider. If an upload is open or a file
            failed to load, choose the document you checked. If the preview
            fails, retry it or open the original before approving.
          </p>
          <p>
            <strong>Decline</strong> closes the deposit with a reason.{" "}
            <strong>Skip</strong> sends it to the end of your queue after a
            delay. Use Skipped to bring it back early.
          </p>
          <p>
            Find previous decisions in Decision history. Use Ctrl+K or ⌘K to
            switch requests. Before handing over, use Review unsent comments
            to copy drafts, including those on closed requests. Reloading or
            restarting clears unsent comments and handoff notes.
          </p>
        </div>
      )}
      {tool === "Settings" && <ShiftSettings session={s} update={update} />}
      {tool === "Messages" && (
        <div className="tool-content desk-messages">
          <p>
            Comments for <CopyText value={d.id} />
          </p>
          {(s.notes[d.id] ?? d.comments).map((note, i) => (
            <div key={note.id ?? i}>
              <header>
                <strong>{note.author}</strong> {note.private && <Tag>Team</Tag>}{" "}
                <time>{shiftTime(note.at)}</time>
              </header>
              <p>{note.text}</p>
            </div>
          ))}
          {!(s.notes[d.id] ?? d.comments).length && (
            <Empty description="No comments yet" />
          )}
          <div className="dialog-actions">
            <Button type="primary" onClick={props.writeComment}>
              Write comment
            </Button>
          </div>
        </div>
      )}
    </DeskModal>
  );
}

export function ShiftSettings({
  session: s,
  update,
}: Pick<ToolProps, "session" | "update">) {
  return (
    <div className="tool-content desk-settings">
      <label>
        Dark theme{" "}
        <Switch checked={s.dark} onChange={(dark) => update({ dark })} />
      </label>
      <label>
        Confirm all approvals{" "}
        <Switch
          checked={s.confirmDecision}
          onChange={(confirmDecision) => update({ confirmDecision })}
        />
      </label>
      <p>
        Warnings, repeated External IDs with the same provider and open
        attachments always require confirmation.
      </p>
    </div>
  );
}

export function exportQueue(session: Session) {
  const rows = received(session).map((d) => {
    const { date, amount, provider } = requestDetails(session, d);
    const decision = currentDecision(session, d.id);
    return [d.id, date, amount, provider, decision?.outcome ?? "Pending"];
  });
  const csv = [
    "Request,Payment date,USD,Provider,Status",
    ...rows.map((row) => row.join(",")),
  ].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "deposit-review.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
