// 회의실 화면 공유 계산 (#305). React·브라우저 API와 무관한 순수 로직입니다.
//
// 누가 공유 중인지는 DB 가 아니라 회의 방으로 주고받는 내 상태(PresenceState.screen = 공유를 시작한 시각)로 압니다.
// 한 번에 한 명만 공유합니다. 둘이 거의 동시에 시작했으면 먼저 시작한 사람이 남고, 늦은 쪽이 스스로 멈춥니다.

// 보내는 화면 화질. 회의 정원(최대 8명)이라 공유하는 사람이 최대 7명에게 직접 보내므로 낮춰 둡니다.
export const SCREEN_MAX_FPS = 15 // 초당 장면 수 상한 (자료 보기는 움직임이 적음)
export const SCREEN_MAX_W = 1920
export const SCREEN_MAX_H = 1080
export const SCREEN_MAX_BITRATE = 1_200_000 // 상대 한 명에게 보내는 최대 비트레이트(bps). 7명이면 약 8.4Mbps 업로드

// 크게 보기의 얼굴 칸을 초당 몇 번 새로 그릴지 (매 프레임 그리면 8명 회의에서 느려질 수 있음)
export const TILE_HZ = 15

// 벽 TV (북쪽 벽, 회의실 한 변 8m)
export const TV_W = 2.4 // 화면 가로(m). 세로는 16:9
export const TV_Y = 1.75 // 화면 가운데 높이(m). 앉은 눈높이보다 조금 위

type WithScreen = { userId: string; screen?: number }
export type Sharer = { userId: string; since: number }

// 먼저 시작한 쪽이 앞. 시각이 같으면 계정 번호가 작은 쪽이 앞입니다.
function earlier(a: Sharer, b: Sharer): boolean {
  return a.since !== b.since ? a.since < b.since : a.userId < b.userId
}

// 지금 화면을 공유하는 사람. 공유한다고 알려 온 사람이 여럿이면 먼저 시작한 사람입니다.
export function currentSharer(people: WithScreen[]): Sharer | null {
  let best: Sharer | null = null
  for (const p of people) {
    if (typeof p.screen !== 'number') continue
    const s = { userId: p.userId, since: p.screen }
    if (!best || earlier(s, best)) best = s
  }
  return best
}

// 내가 공유를 멈춰야 하는지. 나보다 먼저 공유한 다른 사람이 있으면 그 사람을, 없으면 null 을 돌려줍니다.
export function shouldYield(myId: string, mySince: number, people: WithScreen[]): Sharer | null {
  const me: Sharer = { userId: myId, since: mySince }
  const first = currentSharer(people.filter((p) => p.userId !== myId))
  return first && earlier(first, me) ? first : null
}

// 가로세로 비율을 지키며 상자 안에 가장 크게 들어가는 크기
export function fitRect(srcW: number, srcH: number, boxW: number, boxH: number): { w: number; h: number } {
  if (srcW <= 0 || srcH <= 0) return { w: boxW, h: boxH }
  const scale = Math.min(boxW / srcW, boxH / srcH)
  return { w: srcW * scale, h: srcH * scale }
}

// 크게 보기 오른쪽 얼굴 칸의 열 수. 4명까지 한 줄로 세우고, 그보다 많으면 두 줄
export function tileColumns(count: number): number {
  return count <= 4 ? 1 : 2
}
