import { useLayoutEffect, useRef } from "react";
import "../workspace.css";

// Use the native top layer so long forms stay above the shell and trap focus.
export default function ModalFrame({ label, busy, onDismiss, children, wide = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    // Focus a stable control instead of the scroll container, which can disappear on resize.
    dialog.querySelector("button:enabled, input:enabled, select:enabled")?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={event => {
        event.preventDefault();
        if (!busy) onDismiss();
      }}
      className={"crm-popup crm-frame fixed inset-0 m-auto bg-transparent p-0 backdrop:bg-black/30" + (wide ? " crm-wide" : "")}
    >
      {children}
    </dialog>
  );
}
