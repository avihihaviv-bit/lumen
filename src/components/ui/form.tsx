import { Children, cloneElement, forwardRef, isValidElement, useId } from "react";
import { cn } from "@/lib/cn";

const field =
  "w-full rounded-xl border border-border bg-elevated px-3.5 text-sm text-fg placeholder:text-fg-subtle transition-colors focus:border-primary focus:outline-none focus:ring-4 focus:ring-[var(--ring)] disabled:opacity-60";

/** With dir="auto" an empty field turns left-to-right, so a Hebrew placeholder and the caret jump to the wrong side. */
const emptyDir = <T extends { dir?: string; value?: unknown }>(p: T): T => (p.dir === "auto" && p.value === "" ? { ...p, dir: undefined } : p);

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(field, "h-10", className)} {...emptyDir(props)} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(field, "py-2.5 min-h-24 leading-relaxed", className)} {...emptyDir(props)} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  return (
    <select ref={ref} className={cn(field, "h-10 pe-8", className)} {...props}>
      {children}
    </select>
  );
});

export function Label({ children, htmlFor, className }: { children: React.ReactNode; htmlFor?: string; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn("block text-sm font-medium mb-1.5", className)}>
      {children}
    </label>
  );
}

const FIELD_CONTROLS: unknown[] = ["input", "select", "textarea"];

/**
 * Label + control + hint/error. The label is tied to the control automatically: a single Input,
 * Select or Textarea child gets an id (unless it has one) and the hint/error as its description.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const auto = useId();
  const child = Children.count(children) === 1 && isValidElement(children) ? (children as React.ReactElement<Record<string, unknown>>) : null;
  const isControl = !!child && (FIELD_CONTROLS.includes(child.type) || child.type === Input || child.type === Select || child.type === Textarea || (typeof child.type !== "string" && "min" in child.props));
  const id = htmlFor ?? (isControl ? ((child!.props.id as string | undefined) ?? auto) : undefined);
  const noteId = hint || error ? `${id ?? auto}-note` : undefined;
  const control = isControl
    ? cloneElement(child!, {
        id,
        "aria-describedby": [child!.props["aria-describedby"], noteId].filter(Boolean).join(" ") || undefined,
        "aria-invalid": error ? true : child!.props["aria-invalid"],
      })
    : children;
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      {control}
      {hint && !error && (
        <p id={noteId} className="text-xs text-fg-subtle mt-1">
          {hint}
        </p>
      )}
      {error && (
        <p id={noteId} className="text-xs text-danger mt-1" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: React.ReactNode;
  id?: string;
}) {
  return (
    <label htmlFor={id} className="flex items-center gap-2.5 cursor-pointer text-sm select-none">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded accent-[var(--primary)]"
      />
      {label}
    </label>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {description && <div className="text-xs text-fg-muted mt-0.5">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "hit relative h-6 w-11 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-muted",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
            checked ? "start-[22px]" : "start-0.5",
          )}
        />
      </button>
    </div>
  );
}
