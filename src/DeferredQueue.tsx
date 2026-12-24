import { DeskModal } from "./DeskModal";
import { useEffect, useRef, useState } from "react";
import { Button, Popover } from "antd";
import { Clock3 } from "lucide-react";
import { useShiftTime } from "./shift";
import { catalog, type Deferral } from "./data";
import { elapsed } from "./Timers";

export function ReturnContext({ entry }: { entry?: Deferral }) {
  const shift = useShiftTime();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  if (!entry?.returnedAt) return null;
  const early = entry.returnMode
    ? entry.returnMode === "early"
    : Date.parse(entry.returnedAt) < Date.parse(entry.returnAt);
  const title = early ? "Returned early" : "Returned by timer";
  return (
    <div className="return-context">
      <strong>{title}</strong>
      <time>{shift(entry.returnedAt, true)}</time>
      <span>{entry.reason}</span>
      <Popover
        trigger="click"
        open={open}
        onOpenChange={setOpen}
        motion={{ motionName: "" }}
        destroyOnHidden
        afterOpenChange={(visible) => {
          if (visible) content.current?.focus({ preventScroll: true });
        }}
        title={"Last skip · " + entry.id}
        content={
          <div
            ref={content}
            className="skip-context"
            role="region"
            aria-label={"Last skip for " + entry.id}
            tabIndex={-1}
            onBlur={(e) => {
              if (e.relatedTarget !== trigger.current) setOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Escape" && e.key !== "Tab") return;
              e.stopPropagation();
              // Resume native Tab navigation at the trigger, not at the portal.
              trigger.current?.focus({ preventScroll: true });
              setOpen(false);
            }}
          >
            <p>
              {entry.reason} · {shift(entry.at, true)}
            </p>
            <p>{entry.comment || "No internal comment."}</p>
            <p>Scheduled return · {shift(entry.returnAt, true)}</p>
          </div>
        }
      >
        <Button
          ref={trigger}
          aria-expanded={open}
          size="small"
          type="link"
          aria-label={"Skip details for " + entry.id}
        >
          Skip details
        </Button>
      </Popover>
    </div>
  );
}

export function Countdown({
  returnAt,
  label = "Time to return",
}: {
  returnAt: string;
  label?: string;
}) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((Date.parse(returnAt) - now) / 1000));
  return (
    <span className="desk-timer" role="timer" aria-label={label}>
      {elapsed(seconds * 1000)}
    </span>
  );
}

type Props = {
  items: Deferral[];
  bringBack: (item: Deferral) => void;
};

export function DeferredList({ items, bringBack }: Props) {
  const shiftTime = useShiftTime();
  return (
    <div className="deferred-list">
      {items.map((item) => (
        <div className="deferred-item" key={item.id}>
          <div>
            <strong>
              {catalog.find((d) => d.id === item.id)?.client} · {item.id}
            </strong>
            <p>{item.reason}</p>
            <small>Returns {shiftTime(item.returnAt, true)}</small>
          </div>
          <div>
            <Countdown returnAt={item.returnAt} />
            <Button
              type="link"
              aria-label={"Return now · " + item.id}
              onClick={() => bringBack(item)}
            >
              Return now
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DeferredButton({
  items,
  bringBack,
  open,
  onOpenChange,
}: Props & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      <Button
        type="text"
        className="deferred-trigger"
        icon={<Clock3 size={16} />}
        onClick={() => onOpenChange(true)}
      >
        Skipped ({items.length}) · <Countdown returnAt={items[0].returnAt} />
      </Button>
      {open && (
        <DeskModal
          icon={Clock3}
          onCancel={() => onOpenChange(false)}
          title="Skipped deposits"
        >
          <p className="dialog-help">
            Deposits return to the end of the queue. Your current request stays
            open.
          </p>
          <DeferredList items={items} bringBack={bringBack} />
        </DeskModal>
      )}
    </>
  );
}
