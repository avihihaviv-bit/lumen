import {
  Mic,
  LayoutDashboard,
  Compass,
  MessageCircle,
  BookOpen,
  CalendarDays,
  Layers,
  ClipboardCheck,
  Library,
  NotebookPen,
  Search,
  FlaskConical,
  GraduationCap,
  Wand2,
  Smartphone,
  LineChart,
  Trophy,
  Settings,
  Heart,
  Languages,
  KeyRound,
  FolderKanban,
  ScrollText,
  SpellCheck,
  Atom,
  Sigma,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/i18n";

export type NavItem = { href: string; key: keyof Dictionary["nav"]; icon: LucideIcon };
export type NavGroup = { key: keyof Dictionary["nav"] | null; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    key: null,
    items: [
      { href: "/dashboard", key: "dashboard", icon: LayoutDashboard },
      { href: "/coach", key: "coach", icon: Compass },
      { href: "/tutor", key: "tutor", icon: MessageCircle },
    ],
  },
  {
    key: "groupLearn",
    items: [
      { href: "/flashcards", key: "flashcards", icon: Layers },
      { href: "/practice", key: "practice", icon: ClipboardCheck },
      { href: "/study", key: "smartStudy", icon: GraduationCap },
      { href: "/methods", key: "methods", icon: FlaskConical },
      { href: "/love-learning", key: "loveLearning", icon: Heart },
      { href: "/notebooks", key: "notebooks", icon: NotebookPen },
      { href: "/library", key: "library", icon: Library },
      { href: "/capture", key: "capture", icon: Mic },
      { href: "/research", key: "research", icon: Search },
    ],
  },
  {
    key: "groupPlan",
    items: [
      { href: "/subjects", key: "subjects", icon: BookOpen },
      { href: "/schedule", key: "schedule", icon: CalendarDays },
      { href: "/projects", key: "projects", icon: FolderKanban },
    ],
  },
  {
    key: "groupAcademies",
    items: [
      { href: "/english", key: "english", icon: Languages },
      { href: "/tanakh", key: "tanakh", icon: ScrollText },
      { href: "/lashon", key: "lashon", icon: SpellCheck },
      { href: "/math", key: "math", icon: Sigma },
      { href: "/physics", key: "physics", icon: Atom },
      { href: "/sat", key: "sat", icon: GraduationCap },
      { href: "/tricks", key: "tricks", icon: Wand2 },
      { href: "/scroly", key: "scroly", icon: Smartphone },
    ],
  },
  {
    key: "groupProgress",
    items: [
      { href: "/analytics", key: "analytics", icon: LineChart },
      { href: "/achievements", key: "achievements", icon: Trophy },
      { href: "/ai-keys", key: "aiKeys", icon: KeyRound },
      { href: "/settings", key: "settings", icon: Settings },
    ],
  },
];

export const MOBILE_TABS: NavItem[] = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboard },
  { href: "/coach", key: "coach", icon: Compass },
  { href: "/practice", key: "practice", icon: ClipboardCheck },
  { href: "/tutor", key: "tutor", icon: MessageCircle },
];
