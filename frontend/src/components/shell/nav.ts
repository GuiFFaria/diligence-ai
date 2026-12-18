import {
  FileSearch,
  FolderOpen,
  ListChecks,
  MessageSquareText,
  Scale,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Disabled items show a "coming soon" tooltip. */
  soon?: boolean;
  /** Shows the number of results waiting in the review queue. */
  queueCount?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Ask", href: "/", icon: MessageSquareText },
  { label: "Data room", href: "/data-room", icon: FolderOpen, soon: true },
  { label: "Extraction", href: "/extraction", icon: FileSearch },
  { label: "Review queue", href: "/review", icon: ListChecks, queueCount: true },
  { label: "Evals", href: "/evals", icon: Scale, soon: true },
];
