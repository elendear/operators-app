import { useState } from "react";
import { Checkbox } from "antd";
import { CircleStop, LogOut } from "lucide-react";
import { DeskModal } from "./DeskModal";
import { UnsentDrafts } from "./ShiftHandoff";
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
  jiraEdits,
  hasNote,
  blocked,
  close,
  leave,
}: {
  s: Session;
  action: ExitAction;
  drafts: ReadonlyMap<string, ComposerDraft>;
  jiraEdits: ReadonlyMap<string, string>;
  hasNote: boolean;
  blocked?: string;
  close: () => void;
  leave: () => void;
}) {
  const end = action === "End shift";
  const { approved, declined, total } = shiftTotals(s);
  const [discard, confirm] = useState(false);
  const [error, fail] = useState(false);
  const unsent = [
    drafts.size && "unsent comments",
    jiraEdits.size && "unsaved Jira edits",
    hasNote && "unsent handoff notes",
  ].filter((item): item is string => typeof item === "string");
  return (
    <DeskModal
      icon={end ? CircleStop : LogOut}
      title={action + "?"}
      centered
      okText={action}
      onCancel={close}
      okButtonProps={{ disabled: !!blocked || (unsent.length > 0 && !discard) }}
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
          This browser keeps your queue and history. Uploaded files stay
          visible to all demo accounts in this browser. Arrival and return
          deadlines keep running.
        </p>
        <UnsentDrafts drafts={drafts} jiraEdits={jiraEdits} />
        {unsent.length > 0 && (
          <Checkbox
            checked={discard}
            onChange={(event) => confirm(event.target.checked)}
          >
            Discard {new Intl.ListFormat("en").format(unsent)}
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
