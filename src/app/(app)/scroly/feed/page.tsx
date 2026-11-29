import { requireUser } from "@/server/auth";
import { LearningFeed } from "@/components/scroly/feed";

export const metadata = { title: "פיד למידה" };

export default async function FeedPage() {
  await requireUser();
  return <LearningFeed />;
}
