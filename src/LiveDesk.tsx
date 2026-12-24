import { useMemo, useLayoutEffect, useRef, useState } from "react";
import {
  Typography,
  Button,
  Drawer,
  Empty,
  Input,
  Segmented,
  Select,
  Switch,
} from "antd";
import {
  ArrowRight,
  ArrowLeft,
  History,
  Layers,
  Search,
  Files,
  MessageSquare,
  SlidersHorizontal,
  ListChecks,
  UserRound,
} from "lucide-react";
import {
  type Session,
  type EventGroup,
  type Deferral,
  currentDecision,
  ticketKey,
  latestReturn,
  deferredRequests,
  incoming,
  received,
  money,
  requestDetails,
  receivedAt,
} from "./data";
import { DeskModal, PanelHeading } from "./DeskModal";
import { useShiftTime } from "./shift";
import { TimerDisplay } from "./Timers";
import { Countdown, ReturnContext } from "./DeferredQueue";
import { DecisionDetails } from "./Decisions";
import "./live.css";

export type DeskView = { mode: "queue" } | { mode: "events"; id?: string };
type Props = {
  session: Session;
  view: DeskView;
  navigate: (next?: DeskView) => void;
  openRequest?: (id: string) => void;
  receive?: () => void;
  toggle?: (enabled: boolean) => void;
  returnEarly?: (item: Deferral) => void;
};
const icons = {
  Queue: Layers,
  Documents: Files,
  Review: SlidersHorizontal,
  Comments: MessageSquare,
  Decisions: ListChecks,
  Shift: UserRound,
};

function EventLog({
  session,
  initial,
}: {
  session: Session;
  initial?: string;
}) {
  const shift = useShiftTime();
  const [id, choose] = useState(initial);
  const [group, filter] = useState<EventGroup>();
  const [query, search] = useState("");
  const [limit, setLimit] = useState(100);
  const [selected, show] = useState<{ at: number; id?: string }>();
  const term = query.trim().toLowerCase();
  const items = received(session);
  const byId = new Map(items.map((item) => [item.id, item]));
  const exact = items.find(
    (item) =>
      item.id.toLowerCase() === term || item.receiptId.toLowerCase() === term,
  );
  const decision =
    selected &&
    session.decisions.find(
      (entry) =>
        entry.id === selected.id && Date.parse(entry.at) === selected.at,
    );
  const deposit = items.find((item) => item.id === decision?.id);
  const notes = new Map(
    Object.values(session.notes)
      .flat()
      .map((note) => [note.id, note.text]),
  );
  const sorted = useMemo(
    () =>
      session.events
        .slice()
        .reverse()
        .sort((a, b) => b.at - a.at),
    [session.events],
  );
  const events = sorted.filter(
    (e) =>
      (!id || e.id === id) &&
      (!group || e.group === group) &&
      (exact
        ? exact.id === e.id
        : !term ||
          [
            e.actor,
            e.id,
            e.title,
            e.detail,
            e.correction?.reason,
            e.correction?.comment,
            e.correction && money(e.correction.requested),
            e.correction && money(e.correction.corrected),
            e.noteId && notes.get(e.noteId),
            e.id && byId.get(e.id)?.client,
            e.id && byId.get(e.id)?.receiptId,
            e.attachmentId,
          ]
            .join(" ")
            .toLowerCase()
            .includes(term)),
  );
  return (
    <>
      <div className="log-filters">
        <Select
          aria-label="Filter by request"
          allowClear
          placeholder="All requests"
          value={id}
          onChange={(value) => {
            choose(value);
            setLimit(100);
          }}
          options={items.map((d) => ({
            label: d.id + " · " + d.client,
            value: d.id,
          }))}
        />
        <Select
          aria-label="Filter by event type"
          allowClear
          placeholder="All events"
          value={group}
          onChange={(value) => {
            filter(value);
            setLimit(100);
          }}
          options={Object.keys(icons).map((value) => ({ value, label: value }))}
        />
        <Input
          prefix={<Search size={16} />}
          value={query}
          onChange={(e) => {
            search(e.target.value);
            setLimit(100);
          }}
          placeholder="Search events, people or details"
          allowClear
          aria-label="Search events"
        />
      </div>
      <div className="feed-meta">
        <span role="status">
          {events.length} {events.length === 1 ? "event" : "events"}
        </span>
        <Button
          type="link"
          size="small"
          onClick={() => {
            choose(undefined);
            filter(undefined);
            search("");
            setLimit(100);
          }}
        >
          Clear filters
        </Button>
      </div>
      {!events.length && <Empty description="No matching events" />}
      <ol className="event-log">
        {events.slice(0, limit).map((event, i) => {
          const Icon = icons[event.group];
          const stamp = shift(event.at, true);
          const showDay =
            !i || shift(events[i - 1].at).slice(0, 10) !== stamp.slice(0, 10);
          return (
            <li key={event.at + "-" + (events.length - i)}>
              {showDay && <h3>{stamp.slice(0, 10)}</h3>}
              <div className="event-row">
                <span className="event-icon">
                  <Icon size={16} />
                </span>
                <div>
                  <div className="feed-meta">
                    <strong>{event.title}</strong>
                    <time>{stamp.slice(-8)}</time>
                  </div>
                  <small>
                    {event.id && <>{event.id} · </>}
                    {event.actor}
                  </small>
                  {event.detail && (
                    <p>
                      {event.attachmentId && (
                        <strong>#{event.attachmentId.slice(0, 8)} · </strong>
                      )}
                      {event.detail}
                    </p>
                  )}
                  {event.correction && (
                    <>
                      <p>
                        {money(event.correction.requested)} USD →{" "}
                        {money(event.correction.corrected)} USD
                      </p>
                      {event.correction.previous !==
                        event.correction.requested && (
                        <small>
                          Previous amount · {money(event.correction.previous)}{" "}
                          USD
                        </small>
                      )}
                      {event.correction.reason && (
                        <p>
                          <strong>{event.correction.reason}</strong>
                        </p>
                      )}
                      {event.correction.comment && (
                        <p>{event.correction.comment}</p>
                      )}
                    </>
                  )}
                  {event.noteId && notes.has(event.noteId) && (
                    <details>
                      <summary>Current comment</summary>
                      <p>{notes.get(event.noteId)}</p>
                    </details>
                  )}
                  {event.group === "Decisions" &&
                    session.decisions.some(
                      (entry) =>
                        entry.id === event.id &&
                        Date.parse(entry.at) === event.at,
                    ) && (
                      <Button
                        type="link"
                        className="event-link"
                        size="small"
                        onClick={() => show(event)}
                      >
                        View decision
                      </Button>
                    )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {limit < events.length && (
        <Button block onClick={() => setLimit((n) => n + 100)}>
          Show earlier
        </Button>
      )}
      {decision && deposit && (
        <DeskModal
          icon={ListChecks}
          title={"Decision · " + deposit.id}
          onCancel={() => show(undefined)}
        >
          <DecisionDetails
            session={session}
            deposit={deposit}
            decision={decision}
          />
        </DeskModal>
      )}
    </>
  );
}

function Queue({
  session: s,
  navigate,
  toggle,
  receive,
  openRequest,
  returnEarly,
  tab,
  select,
}: Props & { tab: string; select: (value: string) => void }) {
  const shift = useShiftTime();
  const waiting = deferredRequests(s);
  const items = received(s);
  const closed = items.filter(
    (d) =>
      !s.queue.includes(d.id) && !waiting.some((entry) => entry.id === d.id),
  );
  const ids =
    tab === "Active"
      ? s.queue
      : tab === "Skipped"
        ? waiting.map((e) => e.id)
        : closed.map((d) => d.id);
  const remaining = incoming.length - s.arrivals.length;
  return (
    <>
      <section className="intake">
        <div className="feed-meta">
          <strong>Automatic arrivals</strong>
          <Switch
            aria-label="Automatic arrivals"
            checked={!!s.nextArrival}
            disabled={!remaining || !toggle}
            onChange={toggle}
          />
        </div>
        <div className="feed-meta">
          <span>
            {!remaining ? (
              "All sample requests received"
            ) : s.nextArrival ? (
              <>
                Next in{" "}
                <Countdown
                  returnAt={new Date(s.nextArrival).toISOString()}
                  label="Time to next request"
                />
              </>
            ) : (
              "Paused · " + remaining + " remaining"
            )}
          </span>
          {receive && remaining > 0 && (
            <Button onClick={receive} size="small">
              Receive next
            </Button>
          )}
        </div>
      </section>
      <Segmented
        block
        value={tab}
        onChange={select}
        options={["Active", "Skipped", "Closed"].map((value, i) => ({
          value,
          label:
            value + " " + [s.queue.length, waiting.length, closed.length][i],
        }))}
      />
      <div className="feed-meta queue-order">
        <span>
          {tab === "Active"
            ? "Review order"
            : tab === "Skipped"
              ? "Scheduled return"
              : "Processed requests"}
        </span>
        <span>Amount · USD</span>
      </div>
      {!ids.length && (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={"No " + tab.toLowerCase() + " requests"}
        />
      )}
      {ids.map((id) => {
        const d = items.find((item) => item.id === id)!;
        const decision = currentDecision(s, id);
        const details = decision?.snapshot ?? requestDetails(s, d);
        const active = !decision;
        const draft =
          openRequest &&
          tab === "Closed" &&
          s.tickets?.[ticketKey(s, id)]?.trim();
        const transferred = s.handoffs
          ?.at(-1)
          ?.items.find((item) => item.id === id);
        const current = id === s.queue[0];
        const deferred = waiting.find((e) => e.id === id);
        return (
          <section className="queue-line" key={id} data-selected={current}>
            <div className="feed-meta">
              <strong>{d.client}</strong>
              <strong>{money(details.amount)}</strong>
            </div>
            <div className="feed-meta">
              <small>
                {id} · {details.provider}
              </small>
              {active ? (
                <TimerDisplay label="Pending" start={receivedAt(s, d)} />
              ) : (
                <small>
                  {deferred
                    ? "Returns " + shift(deferred.returnAt, true)
                    : decision.outcome}
                </small>
              )}
            </div>
            {active && <ReturnContext entry={latestReturn(s, id)} />}
            {transferred && (deferred || active) && (
              <p className="queue-handoff">
                From {s.handoffs?.at(-1)?.from}
                {transferred.nextStep && " · " + transferred.nextStep}
              </p>
            )}
            {draft && (
              <details className="closed-draft">
                <summary>Jira draft · {id}</summary>
                <small>Saved only in this browser</small>
                <Typography.Paragraph copyable={{ text: id + " · " + draft }}>
                  {draft}
                </Typography.Paragraph>
              </details>
            )}
            <div className="feed-meta">
              <Button
                size="small"
                type="text"
                icon={<History size={15} />}
                aria-label={"Events for " + id}
                data-events-for={id}
                onClick={() => navigate({ mode: "events", id })}
              >
                Events
              </Button>
              {current ? (
                <span className="current-label">In review</span>
              ) : active && openRequest ? (
                <Button
                  type="link"
                  size="small"
                  aria-label={"Open request " + id}
                  onClick={() => openRequest(id)}
                  icon={<ArrowRight size={15} />}
                  iconPlacement="end"
                >
                  Open request
                </Button>
              ) : deferred && returnEarly ? (
                <Button
                  size="small"
                  type="link"
                  aria-label={"Return now · " + id}
                  onClick={() => returnEarly(deferred)}
                >
                  Return now
                </Button>
              ) : null}
            </div>
          </section>
        );
      })}
    </>
  );
}

export default function LiveDesk(props: Props) {
  const { view, navigate, session } = props;
  const events = view.mode === "events";
  const [tab, select] = useState("Active");
  const content = useRef<HTMLDivElement>(null);
  const position = useRef<{ top: number; id?: string }>(undefined);
  function openLog(next?: DeskView) {
    position.current = {
      top: content.current?.parentElement?.scrollTop ?? 0,
      id: next?.mode === "events" ? next.id : undefined,
    };
    navigate(next);
  }
  useLayoutEffect(() => {
    const body = content.current?.parentElement;
    if (!body) return;
    if (events) {
      body.scrollTop = 0;
    } else if (position.current) {
      const { top, id } = position.current;
      body.scrollTop = top;
      if (id)
        content.current
          ?.querySelector<HTMLButtonElement>('[data-events-for="' + id + '"]')
          ?.focus({ preventScroll: true });
      position.current = undefined;
    }
  }, [events]);
  return (
    <Drawer
      open
      placement="left"
      size={490}
      className="desk-drawer live-drawer"
      title={
        <PanelHeading
          icon={events ? History : Layers}
          title={events ? "Event history" : "Live queue"}
        />
      }
      closable={{ placement: "end" }}
      onClose={() => navigate()}
      extra={
        <Button
          type="text"
          icon={events ? <ArrowLeft size={16} /> : <History size={16} />}
          onClick={() =>
            events ? navigate({ mode: "queue" }) : openLog({ mode: "events" })
          }
        >
          {events ? "Queue" : "All events"}
        </Button>
      }
    >
      <div ref={content}>
        {events ? (
          <EventLog initial={view.id} session={session} />
        ) : (
          <Queue {...props} navigate={openLog} tab={tab} select={select} />
        )}
      </div>
    </Drawer>
  );
}
