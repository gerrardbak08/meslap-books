import { CoverArt } from "@/components/cover-art";
import { shelfKind } from "@/lib/shelves";
import { cn } from "@/lib/utils";

type Props = { title: string; series: string; motif: string; className?: string };

export function BookCover({ title, series, motif, className }: Props) {
  return (
    <span
      data-shelf={shelfKind(series)}
      className={cn("book-cover relative block aspect-2/3 overflow-hidden rounded-sm bg-cover text-cover-foreground", className)}
    >
      <CoverArt motif={motif} className="absolute inset-0 size-full text-cover-shape" />
      <span className="book-cover-title relative block font-book font-bold">{title}</span>
    </span>
  );
}
