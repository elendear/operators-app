import { Modal, type ModalProps } from "antd";
import type { LucideIcon } from "lucide-react";
import "./overlays.css";

export function PanelHeading({
  icon: Icon,
  title,
}: {
  icon?: LucideIcon;
  title: string;
}) {
  return (
    <span className="overlay-heading">
      {Icon && <Icon size={20} aria-hidden />}
      {title}
    </span>
  );
}

export function DeskModal({
  icon,
  title,
  className = "",
  ...props
}: Omit<ModalProps, "title"> & { icon?: LucideIcon; title: string }) {
  return (
    <Modal
      open
      footer={props.onOk ? undefined : null}
      transitionName=""
      className={`desk-modal ${className}`}
      title={<PanelHeading icon={icon} title={title} />}
      {...props}
    />
  );
}
