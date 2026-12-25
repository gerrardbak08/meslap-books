/**
 * 아이폰은 저장 공간이 모자라면 앱 화면 쪽 저장소(localStorage)를 비울 수 있다.
 * 그래서 앱에서는 같은 기록을 아이폰 보관함에도 적어 두고, 화면 쪽에서 사라지면 되살린다.
 */
export type Vault = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
};
type Local = Pick<Storage, "getItem" | "setItem">;

export function createKeeper(local: Local, vault: Vault, keys: readonly string[]) {
  // 보관함에 적는 일은 한 줄로 세운다. 먼저 한 일이 먼저 끝나야 마지막 기록이 남는다.
  let line: Promise<unknown> = Promise.resolve();
  const inLine = <T>(work: () => Promise<T>) => {
    const done = line.then(work);
    line = done.catch(() => {});
    return done;
  };

  return {
    /**
     * 앱을 열 때 한 번 부른다. 화면 쪽에서 사라진 기록은 보관함에서 되살리고,
     * 보관함과 다른 기록은 보관함에 적는다. 되살린 기록의 열쇠를 돌려준다.
     */
    start: () =>
      inLine(async () => {
        const restored: string[] = [];
        for (const key of keys) {
          try {
            const here = local.getItem(key);
            const kept = await vault.get(key);
            if (here === null && kept !== null) {
              local.setItem(key, kept);
              restored.push(key);
            } else if (here !== null && here !== kept) {
              await vault.set(key, here);
            }
          } catch {
            // 보관함을 못 쓰더라도 앱은 화면 쪽 저장소만으로 계속 움직인다.
          }
        }
        return restored;
      }),

    /** 기록이 바뀌었을 때 부른다. 지금 값을 보관함에 적는다. 실패해도 다음에 바뀔 때 다시 적는다. */
    keep: (key: string) =>
      inLine(async () => {
        const value = keys.includes(key) ? local.getItem(key) : null;
        if (value !== null) await vault.set(key, value);
      }).catch(() => {}),
  };
}
