"use client";
import { AlertTriangle } from "lucide-react";
import { Button, LinkButton } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto max-w-lg p-10 text-center">
      <AlertTriangle className="mx-auto h-10 w-10 text-warning" />
      <h1 className="mt-4 text-xl font-bold">משהו השתבש</h1>
      <p className="mt-2 text-sm text-fg-muted">אירעה שגיאה בטעינת העמוד. הנתונים שלך שמורים.</p>
      {error.digest && <p className="mt-1 text-[11px] text-fg-subtle" dir="ltr">ref: {error.digest}</p>}
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={reset}>ניסיון נוסף</Button>
        <LinkButton href="/dashboard" variant="outline">ללוח הבקרה</LinkButton>
      </div>
    </div>
  );
}
