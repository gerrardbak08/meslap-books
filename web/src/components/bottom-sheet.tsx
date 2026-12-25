"use client";

import { X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Button } from "@/components/ui/button";

type Props = { ref: Ref<HTMLDialogElement>; title: string; onClose?: () => void; children: ReactNode };

export function BottomSheet({ ref, title, onClose, children }: Props) {
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-app rounded-t-xl border-t bg-background text-foreground backdrop:bg-black/40"
    >
      <div className="pb-safe">
        <div className="px-5 pt-3 pb-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold">{title}</h2>
            <form method="dialog" className="-mr-2">
              <Button type="submit" variant="ghost" size="icon" aria-label="닫기">
                <X aria-hidden className="size-6" />
              </Button>
            </form>
          </div>
          {children}
        </div>
      </div>
    </dialog>
  );
}
