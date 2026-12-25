/** 앱에서 고른 화면 색에 맞는 아이폰 모양. 값은 앱 틀(Capacitor SystemBars)이 받는 이름이다. */
export type SystemLook = "DARK" | "LIGHT" | "DEFAULT";

export function systemLookFor(theme: string | undefined): SystemLook {
  if (theme === "dark") return "DARK";
  if (theme === "light" || theme === "paper") return "LIGHT";
  return "DEFAULT";
}
