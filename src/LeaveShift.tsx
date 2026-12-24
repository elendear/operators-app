import { useState } from "react";
import { Checkbox } from "antd";
import { CircleStop, LogOut } from "lucide-react";
import { DeskModal } from "./DeskModal";
import { UnsentComments } from "./ShiftHandoff";
import type { ComposerDraft } from "./Comments";
import {
  deferredRequests,
  money,
  shiftTotals,
  type ExitAction,
  type Session,
} from "./data";
import { WorkTime } from "./Timers";

export function LeaveShift({
  s,
  action,
  drafts,
  hasNote,
  blocked,
  close,
  leave,
}: {
  s: Session;
  action: ExitAction;
  drafts: ReadonlyMap<string, ComposerDraft>;
  hasNote: boolean;
  blocked?: string;
  close: () => void;
  leave: () => void;
}) {
  const end = action === "End shift";
  const { approved, declined, total } = shiftTotals(s);
  const [discard, confirm] = useState(false);
  const [error, fail] = useState(false);
  const unsent = !!drafts.size || hasNote;
  return (
    <DeskModal
      icon={end ? CircleStop : LogOut}
      title={action + "?"}
      centered
      okText={action}
      onCancel={close}
      okButtonProps={{ disabled: !!blocked || (unsent && !discard) }}
      onOk={() => {
        try {
          leave();
        } catch {
          fail(true);
        }
      }}
    >
      <div className="leave-shift">
        <strong>
          {end
            ? "Your work timer will stop."
            : s.pendingHandoff
              ? "The handoff will stay open."
              : "Your work timer will pause."}
        </strong>
        <WorkTime session={s} />
        <p>
          Approved {approved} · {money(total)} USD · Declined {declined}
        </p>
        <p>
          Active {s.queue.length} · Skipped {deferredRequests(s).length}
        </p>
        <p>
          This browser keeps your queue, documents and history. Arrival and
          return deadlines keep running.
        </p>
        {!!drafts.size && <UnsentComments drafts={drafts} />}
        {unsent && (
          <Checkbox
            checked={discard}
            onChange={(event) => confirm(event.target.checked)}
          >
            Discard {drafts.size ? "unsent comments" : ""}
            {drafts.size && hasNote ? " and " : ""}
            {hasNote ? "unsent handoff notes" : ""}
          </Checkbox>
        )}
        {(blocked || error) && (
          <p role="alert">
            {blocked ||
              "Couldn’t save the shift. Free up browser storage and try again."}
          </p>
        )}
      </div>
    </DeskModal>
  );
}
