import Image from "next/image";
import { cn } from "@/lib/utils";

type Props = { slug: string; title: string; className?: string; eager?: boolean };

/** 글이나 버튼 곁에 제목이 이미 있으면 title을 비워 두 번 읽히지 않게 한다. */
export function BookCover({ slug, title, className, eager }: Props) {
  return (
    <Image
      src={`/covers/${slug}.webp`}
      alt={title}
      width={480}
      height={720}
      unoptimized
      priority={eager}
      className={cn("book-cover h-auto shrink-0 rounded-sm bg-surface", className)}
    />
  );
}
