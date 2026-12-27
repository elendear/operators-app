import { Button, Input, Select, Tag, Tooltip } from "antd";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, CreditCard, Landmark, Wallet } from "lucide-react";
import { money, paymentGroups, paymentMethod, type Provider } from "./data";

export function CopyText({ value }: { value: string }) {
  const [feedback, setFeedback] = useState<"copied" | "manual">();
  const copied = feedback === "copied";
  const manual = feedback === "manual";
  const button = useRef<HTMLButtonElement>(null);
  const instructions =
    "Copy failed. Press Ctrl+C or ⌘C, or right-click and choose Copy.";
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    const previousFocus = document.activeElement;
    try {
      await navigator.clipboard.writeText(value);
      if (!button.current) return;
      clearTimeout(timer.current);
      setFeedback("copied");
      timer.current = setTimeout(() => setFeedback(undefined), 1500);
    } catch {
      if (!button.current || document.activeElement !== previousFocus) return;
      clearTimeout(timer.current);
      setFeedback("manual");
    }
  }
  return (
    <span className="copy-control">
      <Button
        ref={button}
        type="link"
        className="copy-text"
        icon={
          copied ? (
            <Check className="copy-success" size={14} aria-hidden />
          ) : (
            <Copy size={14} aria-hidden />
          )
        }
        iconPlacement="end"
        aria-label={"Copy " + value}
        data-copied={copied}
        tabIndex={manual ? -1 : undefined}
        onClick={copy}
      >
        {value}
      </Button>
      <span className="sr-only" role="status">
        {copied && "Copied"}
      </span>
      {manual && (
        <Tooltip open title={instructions} placement="bottom" trigger={[]}>
          <Input
            autoFocus
            readOnly
            size="small"
            className="manual-copy"
            aria-label="Copy manually"
            value={value}
            onFocus={(event) => event.target.select()}
            onBlur={() => setFeedback(undefined)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                button.current?.focus();
              }
            }}
          />
        </Tooltip>
      )}
    </span>
  );
}
function parseAmount(value: string) {
  const text = value.trim();
  const number = Number(text.replaceAll(",", ""));
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(text) ||
    number <= 0 ||
    number > 99999999999
  )
    return null;
  return number;
}

export function AmountField({
  preview,
  amount,
  save,
  onValidity,
}: {
  preview: (value: number | null | undefined) => void;
  amount: number;
  save: (amount: number) => void;
  onValidity: (valid: boolean) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  function commit(value: string) {
    const number = parseAmount(value);
    if (number === null) {
      onValidity(false);
      setError(
        "Enter 0.01–99,999,999,999 USD with up to 2 decimal places, e.g. 1,250.50.",
      );
      return;
    }
    onValidity(true);
    preview(undefined);
    save(number);
    setError("");
    setDraft(null);
  }
  return (
    <>
      <Input
        id="deposit-amount"
        size="large"
        status={error ? "error" : undefined}
        className="desk-input amount-input"
        aria-label="Amount in USD"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "amount-error" : "amount-summary"}
        inputMode="decimal"
        value={draft ?? money(amount)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          setDraft(e.target.value);
          preview(parseAmount(e.target.value));
          setError("");
        }}
        onBlur={(e) => {
          if (draft !== null) commit(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            preview(undefined);
            onValidity(true);
            setDraft(null);
            setError("");
          }
        }}
      />
      {error && (
        <span className="field-error" id="amount-error" role="alert">
          {error}
        </span>
      )}
    </>
  );
}
const options = [
  "Returning client",
  "New account",
  "Email verified",
  "Mobile user",
  "Desktop user",
  "Bank transfers",
  "Monthly deposits",
  "Paperless",
  "Multi-currency",
  "Standard account",
  "Joint account",
  "Account linked",
  "Weekly deposits",
  "App alerts",
  "Email updates",
];
export function defaultTags(index: number) {
  return [options[index], options[index + 5], options[index + 11]];
}
export function TagSelect({
  tags,
  change,
}: {
  tags: string[];
  change: (tags: string[]) => void;
}) {
  return (
    <Select
      className="tag-field"
      id="client-tags"
      mode="multiple"
      aria-label="Client tags"
      placeholder="Add tags…"
      value={tags}
      options={options.map((value) => ({ value, label: value }))}
      onChange={change}
      virtual={false}
      allowClear
      showSearch
      styles={{ popup: { root: { minWidth: "min(225px, 68vw)" } } }}
      tagRender={({ label, value, onClose }) => (
        <Tag
          closable={{ "aria-label": "Remove " + value }}
          onClose={onClose}
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
        >
          {label}
        </Tag>
      )}
    />
  );
}

const methodIcons = {
  "Bank transfer": Landmark,
  "Card payment": CreditCard,
  "Digital wallet": Wallet,
};

export function ProviderIcon({
  provider,
  size = 18,
}: {
  provider: Provider;
  size?: number;
}) {
  const Icon = methodIcons[paymentMethod(provider)];
  return <Icon size={size} aria-hidden />;
}

export function ProviderSelect({
  value,
  change,
}: {
  value: Provider;
  change: (provider: Provider) => void;
}) {
  return (
    <div className="provider-select">
      <label className="caption" htmlFor="provider">
        Payment provider
      </label>
      <Select<Provider>
        id="provider"
        size="large"
        aria-label="Payment provider"
        prefix={<ProviderIcon provider={value} />}
        value={value}
        onChange={change}
        virtual={false}
        listHeight={320}
        options={paymentGroups.map(({ method, providers }) => ({
          label: method,
          options: providers.map((name) => ({ value: name, label: name })),
        }))}
      />
    </div>
  );
}
