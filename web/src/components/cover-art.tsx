import type { ReactNode } from "react";

/** 책마다 주제를 도형 하나로 옮긴 표지 그림. 100x150 표지의 아래쪽을 쓴다. */
const SHAPES: Record<string, ReactNode> = {
  // 언덕 너머로 이어지는 길
  dove: (
    <>
      <path d="M0 150V108C24 92 70 90 100 102V150Z" opacity=".45" />
      <path d="M8 150C26 130 66 130 60 115C57 107 47 105 49 94.5L53 94.5C54 104 73 105 78 115C86 131 58 134 60 150Z" />
    </>
  ),
  // 발 앞을 비추는 등불
  lamp: (
    <>
      <path d="M50 104 96 150H4Z" opacity=".55" />
      <circle cx="50" cy="102" r="12" />
    </>
  ),
  // 문을 닫고 기도하는 골방에 드는 빛
  hands: (
    <>
      <path d="M34 128V98A16 16 0 0 1 66 98V128Z" />
      <path d="M34 131H66L92 150H8Z" opacity=".5" />
    </>
  ),
  // 겹겹이 열린 교회의 문
  flame: (
    <>
      <path d="M12 150V126A38 38 0 0 1 88 126V150Z" opacity=".5" />
      <path d="M28 150V128A22 22 0 0 1 72 128V150Z" />
      <path d="M42 150V131A8 8 0 0 1 58 131V150Z" className="text-cover" fill="currentColor" />
    </>
  ),
  // 나란히 선 두 집
  home: (
    <>
      <path d="M52 150V124L73 107 94 124V150Z" opacity=".6" />
      <path d="M8 150V113L35 90 62 113V150Z" />
      <path d="M28 150V130H42V150Z" className="text-cover" fill="currentColor" />
    </>
  ),
  // 펼친 성경
  book: (
    <>
      <path d="M48 104 8 92V136L48 148Z" />
      <path d="M52 104 92 92V136L52 148Z" opacity=".6" />
    </>
  ),
  // 하나로 겹친 세 원
  trinity: (
    <g opacity=".6">
      <circle cx="50" cy="104" r="19" />
      <circle cx="36" cy="127" r="19" opacity=".8" />
      <circle cx="64" cy="127" r="19" opacity=".8" />
    </g>
  ),
  // 흙으로 빚은 사람
  dust: (
    <>
      <circle cx="50" cy="101" r="13" />
      <path d="M16 150A34 32 0 0 1 84 150Z" opacity=".6" />
    </>
  ),
  cross: <path d="M44 84H56V106H78V118H56V150H44V118H22V106H44Z" />,
  // 위에서 내려온 은혜를 받는 그릇
  anchor: (
    <>
      <circle cx="50" cy="98" r="10" />
      <path d="M14 114H86A36 32 0 0 1 14 114Z" opacity=".6" />
    </>
  ),
  // 불의 혀처럼 갈라진 불꽃
  fire: (
    <>
      <path d="M50 84C64 102 70 114 70 128A20 20 0 0 1 30 128C30 114 36 102 50 84Z" />
      <path d="M18 108C26 119 29 126 29 134A11 11 0 0 1 7 134C7 126 10 119 18 108Z" opacity=".6" />
      <path d="M82 108C90 119 93 126 93 134A11 11 0 0 1 71 134C71 126 74 119 82 108Z" opacity=".6" />
    </>
  ),
  // 진리의 기둥과 터
  pillar: (
    <>
      <path d="M10 94H90V103H10ZM10 141H90V150H10Z" />
      <path d="M18 103H30V141H18ZM44 103H56V141H44ZM70 103H82V141H70Z" opacity=".6" />
    </>
  ),
  // 땅끝에서 밝아 오는 아침
  star: (
    <>
      <path d="M20 128A30 30 0 0 1 80 128Z" />
      <path d="M0 133H100V139H0ZM0 144H100V150H0Z" opacity=".6" />
    </>
  ),
};

export function CoverArt({ motif, className }: { motif: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 150" fill="currentColor" className={className}>
      {SHAPES[motif]}
    </svg>
  );
}
