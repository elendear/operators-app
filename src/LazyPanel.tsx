import { Component, lazy, Suspense, type ComponentType } from "react";
import { Spin } from "antd";
import { AlertTriangle } from "lucide-react";
import { DeskModal } from "./DeskModal";

export function lazyPanel<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
) {
  // A rejected React.lazy promise stays rejected. Share successful imports
  // across openings, but start a new load after a failure.
  let Panel = lazy(load);
  return class LazyPanel extends Component<P & { dismiss: () => void }> {
    state = { failed: false };
    static getDerivedStateFromError() {
      return { failed: true };
    }
    componentDidCatch() {
      Panel = lazy(load);
    }
    render() {
      const { dismiss, ...props } = this.props;
      if (this.state.failed) {
        return (
          <DeskModal
            icon={AlertTriangle}
            title="Couldn’t open panel"
            okText="Try again"
            cancelText="Close panel"
            onCancel={dismiss}
            onOk={() => this.setState({ failed: false })}
          >
            Check your connection and try again. Your work is still open.
          </DeskModal>
        );
      }
      const Content: ComponentType<P> = Panel as ComponentType<P>;
      return (
        <Suspense fallback={<Spin fullscreen delay={200} />}>
          <Content {...(props as P)} />
        </Suspense>
      );
    }
  };
}
