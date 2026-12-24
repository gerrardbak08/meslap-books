"use client";

import { useTheme } from "next-themes";
import { useId, useSyncExternalStore } from "react";
import { settingsStore, type ReaderSettings } from "@/lib/storage";

const THEMES = [
  { value: "system", label: "자동" },
  { value: "light", label: "밝게" },
  { value: "paper", label: "종이" },
  { value: "dark", label: "어둡게" },
];
const MODES: { value: ReaderSettings["mode"]; label: string }[] = [
  { value: "page", label: "페이지 넘기기" },
  { value: "scroll", label: "아래로 스크롤" },
];
const SIZES = [
  { value: 0, label: "1", spoken: "가장 작게" },
  { value: 1, label: "2", spoken: "보통" },
  { value: 2, label: "3", spoken: "크게" },
  { value: 3, label: "4", spoken: "더 크게" },
  { value: 4, label: "5", spoken: "가장 크게" },
];

function Choice<T extends string | number>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: { value: T; label: string; spoken?: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-muted-foreground">{title}</legend>
      <div className="flex rounded-lg bg-surface p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-md text-base font-medium text-muted-foreground has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-label={option.spoken}
            />
            {option.label}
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

  return (
    <div className="flex flex-col gap-6">
      <Choice
        title="글자 크기"
        options={SIZES}
        value={settings.size}
        onChange={(size) => settingsStore.update((s) => ({ ...s, size }))}
      />
      <Choice
        title="읽는 방식"
        options={MODES}
        value={settings.mode}
        onChange={(mode) => settingsStore.update((s) => ({ ...s, mode }))}
      />
      <Choice title="화면 색" options={THEMES} value={mounted ? theme : undefined} onChange={setTheme} />
    </div>
  );
}
