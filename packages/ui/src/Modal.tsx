"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useId, type ReactNode } from "react";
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
  const titleId = useId();

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && closeable) onClose?.();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="bhn-modal-backdrop" />
        <Dialog.Content
          className="bhn-modal-overlay"
          aria-labelledby={title != null ? titleId : undefined}
          aria-label={title == null ? "Dialog" : undefined}
          onEscapeKeyDown={(event) => {
            if (!closeable) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (!closeable) event.preventDefault();
          }}
        >
          <div className={["bhn-modal", sizeClass[size]].filter(Boolean).join(" ")}>
            {title != null || closeable ? (
              <div className="bhn-modal-header">
                {title != null ? <Dialog.Title id={titleId} className="bhn-modal-title">{title}</Dialog.Title> : null}
                {closeable ? (
                  <Dialog.Close asChild>
                    <button type="button" className="bhn-modal-close" aria-label="Close">
                      <X size={18} />
                    </button>
                  </Dialog.Close>
                ) : null}
              </div>
            ) : null}
            <div className="bhn-modal-body">{children}</div>
            {footer ? <div className="bhn-modal-footer">{footer}</div> : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
