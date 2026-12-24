import {
  type EventGroup,
  type Session,
  catalog,
  operatorName,
  requestDetails,
  logEvent,
  decisionEvent,
  money,
} from "./data";

// Derive events from committed transitions so validation and cancelled dialogs
// cannot produce a successful action in the log.
export function trackChanges(
  before: Session,
  after: Session,
  at: number,
): Session {
  if (before === after || after.events !== before.events) return after;
  const id = before.queue[0];
  const currentOperator = operatorName(before);
  const d = catalog.find((item) => item.id === id);
  function add(
    group: EventGroup,
    title: string,
    detail?: string,
    request = id,
  ) {
    after = logEvent(after, {
      group,
      title,
      detail,
      id: group === "Shift" ? undefined : request,
      actor: currentOperator,
      at,
    });
  }
  if (after.decisions.length > before.decisions.length) {
    return logEvent(after, decisionEvent(after.decisions.at(-1)!));
  }
  if (after.decisions.length < before.decisions.length) {
    const undone = before.decisions.at(-1)!;
    add(
      "Decisions",
      "Decision undone",
      undone.outcome + " → Pending",
      undone.id,
    );
    return after;
  }
  if (
    before.queue !== after.queue &&
    after.queue.join() !== before.queue.join()
  ) {
    add(
      "Queue",
      "Review order changed",
      after.queue.join(" → "),
      after.queue[0],
    );
  }
  if (before.paused !== after.paused)
    add("Shift", after.paused ? "Work paused" : "Work resumed", after.activity);
  if (before.activity !== after.activity)
    add("Shift", "Activity changed", after.activity);
  if (before.confirmDecision !== after.confirmDecision)
    add(
      "Shift",
      "Approval confirmation changed",
      after.confirmDecision ? "All approvals" : "Flagged requests",
    );
  if (before.notes !== after.notes) {
    for (const [key, notes] of Object.entries(after.notes)) {
      if (before.notes[key] === notes) continue;
      const previous =
        before.notes[key] ??
        catalog.find((item) => item.id === key)?.comments ??
        [];
      const message =
        notes.find((n) => !previous.includes(n)) ??
        previous.find((n) => !notes.includes(n));
      after = logEvent(after, {
        at,
        id: key,
        actor: currentOperator,
        group: "Comments",
        title:
          notes.length < previous.length
            ? "Comment deleted"
            : notes.length === previous.length
              ? "Comment edited"
              : "Comment added",
        detail: message?.private ? "Team only" : "Shared",
        noteId: message?.id,
      });
    }
  }
  if (!d) return after;
  if (before.tags !== after.tags)
    add(
      "Review",
      "Client tags updated",
      after.tags?.[id]?.join(" · ") || "No tags",
    );
  if (before.tickets !== after.tickets)
    add("Review", "Jira draft saved", "Stored locally");
  if (before.edits !== after.edits) {
    const prev = requestDetails(before, d);
    const next = requestDetails(after, d);
    const labels = {
      amount: "Amount",
      provider: "Provider",
      date: "Payment date",
      external: "External ID",
    };
    for (const field of Object.keys(labels) as (keyof typeof labels)[]) {
      if (prev[field] === next[field]) continue;
      const fmt = (value: string | number) =>
        typeof value === "number"
          ? money(value) + " USD"
          : field === "date"
            ? value.split("-").reverse().join(".")
            : value || "Empty";
      const title = labels[field] + " changed";
      if (field === "external") {
        // Keep a typing burst as one event and avoid saving every draft value.
        const last = after.events.at(-1);
        if (last?.title === title && last.id === id && at - last.at < 2000)
          after = { ...after, events: after.events.slice(0, -1) };
        add(
          "Review",
          title,
          next.external ? "Reference updated" : "Reference cleared",
        );
      } else add("Review", title, fmt(prev[field]) + " → " + fmt(next[field]));
    }
  }
  return after;
}
