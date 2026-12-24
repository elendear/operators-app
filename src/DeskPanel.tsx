import { tasks, workloadTotal, type Task, type Workload } from "./workload";
import { DeskModal, PanelHeading } from "./DeskModal";
import { ProviderIcon } from "./ReviewFields";
import {
  Button,
  Checkbox,
  Segmented,
  Tag,
  Drawer,
  Table,
  Collapse,
  Empty,
  Descriptions,
} from "antd";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  BookOpen,
  Check,
  ChevronRight,
  History,
  ListChecks,
  ListPlus,
  LogOut,
  CircleStop,
  ReceiptText,
  FileSpreadsheet,
  MessageSquare,
  Moon,
  Sun,
  Settings,
  Ticket,
} from "lucide-react";
import { useState, useLayoutEffect, useRef } from "react";
import {
  paymentGroups,
  deferredRequests,
  shiftTotals,
  shiftStartedAt,
  operatorName,
  paymentMethod,
  type Provider,
  money,
  requestDetails,
  type Deposit,
  type Session,
} from "./data";
import { exportQueue, type Tool } from "./DeskTools";
import { TimerDisplay } from "./Timers";
import { useShiftTime } from "./shift";
import "./panels.css";

type Tab = "All requests" | "Deposits" | "Withdrawals";
const statuses = ["Pending", "Completed", "Declined"];
export type HistoryRow = {
  id: string;
  date: string;
  amount: number;
  status: string;
  provider: Provider;
  kind: string;
};

export function HistoryDetails({
  row,
  trading,
  close,
}: {
  row: HistoryRow;
  trading: string;
  close: () => void;
}) {
  return (
    <DeskModal
      icon={ReceiptText}
      title={(row.kind === "Deposits" ? "Deposit " : "Withdrawal ") + row.id}
      onCancel={close}
    >
      <div className="transaction-summary">
        <strong>{money(row.amount)} USD</strong>
        <span data-status={row.status}>{row.status}</span>
      </div>
      <Descriptions
        className="record-fields"
        colon={false}
        column={1}
        items={[
          ["Payment date", row.date],
          ["From", row.kind === "Deposits" ? row.provider : trading],
          ["To account", row.kind === "Deposits" ? trading : row.provider],
          ["Response", row.status === "Declined" ? "Returned for review" : "—"],
        ].map(([label, children]) => ({ key: label, label, children }))}
      />
    </DeskModal>
  );
}

function WorkloadDetails({
  task,
  method,
  providers,
}: {
  task: Task;
  method: string;
  providers: readonly Provider[];
}) {
  const active = providers.filter((provider) => {
    const row = tasks[task][provider];
    return row.waiting + row.reviewing > 0;
  });
  if (!active.length)
    return (
      <p className="task-empty">
        No open {task.toLowerCase()} for this method.
      </p>
    );
  return (
    <table className="task-list" aria-label={task + " · " + method}>
      <thead>
        <tr>
          <th scope="col">Provider</th>
          <th scope="col">Waiting</th>
          <th scope="col">In review</th>
          <th scope="col">Longest wait</th>
        </tr>
      </thead>
      <tbody>
        {active.map((provider) => {
          const row: Workload = tasks[task][provider];
          return (
            <tr key={provider}>
              <th scope="row">{provider}</th>
              <td>{row.waiting}</td>
              <td>{row.reviewing}</td>
              <td>{row.oldestMinutes ? row.oldestMinutes + " min" : "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const withdrawals: Record<string, HistoryRow[]> = {
  "DEP-001": [
    {
      id: "WD-001-1",
      date: "22.08.2025",
      amount: 350,
      provider: "HSBC",
      status: "Pending",
      kind: "Withdrawals",
    },
    {
      id: "WD-001-2",
      date: "17.07.2025",
      amount: 120,
      provider: "HSBC",
      status: "Completed",
      kind: "Withdrawals",
    },
    {
      id: "WD-001-3",
      date: "06.06.2025",
      amount: 55,
      provider: "Citi",
      status: "Declined",
      kind: "Withdrawals",
    },
  ],
  "DEP-002": [
    {
      id: "WD-002-1",
      date: "15.08.2025",
      amount: 240,
      provider: "Mastercard",
      status: "Completed",
      kind: "Withdrawals",
    },
    {
      id: "WD-002-2",
      date: "03.07.2025",
      amount: 85,
      provider: "Visa",
      status: "Completed",
      kind: "Withdrawals",
    },
  ],
  "DEP-003": [
    {
      id: "WD-003-1",
      date: "02.06.2025",
      amount: 190,
      provider: "PayPal",
      status: "Completed",
      kind: "Withdrawals",
    },
  ],
  "DEP-004": [],
};

export function DeskPanel({
  mode,
  deposit: d,
  session,
  update,
  close,
  openTool,
  openDecisions,
  openQueue,
  openHandoff,
  leave,
}: {
  mode: "menu" | "requests";
  deposit: Deposit;
  session: Session;
  update: (patch: Partial<Session>) => void;
  close: () => void;
  openTool: (tool: Tool) => void;
  openDecisions: () => void;
  openQueue: () => void;
  openHandoff: (mode: "prepare" | "history") => void;
  leave: (action: "End shift" | "Sign out") => void;
}) {
  const [screen, show] = useState(mode);
  const shiftTime = useShiftTime();
  const [tab, select] = useState<Tab>("Deposits");
  const [allowed, filter] = useState(statuses);
  const [task, setTask] = useState<Task>("Deposits");
  const { approved, declined, total } = shiftTotals(session);
  const [group, expand] = useState<string[]>([paymentMethod(d.provider)]);
  const [highlight, setHighlight] = useState<string>();
  const [detail, view] = useState<HistoryRow>();
  const { date, amount, provider } = requestDetails(session, d);
  const rows = [
    {
      id: d.id,
      date: date.split("-").reverse().join("."),
      amount,
      status: "Pending",
      provider,
      kind: "Deposits",
    },
    ...d.previous.map((h) => ({ ...h, kind: "Deposits" })),
    ...(withdrawals[d.id] ?? []),
  ];

  const visible = rows.filter(
    (r) =>
      (tab === "All requests" || r.kind === tab) && allowed.includes(r.status),
  );
  const actions = [
    {
      label: "Theme",
      icon: session.dark ? Sun : Moon,
      run: () => update({ dark: !session.dark }),
    },
    { label: "Jira", icon: Ticket, run: () => openTool("Jira") },
    {
      label: "Export CSV",
      icon: FileSpreadsheet,
      run: () => exportQueue(session),
    },
    { label: "Messages", icon: MessageSquare, run: () => openTool("Messages") },
    { label: "Settings", icon: Settings, run: () => openTool("Settings") },
  ];
  const deferred = deferredRequests(session).length;
  const menu = screen === "menu";
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (menu || mode !== "menu") return;
    const target =
      content.current?.querySelector<HTMLButtonElement>(
        ".selected-request button",
      ) ??
      content.current?.querySelector<HTMLButtonElement>(
        ".requests-head button",
      );
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }, [menu, mode]);
  return (
    <Drawer
      open
      placement="left"
      title={
        <PanelHeading
          icon={menu ? undefined : History}
          title={menu ? operatorName(session) : d.client + " · Transactions"}
        />
      }
      closable={{ placement: "end" }}
      extra={
        <>
          {menu && !!session.handoffs?.length && (
            <Button
              type="text"
              icon={<History size={17} />}
              onClick={() => openHandoff("history")}
            >
              Handoff history
            </Button>
          )}
          <Button
            type="text"
            icon={menu ? undefined : <ListChecks size={17} />}
            onClick={openDecisions}
          >
            Decision history
          </Button>
        </>
      }
      onClose={close}
      size={menu ? "min(100vw, 480px)" : "min(100vw, 1120px)"}
      className={"desk-drawer " + screen}
      footer={
        menu && (
          <>
            <div className="menu-footer">
              <Button
                type="text"
                icon={<BookOpen size={17} />}
                onClick={() => openTool("Review guide")}
              >
                Review guide
              </Button>
              <Button
                type="primary"
                icon={<ListPlus size={18} />}
                onClick={() => openTool("Reorder queue")}
              >
                Reorder queue
              </Button>
            </div>
            <div
              className="menu-footer shift-controls"
              role="group"
              aria-label="Shift actions"
            >
              <Button
                type="text"
                icon={<ArrowRightLeft size={16} />}
                onClick={() => openHandoff("prepare")}
              >
                Hand over shift
              </Button>
              <Button
                type="text"
                icon={<CircleStop size={16} />}
                onClick={() => leave("End shift")}
              >
                End shift
              </Button>
              <Button
                type="text"
                icon={<LogOut size={16} />}
                onClick={() => leave("Sign out")}
              >
                Sign out
              </Button>
            </div>
          </>
        )
      }
    >
      <div className="drawer-inner" ref={content}>
        {menu ? (
          <>
            <div className="quick-actions">
              {actions.map(({ label, icon: Icon, run }) => (
                <Button
                  key={label}
                  type="text"
                  title={label === "Export CSV" ? "Download CSV" : undefined}
                  icon={<Icon size={20} />}
                  onClick={run}
                >
                  {label}
                </Button>
              ))}
            </div>
            <section>
              <div className="task-heading">
                <h3>Your activity</h3>
                <TimerDisplay label="Elapsed" start={session.activitySince} />
              </div>
              <div className="activity-options">
                {[
                  "Working on requests",
                  "1-1 meeting",
                  "Training",
                  "Meal / break",
                  "Research",
                ].map((a) => (
                  <Button
                    key={a}
                    type="text"
                    aria-pressed={session.activity === a}
                    icon={
                      session.activity === a ? <Check size={15} /> : undefined
                    }
                    onClick={() => {
                      if (a === "Meal / break") {
                        close();
                        update({ paused: true, pausedAt: Date.now() });
                        return;
                      }
                      if (a !== session.activity)
                        update({ activity: a, activitySince: Date.now() });
                    }}
                  >
                    {a}
                  </Button>
                ))}
              </div>
            </section>
            <section>
              <div className="task-heading">
                <h3>
                  <Button
                    className="queue-heading"
                    type="link"
                    icon={<ArrowRight size={16} />}
                    iconPlacement="end"
                    onClick={openQueue}
                  >
                    Live queue
                  </Button>
                </h3>
                <small>Demo shift · {shiftTime(shiftStartedAt(session))}</small>
              </div>
              <div className="queue-counts" aria-label="My queue" role="group">
                <Tag variant="filled">
                  Active <strong>{session.queue.length}</strong>
                </Tag>
                <Tag variant="filled" className="skipped">
                  Skipped <strong>{deferred}</strong>
                </Tag>
                <Tag variant="filled" className="approved">
                  Approved <strong>{approved}</strong>
                </Tag>
                <Tag variant="filled" className="declined">
                  Declined <strong>{declined}</strong>
                </Tag>
              </div>
              <p className="queue-amount">
                Approved amount <strong>{money(total)} USD</strong>
              </p>
            </section>
            <section>
              <div className="task-heading">
                <h3>Team workload</h3>
                <small>Sample data · 23.08.2025 13:53</small>
              </div>
              <Segmented<Task>
                block
                options={(Object.keys(tasks) as Task[]).map((t) => ({
                  value: t,
                  label: t + " " + workloadTotal(Object.values(tasks[t])),
                }))}
                value={task}
                onChange={setTask}
              />
              <Collapse
                ghost
                expandIconPlacement="end"
                activeKey={group}
                onChange={(keys) => expand(keys.slice(-1))}
                items={paymentGroups.map(({ method, providers }) => ({
                  key: method,
                  label: (
                    <span className="task-method">
                      <ProviderIcon provider={providers[0]} size={17} />
                      {method}
                    </span>
                  ),
                  extra: (
                    <strong>
                      {workloadTotal(
                        providers.map((provider) => tasks[task][provider]),
                      )}
                    </strong>
                  ),
                  children: (
                    <WorkloadDetails
                      task={task}
                      method={method}
                      providers={providers}
                    />
                  ),
                }))}
              />
            </section>
            <section>
              <div className="task-heading">
                <h3>{d.client} · Recent transactions</h3>
                <Button
                  type="link"
                  iconPlacement="end"
                  icon={<ArrowRight size={16} />}
                  onClick={() => {
                    select("All requests");
                    show("requests");
                  }}
                >
                  View all
                </Button>
              </div>
              <div className="recent-list">
                {rows.slice(0, 7).map((r) => (
                  <Button
                    type="text"
                    key={r.id}
                    onClick={() => {
                      select(r.kind as Tab);
                      show("requests");
                      setHighlight(r.id);
                    }}
                  >
                    <span className="recent-row">
                      <span>{r.id}</span>
                      <span data-status={r.status}>{r.status}</span>
                      <strong>{money(r.amount)} USD</strong>
                      <ChevronRight size={15} />
                    </span>
                  </Button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            <div className="requests-head">
              <div>
                <strong>{d.client}</strong>{" "}
                <span>
                  {d.customerId} · {d.trading}
                </span>
              </div>
              <Tag color="success">Verified</Tag>
              <Tag>Partner</Tag>
              <Button
                type="text"
                icon={<ArrowLeft size={16} />}
                onClick={close}
              >
                Back to request
              </Button>
            </div>
            <div className="history-tools">
              <Segmented<Tab>
                block
                options={["All requests", "Deposits", "Withdrawals"]}
                value={tab}
                onChange={select}
              />
              <div className="status-filters">
                <Checkbox
                  indeterminate={
                    allowed.length > 0 && allowed.length < statuses.length
                  }
                  checked={allowed.length === statuses.length}
                  onChange={(e) => filter(e.target.checked ? statuses : [])}
                >
                  All statuses
                </Checkbox>
                <Checkbox.Group
                  options={statuses}
                  value={allowed}
                  onChange={filter}
                />
              </div>
            </div>
            <div className="request-table">
              <Table<HistoryRow>
                rowKey="id"
                pagination={false}
                showSorterTooltip={false}
                dataSource={visible}
                rowClassName={(r) =>
                  r.id === highlight ? "selected-request" : ""
                }
                onRow={(row) => ({
                  onClick: () => view(row),
                  style: { cursor: "pointer" },
                })}
                locale={{
                  emptyText:
                    tab === "Withdrawals" && !withdrawals[d.id]?.length ? (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={"No withdrawals for " + d.client}
                      />
                    ) : (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="No matching requests"
                      >
                        <Button type="link" onClick={() => filter(statuses)}>
                          Reset filters
                        </Button>
                      </Empty>
                    ),
                }}
                columns={[
                  {
                    title: "Request",
                    dataIndex: "id",
                    render: (id, r) => (
                      <div className="history-identity">
                        <Button type="link">{id}</Button>
                        <small>
                          {r.kind === "Deposits" ? "Deposit" : "Withdrawal"}
                          <span className="mobile-provider">
                            {" "}
                            · {r.provider}
                          </span>
                        </small>
                        <small className="mobile-date">{r.date}</small>
                      </div>
                    ),
                  },
                  {
                    title: "Payment date",
                    dataIndex: "date",
                    responsive: ["lg"],
                  },
                  {
                    title: "From",
                    responsive: ["lg"],
                    render: (_, r) =>
                      r.kind === "Deposits" ? r.provider : d.trading,
                  },
                  {
                    title: "To account",
                    responsive: ["lg"],
                    render: (_, r) =>
                      r.kind === "Deposits" ? d.trading : r.provider,
                  },
                  {
                    title: "Status",
                    dataIndex: "status",
                    responsive: ["sm"],
                    render: (v) => <span data-status={v}>{v}</span>,
                  },
                  {
                    title: "Response",
                    responsive: ["lg"],
                    render: (_, r) =>
                      r.status === "Declined" ? "Returned for review" : "—",
                  },
                  {
                    title: "Amount",
                    align: "right",
                    dataIndex: "amount",
                    sorter: (a, b) => a.amount - b.amount,
                    render: (v, r) => (
                      <div className="history-amount">
                        <strong>{money(v)} USD</strong>
                        <span className="mobile-status" data-status={r.status}>
                          {r.status}
                        </span>
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          </>
        )}
      </div>
      {detail && (
        <HistoryDetails
          row={detail}
          trading={d.trading}
          close={() => view(undefined)}
        />
      )}
    </Drawer>
  );
}
