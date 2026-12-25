import type { Mark } from "@/lib/storage";

export const MARK_STYLE: Record<Mark["color"], { label: string; className: string }> = {
  yellow: { label: "노랑", className: "bg-mark-yellow" },
  green: { label: "초록", className: "bg-mark-green" },
  pink: { label: "분홍", className: "bg-mark-pink" },
};
