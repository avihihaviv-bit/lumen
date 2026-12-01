import { Settings } from "lucide-react";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";
import { SettingsClient } from "@/components/settings/settings-client";
import { LinkButton } from "@/components/ui/button";
import { isAdmin } from "@/server/admin";

export const metadata = { title: "הגדרות" };

export default async function SettingsPage() {
  const u = await requireUser();
  const p = u.prefs;
  return (
    <div>
      <PageHeader title="הגדרות" icon={<Settings className="h-5 w-5" />} actions={<>{isAdmin(u.email) && <LinkButton href="/admin/ai" variant="soft">ניהול ספקי AI</LinkButton>}<LinkButton href="/onboarding" variant="outline">הרצת ההגדרה הראשונית שוב</LinkButton></>} />
      <SettingsClient
        email={u.email}
        name={u.name}
        grade={p.grade ?? ""}
        locale={p.locale === "en" ? "en" : "he"}
        theme={p.theme}
        timezone={p.timezone}
        dailyGoal={p.dailyGoalMinutes}
        availability={p.availability}
        goals={p.learningGoals}
        style={p.learningStyle}
        notifications={p.notifications}
      />
    </div>
  );
}
