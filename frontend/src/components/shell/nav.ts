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
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Ask", href: "/", icon: MessageSquareText },
  { label: "Data room", href: "/data-room", icon: FolderOpen, soon: true },
  { label: "Extraction", href: "/extraction", icon: FileSearch, soon: true },
  { label: "Review queue", href: "/review", icon: ListChecks, soon: true },
  { label: "Evals", href: "/evals", icon: Scale, soon: true },
];
