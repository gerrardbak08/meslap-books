import { titlePieces } from "@/lib/parts";

/** 글 제목. 차례 이름("지침 1")과 부제는 작게, 제목에만 밑줄을 긋는다. 글자는 원문 그대로 담아 위치가 어긋나지 않는다. */
export function ArticleTitle({ title }: { title: string }) {
  return (
    <h1 data-unit="title">
      {titlePieces(title).map(({ role, text }) =>
        role === "gap" ? (
          <span key={text} hidden>
            {text}
          </span>
        ) : (
          <span key={role} className={role === "main" ? "title-line" : "title-side"}>
            {text}
          </span>
        ),
      )}
    </h1>
  );
}
