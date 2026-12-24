import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-base font-semibold disabled:opacity-40",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground active:opacity-80",
        cover: "bg-cover-foreground text-cover active:opacity-80 focus-visible:outline-cover-foreground",
        ghost: "text-foreground active:bg-surface",
      },
      size: {
        default: "h-12 px-5",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button type="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
