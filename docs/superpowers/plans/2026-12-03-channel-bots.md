# 채널마다 봇 배치 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 채널 1~6마다 봇을 `min(최소 봇 수 + 2 × 그 채널 사람, 20)`명 두고, 접속 중·채널 배지·목록을 사람과 봇을 합친 수(정원 40)로 보인다. 가득 참과 빈 채널은 실제 사람 기준으로 판정한다. (#646)

**Architecture:** 화면이 1분마다 보내는 `heartbeat()`에 채널 번호를 붙여 `user_presence.channel`에 남긴다. `bot_tick`(pg_cron, 1분)은 그 값으로 채널별 실제 인원을 세서 채널마다 봇을 맞춘다. 화면은 `bot_presence()`가 돌려주는 봇의 채널을 보고 그 채널 장면에만 그린다. 인원은 실시간 접속 목록(`useOnline`)에 이미 들어 있는 봇을 함께 센다. 중계 서버는 바꾸지 않는다.

**Tech Stack:** PostgreSQL(Supabase, plpgsql·pg_cron), TypeScript, React 19

**Spec:** `docs/superpowers/specs/2026-12-03-channel-bots-design.md`

## Global Constraints

- 봇 공식: `want = 꺼짐이면 0, 아니면 min(min_bots + 2 × r, 20)`. `r` = `user_presence`에서 최근 2분, 그 채널, 봇이 아닌 사람
- 봇 채널은 1~6만. 채널마다 봇 상한 20. `min_bots`는 0~20, 기본 5
- 화면 정원 = 서버 정원(`capacity`, 20) + 20. 숫자 = 사람 + 봇
- 가득 참·고르기 막기·빈 채널로 옮기기는 **실제 사람 수**로 판정
- `bot_settings.target`·`drift` 칸과 `set_bots_target`은 지우지 않는다(옛 화면이 읽음). 0083부터는 `bot_tick`이 쓰지 않는다
- 마이그레이션은 `begin; ... commit;`으로 감싼다. `security definer` 함수는 `set search_path = ''`. 이미 적용한 파일은 고치지 않는다
- 상수 이름(DB): `c_channels = 6`, `c_max_per_channel = 20`, `c_per_person = 2`. 화면: `CHANNEL_BOT_ROOM = 20`(channelLogic.ts). 주석에 relay `BASE_CHANNELS`·`CHANNEL_CAPACITY`와 맞춰야 한다고 적는다
- 코드 주석·커밋은 한국어. 커밋 형식 `종류: 설명` + 개조식 본문 + `Claude-Session: https://claude.ai/code/session_01HDZYmt7EgmBeKtPm8HAino`
- 팀원 파일(`src/space/`, `src/world/`, `src/bots/`)은 사용자가 이번 작업에 한해 허락함 (2026-12-02)
- 실험 DB에는 적용하지 않는다
- 테스트 도구는 저장소에 없다. 순수 로직은 저장소 밖 스크래치패드에서 `node:assert`, SQL은 로컬 Postgres 컨테이너에서 검사한다

## Review Focus

1. 새 화면이 0082 적용 전 DB에 붙으면 `heartbeat(p_channel)`이 404가 나고, 5분 뒤 앉은 자리가 자동 반납된다. 배포 순서(DB 먼저)를 PR에 적고, 화면은 `p_channel`을 null일 때 보내지 않는다(Task 3)
2. 옛 화면은 봇 채널을 몰라 모든 봇을 1채널에 그린다. 그래서 배포 전에 봇을 끈다. PR 설명에 순서를 적는다(Task 7)
3. 0083을 적용하는 순간 앉아 있는 봇의 `channel`이 null이면 어느 채널 인원으로도 안 잡혀 계속 늘어난다. 마이그레이션이 기존 활동 봇을 1채널로 채운다(Task 2 검사 `active_bots_backfilled`)
4. 쉬던 봇이 다시 앉을 때 다른 채널 자리로 가면 그 채널 상한을 넘을 수 있다. 같은 채널로만 다시 앉는다(Task 2 검사 `break_returns_same_channel`)
5. 채널 목록에서 내 채널이 "가득 참"인데 막대가 초록이면 모순이다. 막대 색도 실제 사람 기준으로 가득 참을 먼저 본다(Task 5 검사)

---

## 사전 준비: 로컬 DB

Docker Desktop을 켜고(`open -a Docker`) `ops-db` 컨테이너를 띄운다(`docker start ops-db`). 이 컨테이너에는 0073까지 적용되어 있다. 컨테이너가 없으면 Supabase Postgres 이미지로 새로 만들고 0001부터 적용한다.

0074~0081은 `supabase_admin`으로 번호 순서대로 적용한다. 함수 소유자가 `supabase_admin`이라 `postgres`로는 `create or replace`가 거절된다.

```bash
for f in supabase/migrations/007[4-9]*.sql supabase/migrations/008[01]*.sql; do
  docker cp "$f" ops-db:/tmp/m.sql && docker exec ops-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q -f /tmp/m.sql || break
done
```
Expected: 오류 없음. `select count(*) from public.bot_accounts` → 100

---

### Task 1: 접속 신호에 채널 번호 (0082)

**Files:**
- Create: `supabase/migrations/0082_heartbeat_channel.sql`
- Test: `<scratchpad>/channel-bots/heartbeat.sql` (저장소 밖)

**Interfaces:**
- Produces: `user_presence.channel smallint null check (channel between 1 and 999)`, `public.heartbeat(p_channel int default null)` (돌려주는 형식은 0073과 같음)

- [ ] **Step 1: 검사 SQL 작성.** 사용자 a를 만들고 `set role authenticated; set request.jwt.claim.sub = a`. 각 줄은 `기대 | 결과`로 출력한다.

| 검사 | 기대 |
|---|---|
| `select count(*) from heartbeat()` (인자 없음) | 오류 없음 |
| `heartbeat(2)` 뒤 `user_presence.channel` | 2 |
| `heartbeat()` 뒤 | 2 (유지) |
| `heartbeat(null)` 뒤 | 2 (유지) |
| `heartbeat(0)`, `heartbeat(1000)` 뒤 | 2 (범위 밖 무시) |
| `heartbeat(5)` 뒤 | 5 |
| `pg_proc`에서 `proname = 'heartbeat'` 개수 | 1 |
| 비로그인(`set role anon`) `heartbeat(1)` | 42501 |

- [ ] **Step 2: 0082 적용 전에 돌려 실패를 확인한다.** Expected: `heartbeat(2)`에서 "function heartbeat(integer) does not exist"
- [ ] **Step 3: 0082 작성.**
  - `alter table user_presence add column channel ...`
  - `drop function public.heartbeat()` 뒤 `create function public.heartbeat(p_channel int default null)`. 본문은 0073과 같고, upsert만 `channel = coalesce(case when p_channel between 1 and 999 then p_channel end, user_presence.channel)`
  - `revoke ... from public, anon; grant ... to authenticated`. `comment`, `notify pgrst, 'reload schema'`
  - 머리 주석에 `create or replace`를 쓰지 않는 이유(같은 이름 함수 둘 → 인자 없이 부르는 옛 화면이 "not unique"로 깨짐)를 적는다
- [ ] **Step 4: `supabase_admin`으로 적용하고 검사를 다시 돌린다.** Expected: 모든 줄 기대 = 결과
- [ ] **Step 5: 커밋** `feat: 접속 신호에 채널 번호를 남겨 DB가 채널별 실제 인원을 알게 함 (0082)`

### Task 2: 채널마다 봇 (0083)

**Files:**
- Create: `supabase/migrations/0083_channel_bots.sql`
- Test: `<scratchpad>/channel-bots/bots.sql`

**Interfaces:**
- Consumes: `user_presence.channel` (Task 1)
- Produces:
  - 표 `bot_channel_settings (channel smallint primary key check (channel between 1 and 6), min_bots int not null default 5 check (min_bots between 0 and 20), updated_at timestamptz, updated_by uuid)`. 1~6번 줄. RLS: `bot_settings`와 같은 읽기 정책(로그인하면 읽음)
  - `set_bot_channel_min(p_channel int, p_min int) returns int`: 팀만(42501), 범위 밖 22023, 저장 뒤 `bot_tick()` 한 번, 저장한 값을 돌려줌
  - `bot_accounts.channel smallint` (활동 중이면 1~6, `off`면 null)
  - `bot_start(p_bot uuid, p_channel int) returns boolean`: 옛 `bot_start(uuid)`는 drop
  - `bot_leave(p_bot, 'off')`일 때 `channel = null`
  - `bot_presence()`의 각 봇에 `'channel'`
  - `bot_tick()`: 채널별

- [ ] **Step 1: 검사 SQL 작성.**
  - 준비: 봇을 모두 깨어 있게 한다(잠드는 시각을 지금부터 12시간 뒤로). `bot_settings.enabled = true`
  - 사람은 `auth.users`와 `user_presence(last_seen_at = now(), channel)`로 만든다
  - 각 검사는 `bot_tick()`을 부른 뒤 센다

| 이름 | 상황 | 기대 |
|---|---|---|
| `active_bots_backfilled` | 0083 전에 공부 중인 봇이 있었음 | 적용 뒤 그 봇 `channel = 1` |
| `empty_channel_min` | 사람 0명, `min_bots` 5 | 채널 1~6 각각 활동 봇 5 |
| `four_people` | 2채널 사람 4명 | 2채널 13 |
| `cap_20` | 3채널 사람 8명 | 3채널 20 |
| `never_over_20` | 1채널에 봇 25명을 억지로 넣은 뒤 tick | 1채널 ≤ 20 (공부 중이어도 나감) |
| `min_zero` | 4채널 `min_bots` 0, 사람 0 | 4채널 0 |
| `break_returns_same_channel` | 2채널 봇의 휴식을 끝냄(`until_at` 과거) | 다시 앉으면 `channel = 2`, 좌석의 `seat_sessions.channel = 2` |
| `seat_in_channel` | 모든 활동 봇 | `seat_sessions.channel = bot_accounts.channel` |
| `disabled_all_leave` | `enabled = false` | 활동 봇 0, `channel` 전부 null |
| `presence_has_channel` | `bot_presence()` | 활동 봇마다 `channel` 1~6 |
| `team_only` | 팀 아닌 사용자 `set_bot_channel_min(1, 3)` | 42501 |
| `range` | 팀 `set_bot_channel_min(7, 3)`, `(1, 21)` | 22023 |

- [ ] **Step 2: 0083 적용 전에 돌려 실패를 확인한다.** Expected: `bot_channel_settings` 없음 오류
- [ ] **Step 3: 0083 작성.**
  - `bot_start(p_bot, p_channel)`: 0080 본문에서 `ss.channel = 1` → `p_channel`. insert의 `channel` → `p_channel`. 장소 순서의 봇 수 세기와 "번호 2 이내 다른 봇" 조건을 같은 채널 봇만 보게. update에 `channel = p_channel`
  - `bot_leave`: 0080 본문 + `off`면 `channel = null`
  - `bot_tick`: 0081 구조를 채널 반복으로 바꾼다. drift는 없앤다. 공부 기록, 접속 신호, 공부가 끝난 봇 쉬기는 반복 밖에서 한 번. 채널 n마다:
    1. `r`, `want` (Global Constraints 공식)
    2. 휴식이 끝난 그 채널 봇: `active > want`이거나 `bot_start(봇, n)` 실패면 `off`
    3. `over = active − want`
       - `over > 0`: 쉬는 봇부터. 공부 중인 봇은 꺼졌거나 `active > 20`일 때만 바로 내보낸다
       - `over < 0`: `off`인 봇을 무작위로 `bot_start(봇, n)`
  - 기존 활동 봇 채우기: `update bot_accounts set channel = 1 where state <> 'off'`
  - 0075의 예약 작업은 그대로(`bot_tick`을 부름)
- [ ] **Step 4: 적용하고 검사를 다시 돌린다.** Expected: 전부 기대 = 결과
- [ ] **Step 5: 커밋** `feat: 봇을 채널 1~6마다 사람 수에 따라 두고 채널마다 20명까지 (0083)`

### Task 3: 화면이 접속 신호에 채널을 실음

**Files:**
- Modify: `src/auth/useHeartbeat.ts`

**Interfaces:**
- Consumes: `heartbeat(p_channel)` (Task 1), `useMyChannel()` (`src/realtime/myChannel.ts`), `relayUrl()` (`src/realtime/relayLink.ts`)

- [ ] **Step 1: 구현.** 채널 = `relayUrl() ? useMyChannel() : null`.
  - null이면 인자 없이 `rpc('heartbeat')`, 아니면 `rpc('heartbeat', { p_channel })`. 실험 배포와 배정 전에는 옛 호출 모양 그대로다
  - 채널이 effect 의존값에 들어가므로, 바뀌면 바로 한 번 보내고 타이머를 다시 건다
  - 이유를 주석으로 (#646)
- [ ] **Step 2: 확인.** `npm run build` 통과. 개발 서버(중계 주소 넣어 실행)에서 네트워크 탭의 `rpc/heartbeat` 본문에 `{"p_channel":1}`이 있고, 채널을 바꾸면 곧바로 한 번 더 나간다
- [ ] **Step 3: 커밋** `feat: 접속 신호에 내 채널 번호를 같이 보냄`

### Task 4: 봇을 그 채널에만 그리기

**Files:**
- Modify: `src/bots/botLogic.ts` (`BotRow`, `parseBotPresence`, `withBots`)
- Modify: `src/bots/useBotPeers.ts`
- Modify: `src/world/WorldScene.tsx:299-303`, `src/space/BranchScene.tsx:330-335`
- Modify: `src/realtime/OnlineProvider.tsx` (`withBots` 호출부)
- Test: `<scratchpad>/ops-checks/channelBots.check.ts`

**Interfaces:**
- Consumes: `bot_presence()`의 `channel` (Task 2)
- Produces:
  - `BotRow.channel: number` (없거나 1~6 밖이면 1)
  - `BotOnlineEntry.channel = row.channel`
  - `useBotPeers({ enabled, slug, spotOf, exit, channel: number })`

- [ ] **Step 1: 검사 작성.**
  - `parseBotPresence({ now, bots: [{…, channel: 3}] }).rows[0].channel === 3`
  - `channel` 없음 → 1, `channel: 9` → 1
  - `withBots(new Map(), presence with 2채널 봇, b => b).get(id).channel === 2`
- [ ] **Step 2: 돌려 실패 확인.** Expected: `channel`이 undefined
- [ ] **Step 3: 구현.**
  - `useBotPeers`의 tick에서 `row.channel !== channel`이면 건너뛴다. `enabled` 설명 주석의 "1채널" 문구를 고친다
  - 두 장면: `enabled`에서 `channel.no === 1`을 빼고 `channel: channel.no`를 넘긴다
  - `OnlineProvider`의 `home: b.channel`은 그대로 맞다(이제 봇의 채널)
- [ ] **Step 4: 검사 통과, `npm run build` 통과**
- [ ] **Step 5: 커밋** `feat: 봇을 자기 채널 장면에만 그림`

### Task 5: 채널 인원에 봇 포함, 정원 40, 판정은 실제 사람

**Files:**
- Modify: `src/realtime/channelLogic.ts`, `src/realtime/useChannelUi.tsx`, `src/realtime/ChannelBadge.tsx`
- Test: `<scratchpad>/ops-checks/channelCount.check.ts` (#644 검사를 고침)

**Interfaces:**
- Produces (channelLogic.ts):
  - `CHANNEL_BOT_ROOM = 20`
  - `type LiveChannel = { no: number; count: number; people: number }` (count: 사람+봇, people: 실제 사람)
  - `headcount(people, mine, myId) → { count: number; people: number }` (나 포함, 나는 사람)
  - `liveChannels(channels: ChannelInfo[], people) → LiveChannel[]`
  - `channelView(c: { count: number; people: number }, capacity: number, autoFill: number) → { capacity: number; full: boolean; crowd: Crowd }`
    - `capacity + CHANNEL_BOT_ROOM`
    - `full = people >= capacity`
    - `crowd`는 full이면 `'full'`, 아니면 `crowdOf(count, autoFill + CHANNEL_BOT_ROOM, capacity + CHANNEL_BOT_ROOM)`
  - `firstEmptyChannel(channels: LiveChannel[], mine)`: 실제 사람 0인 첫 번호
  - `channelList(channels: LiveChannel[], mine, my: { count; people })`
- `useChannelUi` 돌려주는 `count`는 `headcount(...).count` (WorldScene의 "접속 중"이 씀)

- [ ] **Step 1: 검사 고치기.** 사람 2(나 포함)와 1채널 봇 1이 있을 때:
  - `headcount(people, 1, 'me')` → `{ count: 3, people: 2 }`
  - `liveChannels` 1채널 → `{ no: 1, count: 3, people: 2 }`
  - `channelView({ count: 33, people: 20 }, 20, 15)` → `{ capacity: 40, full: true, crowd: 'full' }` (Review Focus 5)
  - `channelView({ count: 28, people: 8 }, 20, 15)` → `{ capacity: 40, full: false, crowd: 'quiet' }`
  - `channelView({ count: 36, people: 16 }, 20, 15)` → `crowd: 'busy'`
  - `firstEmptyChannel([{ no: 1, count: 5, people: 0 }, { no: 2, count: 9, people: 1 }], 2)` → 1 (봇만 있는 채널은 빈 채널)
  - 실험 배포(`mine` null)는 전부 센다
- [ ] **Step 2: 돌려 실패 확인**
- [ ] **Step 3: 구현.**
  - #644의 "봇은 세지 않습니다" 주석을 새 결정(2026-12-03, #646)으로 바꾼다
  - `ChannelBadge`의 숫자·막대·"가득 참"·`disabled`를 `channelView`로. 숨김 조건(`others`)은 `people > 0`
  - `useChannelUi`는 `headcount`와 `liveChannels`의 새 모양을 넘긴다
- [ ] **Step 4: 검사 통과, 바꾼 파일 `npx eslint`, `npm run build` 통과**
- [ ] **Step 5: 커밋** `feat: 채널 인원에 봇을 포함해 정원 40으로 보이고 가득 참은 실제 사람으로 판정`

### Task 6: 관리자 대시보드 채널별 최소 봇 수

**Files:**
- Modify: `src/bots/BotSwitch.tsx`

**Interfaces:**
- Consumes: `bot_channel_settings` 읽기, `set_bot_channel_min(p_channel, p_min)` (Task 2)

- [ ] **Step 1: 구현.**
  - 목표 인원 칸을 없애고 `[채널 1~6 select] [최소 봇 수 number 0~20] [저장]`
  - 그 아래에 `1채널 5 · 2채널 5 · …` 한 줄
  - 도움말: "그 채널 사람 1명마다 봇 2명씩 늘고, 채널마다 20명까지. 봇마다 잠자는 시간에는 나가 있어요. 끄면 바로 자리를 놓고 나가요."
  - 저장 뒤 `reloadBotPresence()`. `MAX_TARGET`을 지우고 `MAX_MIN_BOTS = 20`(0083 검사와 같은 상한)
  - 0083 전이라 표가 없으면 이 줄을 숨기고 켜기만 보인다
- [ ] **Step 2: 확인.** 팀 계정으로 개발 서버의 관리자 대시보드에서 2채널을 3으로 저장 → 한 줄 요약이 `2채널 3`. 21을 적으면 안내가 나오고 저장하지 않는다
- [ ] **Step 3: 커밋** `feat: 관리자 대시보드에서 채널마다 최소 봇 수를 정함`

### Task 7: 봇 계정 100개 추가 (0084)와 마무리

**Files:**
- Create: `supabase/migrations/0084_more_bots.sql`
- Modify: `CLAUDE.md` (폴더 구조 `bots/` 줄)

- [ ] **Step 1: 닉네임 100개 초안.** 요즘 사람이 지을 법하게 짓는다.
  - 영문·숫자 섞기, 줄임말, 취향(음식·동물·게임), 공부 다짐, 짧은 유머를 고루 섞는다
  - 2~12자. 기존 봇 닉네임(`select nickname from profiles join bot_accounts …` 또는 0075~0080 파일)과 겹치지 않게
  - **사용자에게 목록을 보여 주고 확인받는다.** 확인 전에는 다음 단계로 가지 않는다
- [ ] **Step 2: SQL 생성.** `node scripts/make-bots-sql.mjs <이름 100개>`의 출력을 0084에 그대로 넣는다. 머리 주석에 #646, 200개로 늘리는 이유(채널 6 × 20, 깨어 있는 비율 약 2/3)를 적는다. 다시 실행해도 되는지는 0080과 같은 방식을 따른다
- [ ] **Step 3: 로컬 적용과 확인.** `bot_accounts` 200. Task 2 검사를 다시 돌려 통과
- [ ] **Step 4: `CLAUDE.md`의 `bots/` 줄을 고친다.** "DB 의 진짜 계정(200개)을 채널 1~6마다 예약 작업(bot_tick)이 1분마다 움직이고 … 채널마다 최소 봇 수는 관리자 대시보드(팀만)"
- [ ] **Step 5: 전체 확인.**
  - `npm run lint`(바꾼 파일), `npm run build`
  - 개발 서버를 서비스 중계 주소로 띄운다. 로컬 DB 대신 서비스 DB를 쓰므로, 화면 확인은 서비스 DB에 SQL을 적용한 뒤 사용자와 함께 한다
  - 1·2채널을 오가며: 봇이 그 채널에만 보이고, 접속 중 = 배지 = 목록 숫자이며, 정원이 `/40`인지
- [ ] **Step 6: 커밋** `feat: 봇 계정 100개 추가 (0084)`와 `docs: 폴더 구조의 봇 설명을 채널별로`

## PR에 적을 것

- 적용할 DB: 서비스 `0082` → `0083` → `0084`
- 순서: 봇 끄기 → SQL → 머지 → 봇 켜기, 채널별 최소 봇 수 확인
- 중계 Worker 변경 없음. 실험 DB에는 적용하지 않음. 운영 DB는 main 전에 같은 순서로
- `@kimhyun09`에게 `src/bots/`, `WorldScene.tsx`, `BranchScene.tsx` 변경 리뷰 요청
