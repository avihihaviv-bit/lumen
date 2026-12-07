"use client";
import { useActionState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/misc";
import { guestLoginAction, type AuthState } from "@/server/actions/auth";

export function GuestButton({ size = "lg", className }: { size?: "md" | "lg"; className?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(() => guestLoginAction(), undefined);
  return (
    <form action={action} className={className}>
      {state?.error && <Alert tone="danger" title={state.error} className="mb-3" />}
      <Button type="submit" size={size} variant="soft" className="w-full" loading={pending}>
        <Sparkles className="h-4 w-4" /> כניסה מהירה כאורח
      </Button>
      <p className="mt-1.5 text-center text-xs text-fg-subtle">בלי אימייל וסיסמה · עם נתוני דוגמה</p>
    </form>
  );
}
