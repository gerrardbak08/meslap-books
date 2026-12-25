"use client";

import { useEffect } from "react";
import { prepareOffline } from "@/lib/offline";

export function OfflineSetup() {
  useEffect(() => {
    // 인터넷이 끊긴 채 열었으면 다음에 열 때 다시 준비한다.
    prepareOffline().catch(() => {});
  }, []);
  return null;
}
