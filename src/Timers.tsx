import { useEffect, useState } from "react";
import { Clock3, Timer } from "lucide-react";
import { shiftStartedAt, type Session } from "./data";

export function elapsed(ms: number) {
  const secs = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(secs / 3600), Math.floor(secs / 60) % 60, secs % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}

// Derive the value from timestamps even after a background tab wakes up.
export function TimerDisplay({
  start,
  label,
  until,
}: {
  start: number;
  label: string;
  until?: number;
}) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    tick(Date.now());
    if (until !== undefined) return;
    const id = window.setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [start, until]);
  return (
    <span className="desk-timer" role="timer" aria-label={label}>
      {label === "Pending" ? <Clock3 size={15} /> : <Timer size={16} />}
      {label} {elapsed((until ?? now) - start)}
    </span>
  );
}

export function WorkTime({ session }: { session: Session }) {
  return (
    <TimerDisplay
      label="Work time"
      start={shiftStartedAt(session) + session.pausedMs}
      until={session.pendingHandoff?.sentAt ?? session.pausedAt}
    />
  );
}
