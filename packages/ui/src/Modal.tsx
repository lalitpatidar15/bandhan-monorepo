"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  closeable?: boolean;
}

const sizeClass = { sm: "", md: "bhn-modal-md", lg: "bhn-modal-lg", xl: "bhn-modal-xl" };

export function Modal({ open, onClose, title, children, footer, size = "sm", closeable = true }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const titleId = useId();
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const dialog = dialogRef.current;
    const focusableElements = () => Array.from(
      dialog?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    ).filter((element) => element.getClientRects().length > 0);

    (focusableElements()[0] || dialog)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && closeable) {
        closeRef.current?.();
        return;
      }

      if (event.key !== "Tab") return;
      const focusable = focusableElements();
      if (!focusable.length) {
        event.preventDefault();
        dialog?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open, closeable]);

  if (!open) return null;

  return createPortal(
    <div
      className="bhn-modal-overlay"
      onMouseDown={(e) => {
        if (closeable && e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className={["bhn-modal", sizeClass[size]].filter(Boolean).join(" ")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title != null ? titleId : undefined}
        aria-label={title == null ? "Dialog" : undefined}
        tabIndex={-1}
      >
        {title != null || closeable ? (
          <div className="bhn-modal-header">
            <h2 id={titleId} className="bhn-modal-title">{title}</h2>
            {closeable ? (
              <button type="button" className="bhn-modal-close" onClick={onClose} aria-label="Close">
                <X size={18} />
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="bhn-modal-body">{children}</div>
        {footer ? <div className="bhn-modal-footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
