import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

/** 서버에서 만든 화면에는 없는, 이 기기만 아는 값을 그려도 되는지 */
export const useMounted = () => useSyncExternalStore(noSubscription, () => true, () => false);
