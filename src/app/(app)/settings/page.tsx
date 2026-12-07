import { Settings } from "lucide-react";
import { requireUser } from "@/server/auth";
import { PageHeader } from "@/components/ui/misc";
import { SettingsClient } from "@/components/settings/settings-client";
import { LinkButton } from "@/components/ui/button";
import { isAdmin } from "@/server/admin";
import { AIKeysCard } from "@/components/settings/ai-keys";
import { db } from "@/db";
import { userAiKeys } from "@/db/schema";
import { eq } from "drizzle-orm";

export const metadata = { title: "הגדרות" };

export default async function SettingsPage() {
  const u = await requireUser();
  const p = u.prefs;
  const savedKeys = await db.select({ provider: userAiKeys.provider, last4: userAiKeys.last4 }).from(userAiKeys).where(eq(userAiKeys.userId, u.id));
  return (
    <div>
      <PageHeader title="הגדרות" icon={<Settings className="h-5 w-5" />} actions={<>{isAdmin(u.email) && <LinkButton href="/admin/ai" variant="soft">ניהול ספקי AI</LinkButton>}<LinkButton href="/onboarding" variant="outline">הרצת ההגדרה הראשונית שוב</LinkButton></>} />
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <AIKeysCard saved={savedKeys} />
      </div>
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
