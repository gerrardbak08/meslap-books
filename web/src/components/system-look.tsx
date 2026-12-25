"use client";

import type { SystemBarsStyle } from "@capacitor/core";
import { useTheme } from "next-themes";
import { useEffect } from "react";
import { systemLookFor } from "@/lib/system-look";

/** 아이폰 앱에서, 고른 화면 색을 아이폰에 알린다. 맨 위 시계 글자색과 자판 색이 여기에 맞춰진다. */
export function SystemLook() {
  const { theme } = useTheme();

  useEffect(() => {
    // 앱 틀과 이야기하는 코드는 앱에서만 받도록 여기에서 불러온다.
    import("@capacitor/core")
      .then(({ SystemBars }) => SystemBars.setStyle({ style: systemLookFor(theme) as SystemBarsStyle }))
      .catch(() => {});
  }, [theme]);

  return null;
}
