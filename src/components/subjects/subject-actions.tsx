"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SubjectFormModal, type SubjectDraft } from "./subject-form";
import { deleteSubject } from "@/server/actions/curriculum";
import { useToast } from "@/components/ui/toast";

export function SubjectActions({ subject }: { subject: SubjectDraft & { id: string } }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const remove = async () => {
    if (!confirm(`למחוק את "${subject.name}" וכל הנושאים שבו? הפעולה אינה הפיכה.`)) return;
    const r = await deleteSubject({ id: subject.id });
    if (!r.ok) return toast({ tone: "error", title: r.error });
    router.push("/subjects");
    router.refresh();
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil className="h-4 w-4" /> עריכה
      </Button>
      <Button variant="ghost" onClick={remove} className="text-danger">
        <Trash2 className="h-4 w-4" /> מחיקה
      </Button>
      {open && <SubjectFormModal open onClose={() => setOpen(false)} initial={subject} />}
    </>
  );
}
