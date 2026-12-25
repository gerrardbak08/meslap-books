"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";
import { createKeeper, type Vault } from "@/lib/keep";
import { onSave, STORE_KEYS } from "@/lib/storage";

/** 화면 색을 고르면 next-themes가 localStorage에 적는 열쇠 */
const THEME = "theme";

// 앱 틀과 이야기하는 코드는 앱에서만 받도록 쓸 때 불러온다.
// 플러그인(Preferences)을 약속의 결과로 넘기면 안 된다. 약속이 그 안의 then을 찾다가 오류가 난다.
const plugin = () => import("@capacitor/preferences");
/** 아이폰 보관함. 화면 쪽 저장소와 달리 아이폰이 저장 공간을 정리할 때 지우지 않는다. */
const vault: Vault = {
  get: async (key) => (await (await plugin()).Preferences.get({ key })).value,
  set: async (key, value) => (await plugin()).Preferences.set({ key, value }),
};

let keeper: ReturnType<typeof createKeeper> | undefined;
const getKeeper = () => (keeper ??= createKeeper(localStorage, vault, [...STORE_KEYS, THEME]));

/** 아이폰 앱에서, 기록과 설정을 아이폰 보관함에도 적어 두고 화면 쪽에서 사라졌으면 되살린다. */
export function KeepRecords() {
  const { theme } = useTheme();

  useEffect(() => {
    void getKeeper()
      .start()
      .then((restored) => {
        // 다른 창에서 바뀐 것처럼 알려서, 저장소와 화면 색이 되살린 값을 다시 읽게 한다.
        for (const key of restored) {
          window.dispatchEvent(new StorageEvent("storage", { key, newValue: localStorage.getItem(key) }));
        }
      });
    return onSave((key) => void getKeeper().keep(key));
  }, []);

  useEffect(() => {
    void getKeeper().keep(THEME);
  }, [theme]);

  return null;
}
