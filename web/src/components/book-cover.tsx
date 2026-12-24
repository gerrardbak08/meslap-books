import {
  Anchor,
  Bird,
  BookOpen,
  Church,
  Cross,
  Flame,
  FlameKindling,
  HandHeart,
  House,
  Lamp,
  Star,
  Triangle,
  User,
  type LucideIcon,
} from "lucide-react";
import { shelfKind } from "@/lib/shelves";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  dove: Bird,
  lamp: Lamp,
  flame: Flame,
  home: House,
  hands: HandHeart,
  book: BookOpen,
  trinity: Triangle,
  dust: User,
  cross: Cross,
  anchor: Anchor,
  fire: FlameKindling,
  pillar: Church,
  star: Star,
};

const COLORS = {
  life: "bg-cover-life",
  community: "bg-cover-community",
  doctrine: "bg-cover-doctrine",
};

export function BookCover({ series, motif }: { series: string; motif: string }) {
  const Icon = ICONS[motif] ?? BookOpen;
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-16 w-12 shrink-0 items-center justify-center rounded-sm text-cover-foreground",
        COLORS[shelfKind(series)],
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} />
    </span>
  );
}
