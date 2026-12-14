import {
  cloneElement,
  forwardRef,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export interface FieldProps {
  label?: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Field({ label, required, hint, error, className = "", children }: FieldProps) {
  const controlId = useId();
  const hintId = useId();
  const errorId = useId();
  const isSharedControl = isValidElement(children) &&
    (children.type === Input || children.type === Select || children.type === Textarea);
  const isNativeControl = isValidElement(children) &&
    typeof children.type === "string" &&
    ["input", "select", "textarea"].includes(children.type);
  const isDirectControl = isSharedControl || isNativeControl;
  const childProps = isDirectControl
    ? children.props as {
        id?: string;
        required?: boolean;
        invalid?: boolean;
        "aria-describedby"?: string;
        "aria-invalid"?: boolean | "grammar" | "spelling";
      }
    : undefined;
  const inputId = childProps?.id || controlId;
  const describedBy = [
    childProps?.["aria-describedby"],
    error ? errorId : hint ? hintId : undefined,
  ].filter(Boolean).join(" ") || undefined;
  const accessibleChildren = isDirectControl
    ? cloneElement(children as ReactElement<{
        id?: string;
        required?: boolean;
        invalid?: boolean;
        "aria-describedby"?: string;
        "aria-invalid"?: boolean | "grammar" | "spelling";
      }>, {
        id: inputId,
        required: required || childProps?.required,
        "aria-describedby": describedBy,
        "aria-invalid": error ? true : childProps?.["aria-invalid"],
        ...(isSharedControl && error ? { invalid: true } : {}),
      })
    : children;

  return (
    <div className={["bhn-field", className].filter(Boolean).join(" ")}>
      {label ? (
        isDirectControl ? (
          <label htmlFor={inputId} className="bhn-field-label">
            {label}
            {required ? <span aria-hidden="true" style={{ color: "var(--bhn-error-600)" }}> *</span> : null}
          </label>
        ) : (
          <label className="bhn-field-label">
            {label}
            {required ? <span aria-hidden="true" style={{ color: "var(--bhn-error-600)" }}> *</span> : null}
            {children}
          </label>
        )
      ) : null}
      {label && !isDirectControl ? null : accessibleChildren}
      {error ? <span id={errorId} className="bhn-field-error" role="alert">{error}</span> : null}
      {hint && !error ? <span id={hintId} className="bhn-field-hint">{hint}</span> : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ invalid = false, className = "", ...rest }, ref) {
  return <input ref={ref} className={["bhn-input", invalid ? "bhn-input-error" : "", className].filter(Boolean).join(" ")} {...rest} />;
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ invalid = false, className = "", children, ...rest }, ref) {
  return (
    <select ref={ref} className={["bhn-select", invalid ? "bhn-select-error" : "", className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </select>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ invalid = false, className = "", ...rest }, ref) {
  return <textarea ref={ref} className={["bhn-textarea", invalid ? "bhn-textarea-error" : "", className].filter(Boolean).join(" ")} {...rest} />;
});