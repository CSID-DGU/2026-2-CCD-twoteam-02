# 회의실 화면 공유 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 회의실에서 한 명이 화면을 공유하면 북쪽 벽 TV에 모두에게 보이고, 크게 보기로 줌처럼 공유 화면 + 움직이는 아바타 얼굴 칸을 본다 (#305).

**Architecture:** 지금 회의 음성 연결(`VoiceMesh`, 참석자끼리 WebRTC 메시)에 영상 통로를 하나 더 얹고 `replaceTrack` 으로 켜고 끈다. 누가 공유 중인지는 회의 방 상태(`PresenceState.screen`)로 알린다. 크게 보기의 얼굴 칸은 회의실 Canvas 하나에서 사람마다 작은 카메라로 잘라 그린다(scissor).

**Tech Stack:** React 19, React Three Fiber, three, WebRTC(`getDisplayMedia`), Supabase Realtime(지금 회의 방). 새 라이브러리 없음.

**Spec:** `docs/superpowers/specs/2026-12-04-meeting-screen-share-design.md`

## Global Constraints

- 새 라이브러리·DB 마이그레이션·`relay/` 변경 없음.
- 화면 영상은 서버로 보내거나 저장하지 않는다. `getDisplayMedia` 는 `audio: false`, `selfBrowserSurface: 'exclude'`. 모니터 전체 허용.
- 기준값(화질·비트레이트·칸 주기·TV 크기)은 파일 위쪽 이름 붙인 상수.
- 판정·배치 계산은 `src/meeting/screenLogic.ts` 순수 함수.
- 코드 주석은 한국어. 테스트 도구가 없으므로 순수 로직은 esbuild 로 묶어 node 로 확인하는 일회용 스크립트(스크래치 폴더, 저장소에 넣지 않음).
- 커밋하지 않는다(사용자가 VS Code 에서 확인 후 "올려줘").
- 각 Task 끝: `npm run lint` 와 `npm run build` 통과.

## Review Focus

1. 옛 화면(영상 통로 모름)과 새 화면이 같은 회의에 있을 때 음성이 그대로 이어져야 한다 → Task 3 에서 `scr` 없는 상대에게 영상 통로를 만들지 않음을 코드로 확인.
2. 공유 중에 새 참석자가 들어오면 그 사람 TV에도 바로 보여야 한다 → Task 3 `call`/offer 받기에서 현재 화면 트랙을 끼움.
3. 공유자가 브라우저 "공유 중지"를 누르거나 회의를 나가거나 창을 닫으면 모두의 TV가 꺼져야 한다 → Task 4 `ended` 처리, Task 5 TV 는 상태(`screen`)와 참석자 목록 기준.
4. 둘이 거의 동시에 공유를 시작하면 한 명만 남아야 한다 → Task 1 `shouldYield` 검사.
5. 크게 보기 중 M·L·Enter(채팅)는 되고 WASD·둘러보기는 멈춰야 한다 → Task 6 키 처리.

---

### Task 1: 순수 로직 `screenLogic.ts`

**Files:**
- Create: `src/meeting/screenLogic.ts`

**Interfaces:**
- Produces:
  - `type Sharer = { userId: string; since: number }`
  - `currentSharer(people: { userId: string; screen?: number }[]): Sharer | null` — `screen` 이 있는 사람 중 `since` 가 가장 이른 사람(같으면 userId 가 작은 쪽).
  - `shouldYield(myId: string, mySince: number, people: { userId: string; screen?: number }[]): Sharer | null` — 나보다 먼저(또는 같은 시각에 userId 가 작은) 공유한 다른 사람이 있으면 그 사람, 없으면 null.
  - `fitRect(srcW: number, srcH: number, boxW: number, boxH: number): { w: number; h: number }` — 비율 유지해 상자 안에 가장 크게.
  - `tileColumns(count: number): number` — 4명 이하 1열, 그 이상 2열.
  - 상수: `SCREEN_MAX_FPS = 15`, `SCREEN_MAX_W = 1920`, `SCREEN_MAX_H = 1080`, `SCREEN_MAX_BITRATE = 1_200_000`(상대 한 명당 bps), `TILE_HZ = 15`, `TV_W = 2.4`, `TV_Y = 1.75`(화면 가운데 높이).

- [ ] Step 1: 스크래치 검사 스크립트 작성: `currentSharer([])===null`, `[{a,screen:200},{b,screen:100}]` → b, 같은 시각이면 userId 작은 쪽, `shouldYield('b',200,[a:100,b:200])` → a, `shouldYield('a',100,…)` → null, `fitRect(1920,1080,800,800)` → {800,450}, `fitRect(1000,2000,800,800)` → {400,800}, `tileColumns(4)=1`, `tileColumns(5)=2`.
- [ ] Step 2: 구현 후 `npx --no-install esbuild … --bundle --platform=node` 로 묶어 node 실행, 모두 통과.

### Task 2: 상태 칸 `screen`·`scr`

**Files:**
- Modify: `src/realtime/participants.ts` (PresenceState), `src/realtime/sendLogic.ts:74` (`changedEnough`), `src/realtime/liveStates.ts` (`listFieldsChanged`)

**Interfaces:**
- Produces: `PresenceState.screen?: number` (공유 시작 시각 ms, 공유 중일 때만), `PresenceState.scr?: 1` (영상 통로를 아는 화면, 회의실에서만 실음).

- [ ] Step 1: 두 칸 추가(주석 포함), `changedEnough`·`listFieldsChanged` 에 `screen`·`scr` 비교 추가.
- [ ] Step 2: lint·build 통과.

### Task 3: `VoiceMesh` 영상 통로

**Files:**
- Modify: `src/meeting/voiceMesh.ts`, `src/meeting/useVoice.ts`

**Interfaces:**
- Consumes: Task 1 상수 `SCREEN_MAX_FPS`, `SCREEN_MAX_BITRATE`.
- Produces:
  - `VoiceMesh.setPeople(people: { id: string; video: boolean }[])` (지금 `ids: string[]` 대신)
  - `VoiceMesh.setScreenTrack(track: MediaStreamTrack | null): Promise<void>`
  - `VoiceMesh.videos: Map<string, MediaStream>` (상대 id → 받은 화면 영상)
  - `useVoice(myId, presentKey, signalRef)` — presentKey 형식이 `id:1`(영상 앎) 또는 `id:0` 을 쉼표로 이은 값으로 바뀜. 반환에 `videos: Map<string, MediaStream>`, `setScreenTrack` 추가.

- [ ] Step 1: `call`: 상대가 `video` 면 음성 다음에 `addTransceiver('video', { direction: 'sendrecv' })` 하고 지금 화면 트랙을 끼움.
- [ ] Step 2: offer 받기: 통로를 `receiver.track.kind` 로 찾아 음성엔 마이크, 영상엔 화면 트랙을 끼우고 둘 다 `sendrecv`. `setMicTrack` 도 kind 로 찾게 바꿈.
- [ ] Step 3: `ontrack`: `e.track.kind === 'video'` 면 `videos` 에 넣고 `onChange`; 음성일 때만 지금 처리. `closePeer` 에서 `videos` 에서 지움.
- [ ] Step 4: `setScreenTrack`: 모든 연결의 영상 통로에 `replaceTrack`, 트랙이 있으면 `contentHint='detail'` 과 `setParameters` 로 `maxBitrate`·`maxFramerate` 제한. `close` 에서 화면 트랙도 멈춤.
- [ ] Step 5: lint·build.

### Task 4: 공유 시작·끝내기 훅 `useScreenShare`

**Files:**
- Create: `src/meeting/useScreenShare.ts`

**Interfaces:**
- Consumes: Task 3 `setScreenTrack`; Task 1 `shouldYield`.
- Produces: `useScreenShare(setScreenTrack)` → `{ supported: boolean; sharingSince: number | null; start(): Promise<string>; stop(): void; localStream: MediaStream | null }`. `start` 는 실패 안내 문구(성공·취소면 '')를 돌려줌.

- [ ] Step 1: `supported = !!navigator.mediaDevices?.getDisplayMedia`. `start`: `getDisplayMedia({ video: { frameRate: { max: SCREEN_MAX_FPS }, width: { max }, height: { max } }, audio: false, selfBrowserSurface: 'exclude' })`, 트랙 `ended` 이면 `stop()`. 취소(`NotAllowedError` 중 사용자가 닫음)는 '' 로, 권한 막힘은 안내 문구.
- [ ] Step 2: 화면이 사라질 때 트랙 멈춤.
- [ ] Step 3: lint·build.

### Task 5: 회의 화면 연결 — 상태 싣기, 숨은 탭 상태, 버튼·안내, 벽 TV

**Files:**
- Create: `src/meeting/MeetingTV.tsx`
- Modify: `src/meeting/MeetingScene.tsx`, `src/meeting/meetingTheme.ts` (북쪽 벽 액자를 동·서쪽 벽으로)

**Interfaces:**
- Consumes: Task 1 `currentSharer`, `shouldYield`, `fitRect`, `TV_W`, `TV_Y`; Task 3 `videos`; Task 4 훅.
- Produces: `<MeetingTV stream={MediaStream | null} waiting={boolean} onOpen={() => void} />` (Canvas 안).

- [ ] Step 1: `MeetingRoom` 의 `useVoice` presentKey 를 `id:(o.scr?1:0)` 로. 내 상태에 `scr: 1`, 공유 중이면 `screen: sharingSince`.
- [ ] Step 2: `handleMove` 의 상태 만들기를 `buildMyState()` 로 빼고, `workerInterval(SEND 주기)` 로 `document.hidden` 일 때만 `buildMyState()` 를 부름(마지막 위치·몸 방향 + 최신 트래킹).
- [ ] Step 3: 공유 버튼(마이크 아래, `supported` 일 때만): "🖥 화면 공유" / "🖥 공유 끝내기". 누가 공유 중이면 "🖥 ○○ 님이 공유 중" 으로 막힘. 처음 한 번 안내 창(`SCREEN_NOTICE_KEY`, 스펙 6절 문구). `shouldYield` 가 사람을 돌려주면 `stop()` 하고 "○○ 님이 먼저 공유했어요".
- [ ] Step 4: 다른 사람이 공유를 시작하면 안내 줄에 4초 "○○ 님이 화면을 공유해요 · [키] 크게 보기".
- [ ] Step 5: `MeetingTV`: 북쪽 벽 안쪽(z = -4 + 벽 두께/2 + 0.03), 가운데 높이 `TV_Y`, 16:9 테두리. 스트림이 있으면 숨긴 `<video muted playsInline>` → `VideoTexture`, 화면 안 `fitRect` 로 맞춤. 없으면 꺼진 화면, `waiting` 이면 "연결 중…" 글자. 클릭하면 `onOpen`. 보여 줄 스트림 = 공유자가 나면 `localStream`, 아니면 `videos.get(공유자)`.
- [ ] Step 6: `meetingTheme.frames` 를 서쪽 벽(x=-4, face 'e')·동쪽 벽(x=4, face 'w'), z=0 으로.
- [ ] Step 7: lint·build. 개발 서버로 회의실 열어 TV·액자 자리 화면 확인.

### Task 6: 크게 보기 + 얼굴 칸 + 단축키

**Files:**
- Create: `src/meeting/BigScreen.tsx` (HTML 겹친 화면), `src/meeting/FaceTiles.tsx` (Canvas 안 칸 그리기)
- Modify: `src/meeting/MeetingScene.tsx`, `src/menu/keymap.ts` (`screen: 'KeyH'`, 라벨 '화면 공유 크게 보기 (회의실)')

**Interfaces:**
- Consumes: Task 1 `tileColumns`, `fitRect`, `TILE_HZ`.
- Produces:
  - `type TileSlots = RefObject<Map<string, HTMLElement>>` (BigScreen 이 칸 div 를 등록, FaceTiles 가 읽음)
  - `<BigScreen stream sharerName people={{ userId, nickname, host, mic, speaking }[]} slots onClose />`
  - `<FaceTiles ids={string[]} slots myId />` — 장면에서 `userData.userId === id` 묶음(나는 아래 감싼 묶음)의 `head` 뼈를 찾아, 몸 정면 쪽 앞에서 얼굴을 보는 카메라로 칸마다 scissor 렌더. `useFrame(…, 1)` 로 메인 렌더를 대신하고 `1/TILE_HZ` 마다만 그림. 칸이 아닌 곳은 어두운 색으로 지움. 숨겨진(`visible=false`) 대상은 그 칸을 그리는 동안만 보이게 했다 되돌림.

- [ ] Step 1: 크게 보기 상태 `bigOpen`. 열기: TV 클릭, 공유 중 생기는 "크게 보기" 버튼, `screen` 키. 닫기: Esc·같은 키·닫기 버튼, 공유가 끝나면 자동.
- [ ] Step 2: 크게 보기 중: `Player frozen`, 카메라 `paused`, 걷기 막음. M·L·Enter(채팅)는 그대로(지금 `panelOpen` 조건에서 `bigOpen` 은 빼고 따로 처리).
- [ ] Step 3: 나도 칸에 나오게: 앉아 있으면 `seatView==='first'` 라도 크게 보기 중엔 `SeatedCharacter`(내 것) 를 그리고 `userData.userId=myId` 묶음으로 감쌈. 서 있으면 `Player` 묶음(`userData.person`)을 칸 대상으로.
- [ ] Step 4: `BigScreen`: 왼쪽 `<video autoPlay muted playsInline>` 비율 유지, 아래 "○○ 님의 화면"; 오른쪽 칸(가로세로 4:3) `tileColumns` 열, 칸 아래 이름·👑·🔇, 말하는 중 테두리. 배경은 투명(칸 자리는 캔버스가 보임), 공유 화면 영역만 검은 배경.
- [ ] Step 5: lint·build. 개발 서버에서 두 계정(일반 창 + 시크릿 창)으로 같은 회의: 공유 시작 → 양쪽 TV, 크게 보기 → 칸 움직임, M·L 동작, 브라우저 "공유 중지" → TV 꺼짐·크게 보기 닫힘. 크게 보기 중 FPS 확인(`OpsFpsProbe`).

### Task 7: 문서

**Files:**
- Modify: `CLAUDE.md` (절대 규칙 아래 한 줄, 스펙 9절 문구), `src/meeting/MeetingScene.tsx` 맨 위 설명 한 줄

- [ ] Step 1: 두 곳에 문구 추가.
- [ ] Step 2: 최종 lint·build.
