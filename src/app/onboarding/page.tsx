import { requireUser } from "@/server/auth";
import { OnboardingWizard } from "./wizard";

export const metadata = { title: "הגדרה ראשונית" };

export default async function OnboardingPage() {
  const user = await requireUser();
  return <OnboardingWizard initialName={user.name} />;
}
