import { Button, Form, Input, Select } from "antd";
import { ArrowRight, FilePenLine } from "lucide-react";
import { DeskModal } from "./DeskModal";
import {
  correctionCommentLimit,
  money,
  type CorrectionNote,
  type Deposit,
  type Details,
} from "./data";

const reasons = [
  "Receipt amount mismatch",
  "Bank statement verified",
  "Client confirmed the amount",
  "Data entry error",
  "Fee adjustment",
  "Other",
].map((value) => ({ value, label: value }));

export function CorrectionDialog({
  deposit,
  details,
  close,
  save,
}: {
  deposit: Deposit;
  details: Details;
  close: () => void;
  save: (note: CorrectionNote) => void;
}) {
  const [form] = Form.useForm<CorrectionNote>();
  const reason = Form.useWatch("reason", form);
  const comment = Form.useWatch("comment", form)?.trim() || undefined;
  const prior = details.correction;
  const requested = details.requestedAmount ?? deposit.amount;
  const changed = reason !== prior?.reason || comment !== prior?.comment;
  return (
    <DeskModal
      title={"Amount correction · " + deposit.id}
      icon={FilePenLine}
      width={500}
      centered
      onCancel={close}
      afterOpenChange={(open) => {
        // A fast click or paste can reach the comment before the modal settles.
        if (open && !document.activeElement?.closest(".ant-modal-body"))
          form.getFieldInstance("reason")?.focus();
      }}
    >
      <div className="correction-summary">
        <div>
          <small>Requested amount</small>
          <strong>{money(requested)} USD</strong>
        </div>
        <ArrowRight size={18} aria-hidden />
        <div>
          <small>Corrected amount</small>
          <strong>{money(details.amount)} USD</strong>
        </div>
        {prior && prior.previous !== requested && (
          <small>Previous amount · {money(prior.previous)} USD</small>
        )}
      </div>
      <Form
        form={form}
        name="amount-correction"
        layout="vertical"
        initialValues={{ reason: prior?.reason, comment: prior?.comment }}
        onFinish={save}
        scrollToFirstError={{ focus: true }}
      >
        <Form.Item name="reason" label="Correction reason (optional)">
          <Select
            placeholder="Select a reason"
            options={reasons}
            allowClear
            virtual={false}
          />
        </Form.Item>
        <Form.Item
          name="comment"
          label="Internal comment (optional)"
          rules={[
            {
              max: correctionCommentLimit,
              message: "Shorten the comment to 500 characters before saving.",
            },
          ]}
          extra="Saved in the request history."
        >
          <Input.TextArea
            placeholder="What did you verify?"
            rows={3}
            count={{ show: true, max: correctionCommentLimit }}
          />
        </Form.Item>
        <div className="dialog-actions">
          <Button type="text" onClick={close}>
            Cancel
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            disabled={!changed || (!reason && !comment)}
          >
            Save details
          </Button>
        </div>
      </Form>
    </DeskModal>
  );
}
