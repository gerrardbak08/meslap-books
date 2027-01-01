# 메스랩북스 웹앱 (web/)

박상혁 목사의 말씀 묵상 13권(423편)을 휴대폰에서 읽는 전자책 앱.
저장소 루트의 `index.html`은 지금 운영 중인 기존 앱이다. 전환이 끝날 때까지 고치거나 지우지 않는다.

CLAUDE.md / DESIGN.md를 따라라. 토큰이나 컴포넌트에 없는 요소가 있으면 무조건 물어보고 진행해라.

## 명령

| 할 일 | 명령 |
|---|---|
| 개발 서버 | `npm run dev` |
| 검사 | `npm run typecheck`, `npm run lint`, `npm test` |
| 배포용 빌드 (웹) | `npm run build` |
| 아이폰 앱에 넣을 화면 만들기 | `npm run build:app` (결과는 `out/`) |
| 앱 화면을 서버 없이 미리 보기 | `node scripts/serve-app.mjs 3111` |
| 화면을 아이폰 앱 틀에 넣기 | `npx cap sync ios` (Node 24 이상) |
| 기존 앱에서 책 다시 가져오기 | `npm run import-books` |
| 아이콘 파일 다시 만들기 | `npm run make-icons` (모양과 색은 `scripts/make-icons.mjs`, DESIGN.md의 아이콘) |
| 표지 다시 만들기 | `npm run make-covers` (제목 줄과 영어 낱말은 `scripts/make-covers.mjs`, 색은 `globals.css`의 책 색. Playwright가 있는 컴퓨터에서) |
| 명조 글꼴 다시 추리기 | `npm run make-fonts` (책에 새 글자가 생겼을 때. 빠진 글자는 `npm test`가 알려 준다) |

## 구조

- `content/`: 책 내용과 소개 글(`about.json`). 직접 고치지 말고 기존 앱(`../books/`, `../index.html`)을 고친 뒤 `import-books`를 실행한다. `npm test`가 원본과 글자 단위로 대조한다.
- `src/lib/books.ts`: 책 읽기(서버 전용). `src/lib/storage.ts`: 읽은 위치, 형광펜·메모·책갈피, 설정(기기에 저장).
- `src/lib/parts.ts`: 책을 부로 끊어 읽기. 원고의 큰 묶음(`chapters`) 하나가 한 부다. "4부 7편 중 3편" 같은 표시와 제목, 부제 나누기도 여기 있다.
- `src/lib/roles.ts`: 블로그 원고의 줄이 말씀인지, 출처인지, 차례인지 가려 모양을 정한다(`src/components/article-body.tsx`가 그린다). 글자는 바꾸지 않는다. 출처만 말씀 뒤로 옮겨 보여 주고, 블로그 머리글("박상혁 목사와 함께하는 신학 산책", "본문 |")만 화면에서 숨긴다.
- `src/components/reader.tsx`: 쪽 나누기와 넘기기, 형광펜·책갈피. `src/lib/text-position.ts`: 글 속 위치(`문단:글자`) 계산.
- `src/lib/sentences.ts`: 글을 문장으로 나누기. 본문은 문장마다 띄워 보여 준다.
- `src/lib/search.ts`: 본문 검색. 웹은 서버(`src/app/api/search`)가, 앱은 기기(`src/lib/find.ts`)가 찾는다.
- `src/lib/offline.ts`, `public/sw.js`: 인터넷 없이 읽기. 배포본마다 캐시를 따로 쓴다. 배포용 빌드에서만 켜진다.
- `public/covers/{slug}.webp`: 표지(480×720). 책을 추가하면 `globals.css`에 책 색을, `make-covers.mjs`에 표지 글을 넣고 표지와 글꼴을 다시 만든다. 빠뜨리면 `npm test`가 멈춘다.
- `src/lib/policy.ts`: 약관·정책 화면의 글(앱과 웹이 다르다). 로그인, 동기화, 결제처럼 받는 정보가 달라지는 기능을 넣을 때는 이 글과 `ios/App/App/PrivacyInfo.xcprivacy`(Apple이 읽는 개인정보 표시)부터 고친다.
- 글의 `id`는 기존 앱과 같다. 기존 기록을 옮길 때 쓰므로 바꾸지 않는다.

## 아이폰 앱

같은 화면을 두 가지로 만든다. 웹은 서버가 있고, 아이폰 앱은 책 13권을 모두 담아 서버 없이 열린다.

- `NEXT_PUBLIC_TARGET=app`이면 앱용이다. 코드에서는 `src/lib/target.ts`의 `IN_APP`으로 가른다.
- 파일 이름으로 한쪽에만 넣는다. `route.web.ts`는 웹에만, `route.app.ts`는 앱에만 들어간다.
- `ios/`: 아이폰 앱 틀(Capacitor). 앱 이름, 아이콘, 시작 화면, 주소에 맞는 화면 파일을 고르는 규칙(`ios/App/App/CapacitorView.swift`)이 있다. 이 규칙은 `scripts/app-routes.mjs`와 같아야 한다.
- 아이폰은 저장 공간이 모자라면 화면 쪽 저장소(localStorage)를 비울 수 있다. 그래서 앱에서는 `storage.ts`의 모든 기록과 화면 색을 아이폰 보관함에도 적고, 사라지면 되살린다(`src/lib/keep.ts`, `src/components/keep-records.tsx`). 기록은 `storage.ts`의 저장소로만 저장한다. localStorage에 직접 적으면 보관되지 않는다.
- 맥이 없어도 `.github/workflows/ios.yml`이 가상 아이폰에서 앱을 만들어 실행하고 화면을 찍는다(`scripts/ios-screens.sh`). 이어서 앱스토어에 올리는 것과 같은 모양(실제 아이폰용, 서명 없이)으로도 만들어 보고, 올릴 때 걸릴 것을 본다(`scripts/ios-device-build.sh`, 보는 항목은 `scripts/ios-bundle.mjs`).
- GitHub에 맥이 모자라면 실행이 15분쯤 기다리다 시작도 못 하고 취소된다. 그런 실행만 골라 한 번 더 청한다(`scripts/ios-unassigned.mjs`). 돌다가 실패한 실행은 다시 돌리지 않는다. 같은 가지에 새로 올린 것이 있을 때도 다시 청하지 않는다(옛 실행이 끝나야 새 실행이 시작한다).
- 화면을 찍을 때마다 화면 맨 위가 시계 밑으로 밀려 들어가지 않았는지 앱에 물어 가린다(`scripts/ios-insets.mjs`). 찍거나 묻기 전에는 화면이 다 그려졌는지를 앱 기록으로 확인한다. 정해 둔 시간만 기다리면 느린 맥(GitHub의 인텔 맥은 앱이 뜨는 데 20초 넘게 걸릴 때가 있다)에서 빈 화면을 찍고, 덜 뜬 화면을 밀린 것으로 잘못 가린다. 묻는 말에 답하는 코드는 `CapacitorView.swift`의 `#if DEBUG` 안에 있고, 올리는 앱에는 들어가지 않는다.
- 앱이 켜진 직후, 첫 화면이 그려지기 직전에 문서를 통째로 한 번 더 불러오면 여백이 화면에 전해지지 않아 그 뒤로 화면이 계속 밀린다(가상 아이폰 iOS 27.2에서 재어 확인). 그래서 시험에서는 찍을 화면을 처음부터 바로 연다(`-StartPath`). 예전 방법으로 열어 견주어 보는 실험은 `ios-screens.sh`를 `EXPERIMENT=1`로 부를 때만 한다(화면 엔진이나 Capacitor를 올린 뒤 다시 밀리면 쓴다). 앱 코드도 시작하자마자 문서를 새로 불러오지 않는다(새로 고침, `location` 바꾸기). 이쪽은 재어 보지 않았고 같은 일이 생길 수 있어 막아 두는 것이다. 화면은 라우터로 옮긴다.
- Apple이 밖에 내놓지 않은 기능(이름이 `_`로 시작하는 것)은 `#if DEBUG` 안에서만 쓰고, 쓰는 이름을 `ios-bundle.mjs`의 `TEST_ONLY_NAMES`에 적는다. 올릴 앱에 섞여 들어가면 심사에서 걸린다.
- Apple에 올리기(TestFlight)는 `.github/ios-upload.txt`에 청을 적어 `claude/`로 시작하는 가지에 올리면 GitHub의 맥이 한다(`.github/workflows/ios-upload.yml`, `scripts/ios-upload.sh`, 규칙은 `scripts/ios-upload.mjs`). 청은 `rehearse`(Apple에 보내지 않고 만들어 보기), `sign`(서명만 받아 보기), `upload`(TestFlight 내부 시험용으로 올리기)이고, 끝나면 `none`으로 되돌린다. 앱 이름과 앱 식별자는 한 번 올리면 바꿀 수 없으므로 처음 `sign`을 청하기 전에 앱 주인에게 확인받는다.
- 이 저장소와 GitHub의 실행 기록은 누구나 본다. Xcode와 Apple이 쓴 글에는 계정 주인의 이름과 팀 번호가 들어 있을 수 있어 실행 기록에 찍지 않는다. 올리는 스크립트는 자기가 쓴 글만 화면에 내보내고, 나머지는 이름과 번호를 가려 공개되지 않는 초안 릴리스(`ios-upload`)에만 올린다. Apple 키는 채팅이나 파일에 적지 않고 앱 주인이 GitHub의 Secrets에 직접 넣는다.
- 앱 식별자(`capacitor.config.ts`의 `appId`)는 앱스토어에 처음 올린 뒤에는 바꿀 수 없다. 올리기 전에 꼭 확인받는다.

## 단계

- P0 (완료): 서재, 목차, 읽기, 이어 읽기, 읽기 설정
- P1 (완료): 본문 검색, 형광펜·메모·책갈피와 "내 기록" 화면
- P2 (진행 중): 오프라인 읽기(완료), 아이폰 앱(진행 중), 소개·약관(화면 완료, 약관 글은 확인받기 전의 초안), 로그인과 기기 간 동기화(Supabase), 챌린지, 최근 묵상, 기존 앱에서 전환

한 번에 한 단계만 작업한다.
