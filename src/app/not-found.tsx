import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <div className="text-6xl font-bold text-primary">404</div>
        <h1 className="mt-3 text-xl font-semibold">העמוד לא נמצא</h1>
        <p className="mt-1 text-sm text-fg-muted">ייתכן שהקישור שגוי או שהתוכן נמחק.</p>
        <LinkButton href="/dashboard" className="mt-6">
          ללוח הבקרה
        </LinkButton>
      </div>
    </div>
  );
}
