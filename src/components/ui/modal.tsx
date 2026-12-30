"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  askFirst,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  /** A form: after something was typed, Escape, the X and a click outside ask before throwing it away. */
  askFirst?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Selecting text in a field and letting go outside it isn't a click on the background.
  const downOutside = useRef(false);
  const typed = useRef(false);
  const leave = () => {
    if (askFirst && typed.current && !confirm("לסגור בלי לשמור? מה שכתבת כאן יימחק.")) return;
    onClose();
  };
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
    if (!open) typed.current = false;
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={() => {
        // The browser reports a close a moment later; by then the dialog may be open again.
        // A dialog closed by the page itself (open is already false) must not report a second close.
        if (!open || ref.current?.open) return;
        // A second Escape in a row closes the dialog without the event below, so it asks here.
        leave();
        // The page kept it open (work in progress, or the student answered "stay"): show it again.
        setTimeout(() => {
          const d = ref.current;
          if (d && isOpen.current && !d.open) d.showModal();
        });
      }}
      onCancel={(e) => {
        // Closing the file window inside the dialog sends the same event.
        if (e.target !== ref.current) return;
        e.preventDefault();
        leave();
      }}
      onInput={() => {
        typed.current = true;
      }}
      onPointerDown={(e) => {
        downOutside.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && downOutside.current) leave();
      }}
      aria-label={title}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-2xl border border-border bg-elevated p-0 text-fg shadow-[var(--shadow-lg)] backdrop:bg-black/40 backdrop:backdrop-blur-sm open:animate-pop",
        { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl" }[size],
      )}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <h2 className="font-semibold">{title}</h2>
            <button type="button" onClick={leave} className="hit rounded-lg p-1.5 text-fg-muted hover:bg-subtle" aria-label="סגירה">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4 scrollbar-thin">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
