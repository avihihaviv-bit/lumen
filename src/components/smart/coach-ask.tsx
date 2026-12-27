import Link from "next/link";
import { MessageCircleHeart } from "lucide-react";

/** Pointer to the existing AI coach chat, which now also sees the Smart Study results. */
export function CoachAsk() {
  return (
    <Link href="/coach" className="card flex items-center gap-3 p-4 transition-colors hover:bg-subtle">
      <MessageCircleHeart className="h-6 w-6 text-primary" />
      <div>
        <p className="font-semibold">לשאול את מאמן הלמידה</p>
        <p className="text-sm text-fg-muted">המאמן רואה את התוצאות שלך, ממליץ על שיטה לכל נושא ונותן רמזים הדרגתיים — לא את התשובה מיד.</p>
      </div>
    </Link>
  );
}
