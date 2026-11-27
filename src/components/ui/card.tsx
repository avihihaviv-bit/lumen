import { cn } from "@/lib/cn";

export function Card({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("card p-5", className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  icon,
  action,
  subtitle,
  className,
}: {
  title: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  subtitle?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3 mb-4", className)}>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <span className="grid place-items-center h-8 w-8 shrink-0 rounded-lg bg-primary-soft text-primary">{icon}</span>
        )}
        <div className="min-w-0">
          <h2 className="font-semibold text-[15px] leading-tight truncate">{title}</h2>
          {subtitle && <p className="text-xs text-fg-muted mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function StatTile({
  label,
  value,
  hint,
  icon,
  tone = "primary",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "primary" | "accent" | "warning" | "success" | "danger";
}) {
  const tones = {
    primary: "bg-primary-soft text-primary",
    accent: "bg-accent-soft text-accent",
    warning: "bg-warning-soft text-warning",
    success: "bg-success-soft text-success",
    danger: "bg-danger-soft text-danger",
  };
  return (
    <div className="card p-4 flex items-center gap-3.5">
      {icon && <span className={cn("grid place-items-center h-11 w-11 rounded-xl shrink-0", tones[tone])}>{icon}</span>}
      <div className="min-w-0">
        <div className="text-xs text-fg-muted">{label}</div>
        <div className="text-xl font-bold tabular-nums leading-tight">{value}</div>
        {hint && <div className="text-xs text-fg-subtle mt-0.5 truncate">{hint}</div>}
      </div>
    </div>
  );
}
