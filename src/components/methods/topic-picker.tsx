"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/form";

export function TopicPicker({ topics }: { topics: { id: string; name: string; subjectName: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <Select
      value={sp.get("topic") ?? ""}
      onChange={(e) => router.push(`${pathname}${e.target.value ? `?topic=${e.target.value}` : ""}`)}
      className="max-w-xs"
      aria-label="נושא"
    >
      <option value="">בחירת נושא…</option>
      {topics.map((t) => (
        <option key={t.id} value={t.id}>
          {t.subjectName} · {t.name}
        </option>
      ))}
    </Select>
  );
}
