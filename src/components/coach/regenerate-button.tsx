"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { regenerateTodayPlan } from "@/server/actions/plan";

export function RegenerateButton() {
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const toast = useToast();
  return (
    <Button
      variant="outline"
      size="sm"
      loading={loading}
      onClick={async () => {
        setLoading(true);
        const r = await regenerateTodayPlan({});
        setLoading(false);
        if (!r.ok) return toast({ tone: "error", title: r.error });
        toast({ tone: "success", title: "התוכנית עודכנה לפי הנתונים העדכניים" });
        router.refresh();
      }}
    >
      <RefreshCw className="h-4 w-4" /> עדכון התוכנית
    </Button>
  );
}
