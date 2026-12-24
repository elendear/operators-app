import { DeskModal } from "./DeskModal";
import { Button, Checkbox, Form, Input, Radio, Select } from "antd";
import { Check, SkipForward, X } from "lucide-react";
import { useShiftTime } from "./shift";
import { useEffect, useState } from "react";
import {
  money,
  type ApprovalBasis,
  validDelay,
  type DecisionInput,
  type Deposit,
  type Details,
  type Outcome,
} from "./data";

const declineReasons = [
  "Payer mismatch",
  "Incorrect payment amount",
  "Incorrect payment details",
  "Missing or unreadable receipt",
  "Duplicate deposit",
  "Payment not received",
  "Other",
].map((value) => ({ value, label: value }));

const skipReasons = [
  "Waiting for payment confirmation",
  "Waiting for client response",
  "Missing payment details",
  "Additional review needed",
  "Technical issue",
  "Other",
].map((value) => ({ value, label: value }));

function validMinutes(value: string) {
  return /^\d+$/.test(value) && validDelay(Number(value), Date.now());
}

function ReturnPreview({ minutes }: { minutes: string }) {
  const shiftTime = useShiftTime();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => tick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!validMinutes(minutes)) return null;
  return (
    <small>
      Returns to the end of the queue at{" "}
      {shiftTime(now + Number(minutes) * 60000)} shift time.
    </small>
  );
}

export default function DecisionDialog({
  outcome,
  deposit,
  details,
  submit,
  warnings,
  processing,
  failed,
  unavailable,
  attachment,
  page,
  close,
}: {
  warnings: string[];
  processing: boolean;
  failed?: boolean;
  unavailable?: boolean;
  attachment?: { id: string; name: string };
  page?: number;
  outcome: Outcome;
  deposit: Deposit;
  details: Details;
  submit: (input: DecisionInput) => void;
  close: () => void;
}) {
  const [form] = Form.useForm<{
    basis: ApprovalBasis["kind"];
    verified?: boolean;
    reason: string;
    comment?: string;
    minutes: string;
  }>();
  const minutes = Form.useWatch("minutes", form);
  const decline = outcome === "Declined";
  const skip = outcome === "Skipped";
  const requested = details.requestedAmount ?? deposit.amount;
  const source = Form.useWatch("basis", form);
  const chooseSource = outcome === "Approved" && (attachment || failed);
  const action = skip ? "Skip" : decline ? "Decline" : "Approve";
  const actions = (
    <div className="decision-actions dialog-actions">
      <Button type="text" onClick={close}>
        Cancel
      </Button>
      <Button
        htmlType="submit"
        form="decision-form"
        iconPlacement={skip ? "end" : "start"}
        disabled={outcome === "Approved" && processing}
        type={skip ? "primary" : undefined}
        color={skip ? undefined : decline ? "danger" : "green"}
        variant={skip ? undefined : "solid"}
        icon={
          skip ? (
            <SkipForward size={16} />
          ) : decline ? (
            <X size={16} />
          ) : (
            <Check size={16} />
          )
        }
      >
        {action} deposit
      </Button>
    </div>
  );
  return (
    <DeskModal
      icon={skip ? SkipForward : decline ? X : Check}
      centered={skip}
      onCancel={close}
      afterOpenChange={(open) => {
        if (
          open &&
          (decline || skip) &&
          !document.activeElement?.closest(".ant-modal-body")
        )
          form.getFieldInstance("reason")?.focus();
      }}
      title={action + " deposit " + deposit.id}
      className={
        chooseSource ? "decision-dialog document-approval" : "decision-dialog"
      }
      footer={chooseSource ? actions : null}
      width={520}
    >
      <div className="decision-summary">
        <div>
          <strong>{deposit.client}</strong>
          <small>
            {details.provider} · {deposit.trading}
          </small>
          {requested !== details.amount && (
            <small>Requested · {money(requested)} USD</small>
          )}
        </div>
        <strong>{money(details.amount)} USD</strong>
      </div>
      {outcome === "Approved" && warnings.length > 0 && (
        <section className="approval-review" role="alert">
          <strong>Review before approving</strong>
          <p>
            Original {deposit.documents[0].label.toLowerCase()} ·{" "}
            {deposit.receiptId}
          </p>
          <ul>
            {warnings.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>Cancel to correct the request or approve it as entered.</p>
        </section>
      )}
      <Form
        form={form}
        layout="vertical"
        name="decision"
        id="decision-form"
        scrollToFirstError={{ focus: true }}
        initialValues={skip ? { minutes: "15" } : undefined}
        onFinish={({ reason, comment, minutes, basis, verified }) => {
          const note = comment?.trim() || undefined;
          if (skip) {
            submit({
              outcome: "Skipped",
              reason,
              minutes: Number(minutes),
              comment: note,
            });
            return;
          }
          if (basis === "attachment" && (!attachment || !verified)) return;
          submit(
            decline
              ? { outcome: "Declined", reason, comment: note }
              : {
                  outcome: "Approved",
                  comment: note,
                  basis:
                    basis === "attachment" && attachment
                      ? {
                          kind: "attachment",
                          id: attachment.id,
                          verified: true,
                        }
                      : { kind: "original" },
                },
          );
        }}
      >
        {chooseSource && (
          <>
            <Form.Item
              name="basis"
              label="Approval based on"
              extra={
                unavailable
                  ? "Preview unavailable. Cancel to retry or open the original, then confirm you checked it."
                  : failed
                    ? "A file could not be processed. Cancel to retry or choose an available document."
                    : "Automatic checks use only the original document."
              }
              rules={[
                { required: true, message: "Choose the document you checked." },
              ]}
            >
              <Radio.Group className="approval-source">
                <Radio value="original">
                  {unavailable && "I verified the original file · "}
                  Original {deposit.documents[0].label.toLowerCase()} ·{" "}
                  {deposit.receiptId}
                </Radio>
                {attachment && (
                  <Radio value="attachment">
                    Reviewed attachment · {attachment.name} · #
                    {attachment.id.slice(0, 8)}
                    {page && " · Page " + page}
                  </Radio>
                )}
              </Radio.Group>
            </Form.Item>
            {source === "attachment" && (
              <Form.Item
                name="verified"
                valuePropName="checked"
                preserve={false}
                rules={[
                  {
                    validator: (_, value) =>
                      value
                        ? Promise.resolve()
                        : Promise.reject(
                            new Error(
                              "Verify the attachment before approving.",
                            ),
                          ),
                  },
                ]}
              >
                <Checkbox>I verified this attachment manually</Checkbox>
              </Form.Item>
            )}
          </>
        )}
        {(decline || skip) && (
          <Form.Item
            name="reason"
            label={skip ? "Skip reason" : "Decline reason"}
            rules={[
              {
                required: true,
                message:
                  "Select a reason to " +
                  action.toLowerCase() +
                  " this deposit.",
              },
            ]}
          >
            <Select
              placeholder="Select a reason"
              options={skip ? skipReasons : declineReasons}
              virtual={false}
            />
          </Form.Item>
        )}
        {skip && (
          <div className="skip-delay">
            <Form.Item
              name="minutes"
              label="Return to queue in"
              rules={[
                { required: true, message: "Enter a delay in minutes." },
                {
                  validator: (_, value) =>
                    !value || validMinutes(value)
                      ? Promise.resolve()
                      : Promise.reject(
                          new Error(
                            "Enter a positive whole number of minutes.",
                          ),
                        ),
                },
              ]}
            >
              <Input inputMode="numeric" suffix="min" autoComplete="off" />
            </Form.Item>
            <div role="group" aria-label="Quick delays">
              {[5, 15, 30, 60].map((value) => (
                <Button
                  key={value}
                  size="small"
                  aria-pressed={Number(minutes) === value}
                  type={Number(minutes) === value ? "primary" : "text"}
                  onClick={() => form.setFieldValue("minutes", String(value))}
                >
                  {value === 60 ? "1 hour" : value + " min"}
                </Button>
              ))}
            </div>
            <ReturnPreview minutes={minutes} />
          </div>
        )}
        <Form.Item
          name="comment"
          label="Internal comment (optional)"
          extra="Saved in the request history. The client won’t see this comment."
        >
          <Input.TextArea
            rows={3}
            autoSize={{ minRows: 3, maxRows: 6 }}
            placeholder="Add context for other operators…"
          />
        </Form.Item>
        {!chooseSource && actions}
      </Form>
    </DeskModal>
  );
}
