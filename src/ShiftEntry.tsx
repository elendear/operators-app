import { useState } from "react";
import { Button, Dropdown, Input, Select, Switch } from "antd";
import {
  ChevronDown,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Moon,
  Sun,
} from "lucide-react";
import { DeskModal } from "./DeskModal";
import {
  beginWork,
  deferredRequests,
  incoming,
  money,
  operatorName,
  paymentGroups,
  queueMethod,
  shiftOperators,
  shiftTotals,
  unopened,
  type Priority,
  type Session,
} from "./data";
import { RestartDemo } from "./SessionStorage";
import { clearAttachments } from "./attachments";
import { DecisionHistory } from "./Decisions";
import { tasks, workloadTotal } from "./workload";
import { WorkTime } from "./Timers";
import { useShiftTime } from "./shift";
import "./entry.css";

const demoPassword = "review-demo";
const emailFor = (operator: string) =>
  operator.toLowerCase().replace(" ", "") + "@desk.example";

function SignIn({
  session,
  enter,
}: {
  session: Session;
  enter: (operator: string) => void;
}) {
  const suggested = session.pendingHandoff?.to ?? operatorName(session);
  const [email, setEmail] = useState(emailFor(suggested));
  const [password, setPassword] = useState(demoPassword);
  const [visible, reveal] = useState(false);
  const [error, fail] = useState("");
  const accounts =
    session.access === "new" || session.endedAt !== undefined
      ? shiftOperators
      : shiftOperators.filter(
          (name) => name === operatorName(session) || name === suggested,
        );
  function fill(name: string) {
    setEmail(emailFor(name));
    setPassword(demoPassword);
    reveal(false);
    fail("");
  }
  return (
    <form
      className="entry-form"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const account = accounts.find(
          (name) => emailFor(name) === email.trim().toLowerCase(),
        );
        if (!account || password !== demoPassword) {
          fail(
            "Choose a demo account below to fill in the correct email and password.",
          );
          document.getElementById("work-email")?.focus();
          return;
        }
        enter(account);
      }}
    >
      <h1>Sign in</h1>
      <p>Use a demo account to access your workspace.</p>
      <label htmlFor="work-email">Work email</label>
      <Input
        id="work-email"
        name="email"
        type="email"
        size="large"
        prefix={<Mail size={18} />}
        value={email}
        required
        autoComplete="username"
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby={error ? "login-error" : undefined}
        onChange={(event) => {
          setEmail(event.target.value);
          fail("");
        }}
      />
      <label htmlFor="work-password">Password</label>
      <Input
        id="work-password"
        name="password"
        size="large"
        prefix={<LockKeyhole size={18} />}
        value={password}
        type={visible ? "text" : "password"}
        required
        autoComplete="current-password"
        aria-invalid={!!error}
        aria-describedby={error ? "login-error" : undefined}
        onChange={(event) => {
          setPassword(event.target.value);
          fail("");
        }}
        suffix={
          <button
            type="button"
            aria-label="Show password"
            aria-pressed={visible}
            onClick={() => reveal(!visible)}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        }
      />
      {error && (
        <p id="login-error" role="alert">
          {error}
        </p>
      )}
      <Button
        className="entry-primary"
        block
        color="green"
        variant="solid"
        size="large"
        htmlType="submit"
      >
        Sign in
      </Button>
      {accounts.length === 1 ? (
        <Button
          type="text"
          className="demo-choice"
          onClick={() => fill(suggested)}
        >
          Fill demo credentials
        </Button>
      ) : (
        <Dropdown
          trigger={["click"]}
          autoFocus
          menu={{
            items: accounts.map((name) => ({
              key: name,
              label: name + " · " + emailFor(name),
            })),
            onClick: ({ key }) => fill(key),
          }}
        >
          <Button
            type="text"
            className="demo-choice"
            icon={<ChevronDown size={16} />}
            iconPlacement="end"
          >
            Choose demo account
          </Button>
        </Dropdown>
      )}
    </form>
  );
}

export function ShiftEntry({
  session,
  enter,
  theme,
}: {
  session: Session;
  enter: (operator: string) => void;
  theme: () => void;
}) {
  return (
    <main className="entry sign-in">
      <header>
        <Button
          type="text"
          aria-label={session.dark ? "Use light theme" : "Use dark theme"}
          icon={session.dark ? <Sun size={19} /> : <Moon size={19} />}
          onClick={theme}
        />
      </header>
      <SignIn session={session} enter={enter} />
      <footer>
        <LockKeyhole size={14} />
        Local demo · No live payments
      </footer>
    </main>
  );
}

function TeamWorkload() {
  return (
    <section>
      <div className="overview-row">
        <h3>Team workload</h3>
        <span>Sample data · 23.08.2025 13:53</span>
      </div>
      <table aria-label="Team workload">
        <thead>
          <tr>
            <th scope="col">Queue</th>
            <th scope="col">Waiting</th>
            <th scope="col">In review</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(tasks).map(([name, providers]) => {
            const rows = Object.values(providers);
            const waiting = rows.reduce((n, r) => n + r.waiting, 0);
            const count = workloadTotal(rows);
            return (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{waiting}</td>
                <td>{count - waiting}</td>
                <td>
                  <strong>{count}</strong>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function ShiftNotes({ s }: { s: Session }) {
  const [history, showHistory] = useState(false);
  const shift = useShiftTime();
  if (s.endedAt !== undefined) {
    const { approved, declined, total } = shiftTotals(s);
    return (
      <section>
        <div className="overview-row">
          <h3>Shift ended · {operatorName(s)}</h3>
          <Button type="link" size="small" onClick={() => showHistory(true)}>
            Decision history
          </Button>
        </div>
        <p>
          {shift(s.endedAt)} · <WorkTime session={s} />
        </p>
        <p>
          Approved {approved} · {money(total)} USD · Declined {declined}
        </p>
        <p>Open requests and history carry over to the next shift.</p>
        {history && (
          <DecisionHistory session={s} close={() => showHistory(false)} />
        )}
      </section>
    );
  }
  const handoff = !s.period && s.handoffs?.at(-1);
  if (!handoff) return null;
  const note = handoff.note.trim();
  const steps = handoff.items.filter((row) => row.nextStep?.trim());
  if (!note && !steps.length) return null;
  return (
    <section>
      <h3>Handoff from {handoff.from}</h3>
      {note && <p>{note}</p>}
      {steps.map((row) => (
        <p key={row.id}>
          {row.id} · {row.nextStep}
        </p>
      ))}
    </section>
  );
}

export function ShiftOverview({
  s,
  operator,
  close,
  open,
}: {
  s: Session;
  operator: string;
  close: () => void;
  open: (next: Session) => void;
}) {
  const [priority, choose] = useState<Priority>("Queue order");
  const [automatic, toggle] = useState(s.access === "new" || !!s.nextArrival);
  const [restart, askRestart] = useState(false);
  const resumed = s.access === "working";
  const skipped = deferredRequests(s).length;
  const upcoming = incoming.length - s.arrivals.length;
  const complete =
    s.endedAt !== undefined && !s.queue.length && !skipped && !upcoming;
  const methods = paymentGroups.map(({ method }) => ({
    method,
    count: s.queue.filter((id) => queueMethod(s, id) === method).length,
  }));
  return (
    <DeskModal
      className="shift-overview"
      title="Shift overview"
      centered
      width={520}
      closable={resumed}
      mask={{ closable: resumed }}
      onCancel={close}
      footer={
        resumed ? (
          <Button type="primary" onClick={close}>
            Continue
          </Button>
        ) : (
          <>
            <Button onClick={close}>Sign out</Button>
            {complete ? (
              <Button onClick={() => askRestart(true)}>Restart demo</Button>
            ) : (
              <Button
                type="primary"
                onClick={() =>
                  open(beginWork(s, operator, priority, automatic, Date.now()))
                }
              >
                Start shift
              </Button>
            )}
          </>
        )
      }
    >
      <section>
        <div className="overview-row">
          <h3>Your queue</h3>
          <div className="overview-counts">
            <span>
              Active <strong>{s.queue.length}</strong>
            </span>
            <span>
              Skipped <strong>{skipped}</strong>
            </span>
            <span>
              Upcoming <strong>{upcoming}</strong>
            </span>
          </div>
        </div>
        <div className="overview-row overview-methods">
          {methods.map(({ method, count }) => (
            <span key={method}>
              {method} <strong>{count}</strong>
            </span>
          ))}
        </div>
      </section>
      <TeamWorkload />
      <ShiftNotes s={s} />
      {!resumed && !complete && (
        <section
          onFocus={(event) =>
            event.currentTarget.scrollIntoView({ block: "nearest" })
          }
        >
          {!!s.queue.length && (
            <div className="overview-row">
              <label htmlFor="review-order">Review order</label>
              <Select<Priority>
                id="review-order"
                value={priority}
                onChange={choose}
                options={[
                  { value: "Queue order", label: "Queue order" },
                  ...methods.map(({ method, count }) => ({
                    value: method,
                    label: method + "s first",
                    disabled: !count,
                  })),
                ]}
              />
            </div>
          )}
          {upcoming > 0 && (
            <div className="overview-row">
              <label htmlFor="automatic">Automatic arrivals</label>
              <span>
                {automatic ? "Every 90 seconds" : "Manual via Live queue"}
              </span>
              <Switch id="automatic" checked={automatic} onChange={toggle} />
            </div>
          )}
        </section>
      )}
      {restart && (
        <RestartDemo
          clearFiles={clearAttachments}
          cancel={() => askRestart(false)}
          done={() => open(unopened())}
        />
      )}
    </DeskModal>
  );
}
