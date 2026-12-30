/** 한 칸이 한 편인 진도 줄. 읽은 편은 채우고, 읽는 중인 편은 반만 채운다. 글자로 된 진도 옆에만 쓴다. */
export function PartProgress({ ids, finished, current }: { ids: string[]; finished: string[]; current: string }) {
  return (
    <div aria-hidden className="flex flex-1 gap-0.75">
      {ids.map((id) => (
        <span key={id} className="h-1 flex-1 overflow-hidden rounded-full bg-border">
          <span
            className="block h-full bg-accent"
            style={{ width: finished.includes(id) ? "100%" : id === current ? "50%" : 0 }}
          />
        </span>
      ))}
    </div>
  );
}
