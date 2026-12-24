import { Button, Tooltip } from "antd";
import { money, type Deposit } from "./data";

type Entry = Deposit["previous"][number];

export function DepositChart({
  entries,
  open,
}: {
  entries: Entry[];
  open: (entry: Entry) => void;
}) {
  if (!entries.length) return null;
  const peak = Math.max(...entries.map((item) => item.amount));
  return (
    <div className="chart-space">
      <figure className="deposit-chart">
        <figcaption className="caption">Recent amounts · USD</figcaption>
        <div className="bars">
          {entries
            .slice()
            .reverse()
            .map((entry) => {
              const amount = entry.amount.toLocaleString("en-US");
              const label = [
                entry.id,
                entry.date,
                entry.status,
                money(entry.amount) + " USD",
              ].join(" · ");
              return (
                <Tooltip
                  key={entry.id}
                  title={label}
                  trigger={["hover", "focus"]}
                >
                  <Button type="text" onClick={() => open(entry)}>
                    <span
                      className="bar"
                      data-result={entry.status}
                      style={{ height: (entry.amount / peak) * 100 + "%" }}
                    >
                      <span>{amount}</span>
                    </span>
                    <span className="bar-date">{entry.date.slice(0, 5)}</span>
                    <span className="sr-only">
                      USD · {entry.id} · {entry.status} · {entry.date}
                    </span>
                  </Button>
                </Tooltip>
              );
            })}
        </div>
      </figure>
    </div>
  );
}
