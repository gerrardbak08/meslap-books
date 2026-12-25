# 메스랩북스 웹앱 (web/)

박상혁 목사의 말씀 묵상 13권(423편)을 휴대폰에서 읽는 전자책 앱.
저장소 루트의 `index.html`은 지금 운영 중인 기존 앱이다. 전환이 끝날 때까지 고치거나 지우지 않는다.

CLAUDE.md / DESIGN.md를 따라라. 토큰이나 컴포넌트에 없는 요소가 있으면 무조건 물어보고 진행해라.

## 명령

| 할 일 | 명령 |
|---|---|
| 개발 서버 | `npm run dev` |
| 검사 | `npm run typecheck`, `npm run lint`, `npm test` |
| 배포용 빌드 | `npm run build` |
| 기존 앱에서 책 다시 가져오기 | `npm run import-books` |

## 구조

- `content/`: 책 내용. 직접 고치지 말고 `../books/`를 고친 뒤 `import-books`를 실행한다. `npm test`가 원본과 글자 단위로 대조한다.
- `src/lib/books.ts`: 책 읽기(서버 전용). `src/lib/storage.ts`: 읽은 위치, 형광펜·메모·책갈피, 설정(기기에 저장).
- `src/components/reader.tsx`: 쪽 나누기와 넘기기, 형광펜·책갈피. `src/lib/text-position.ts`: 글 속 위치(`문단:글자`) 계산.
- `src/lib/search.ts`, `src/app/api/search`: 본문 검색.
- `src/lib/offline.ts`, `public/sw.js`: 인터넷 없이 읽기. 배포본마다 캐시를 따로 쓴다. 배포용 빌드에서만 켜진다.
- `public/covers/{slug}.webp`: 표지(480×720). 책을 추가하면 표지도 넣는다.
- 글의 `id`는 기존 앱과 같다. 기존 기록을 옮길 때 쓰므로 바꾸지 않는다.

## 단계

- P0 (완료): 서재, 목차, 읽기, 이어 읽기, 읽기 설정
- P1 (완료): 본문 검색, 형광펜·메모·책갈피와 "내 기록" 화면
- P2 (진행 중): 오프라인 읽기(완료), 로그인과 기기 간 동기화(Supabase), 소개·약관, 챌린지, 최근 묵상, 기존 앱에서 전환

한 번에 한 단계만 작업한다.
