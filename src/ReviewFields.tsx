import { Button, Input, Select, Tag } from "antd";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, CreditCard, Landmark, Wallet } from "lucide-react";
import { money, paymentGroups, paymentMethod, type Provider } from "./data";

export function CopyText({ value }: { value: string }) {
  const [feedback, setFeedback] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("Copied");
    } catch {
      setFeedback("Copy failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFeedback(""), 1500);
  }
  return (
    <Button
      type="link"
      className="copy-text"
      icon={
        feedback === "Copied" ? (
          <Check className="copy-success" size={14} aria-hidden />
        ) : (
          <Copy size={14} aria-hidden />
        )
      }
      iconPlacement="end"
      aria-label={"Copy " + value}
      data-copied={feedback === "Copied"}
      aria-live="polite"
      onClick={copy}
    >
      {feedback || value}
    </Button>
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
