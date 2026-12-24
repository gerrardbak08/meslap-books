"use client";

import { useTheme } from "next-themes";
import { useId, useSyncExternalStore, type ReactNode } from "react";
import { settingsStore, type ReaderSettings } from "@/lib/storage";
import { cn } from "@/lib/utils";

type Option<T> = { value: T; label: string; sample?: ReactNode };

const SIZES: Option<number>[] = [
  { value: 0, label: "가장 작게", sample: <span className="text-sm">가</span> },
  { value: 1, label: "보통", sample: <span className="text-lg">가</span> },
  { value: 2, label: "크게", sample: <span className="text-xl">가</span> },
  { value: 3, label: "더 크게", sample: <span className="text-2xl">가</span> },
  { value: 4, label: "가장 크게", sample: <span className="text-3xl">가</span> },
];
const FONTS: Option<ReaderSettings["font"]>[] = [
  { value: "batang", label: "바탕체", sample: <span className="font-book text-lg">바탕체</span> },
  { value: "gothic", label: "고딕체", sample: <span className="text-lg">고딕체</span> },
];
const MODES: Option<ReaderSettings["mode"]>[] = [
  { value: "page", label: "페이지 넘기기" },
  { value: "scroll", label: "아래로 스크롤" },
];
const THEMES: (Option<string> & { className?: string })[] = [
  { value: "system", label: "자동" },
  { value: "light", label: "밝게", className: "light" },
  { value: "paper", label: "종이", className: "paper" },
  { value: "dark", label: "어둡게", className: "dark" },
];

function Choice<T extends string | number>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: (Option<T> & { className?: string })[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{title}</legend>
      <div className="flex gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex-1 cursor-pointer rounded-lg border-2 border-border has-checked:border-primary has-checked:font-bold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-label={option.label}
            />
            <span
              className={cn(
                "flex h-12 items-center justify-center rounded-md bg-background text-foreground",
                option.className,
              )}
            >
              {option.sample ?? option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const noSubscription = () => () => {};

export function ReadingSettings() {
  const settings = settingsStore.use();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(noSubscription, () => true, () => false);
  const change = (patch: Partial<ReaderSettings>) => settingsStore.update((s) => ({ ...s, ...patch }));

  return (
    <div className="flex flex-col gap-5">
      <Choice title="글자 크기" options={SIZES} value={settings.size} onChange={(size) => change({ size })} />
      <Choice title="글꼴" options={FONTS} value={settings.font} onChange={(font) => change({ font })} />
      <Choice title="화면 색" options={THEMES} value={mounted ? theme : undefined} onChange={setTheme} />
      <Choice title="넘기는 방식" options={MODES} value={settings.mode} onChange={(mode) => change({ mode })} />
    </div>
  );
}
