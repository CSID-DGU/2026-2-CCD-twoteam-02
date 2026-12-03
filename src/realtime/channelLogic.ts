// 광장·캠퍼스·해변 채널 계산 (#442). 화면·React 와 무관한 순수 로직입니다.
//
// 한 공간에 사람이 많이 모이면 메시지가 인원의 제곱으로 늘어 같은 공간을 채널로 나눕니다.
// 친구·기록·순위는 그대로 공유하고, 같은 채널 사람만 보입니다.
// 정원·전체 상한은 서버(relay/src/relayLogic.ts)가 정해 응답으로 알려 줍니다.

export const CHANNEL_BASES = ['lobby', 'campus', 'beach']
export const WAIT_RETRY_MS = 10000 // 전체 상한으로 기다릴 때 다시 물어보는 간격
export const WAIT_JITTER_MS = 5000 // 기다리던 사람들이 한꺼번에 묻지 않게 흩뿌리는 범위

// 채널로 나뉘는 방: 광장·캠퍼스·해변, 그리고 지점(branch:번호, #481)
export const isChannelBase = (room: string) => CHANNEL_BASES.includes(room) || /^branch:\d+$/.test(room)
// 채널 안내 주소에 쓰는 공간 이름 (branch:5 → branch)
export const channelWorldOf = (base: string) => base.split(':')[0]

// 1번 채널은 예전 방 이름 그대로, 2번부터 lobby:2 처럼 씁니다.
export const channelRoom = (base: string, no: number) => (no === 1 ? base : `${base}:${no}`)

export type ChannelInfo = { no: number; count: number }
export type ChannelReply = {
  assigned: number | null // 들어갈 채널. null 이면 전체 상한이라 기다리거나(full 이 아니면), 고른 채널이 가득 찬 것(full)
  full: boolean // 목록에서 고르거나 친구를 따라간 채널이 가득 참. 지금 방에 그대로 있습니다
  total: number
  channels: ChannelInfo[] // 서버가 정한 채널 목록 (1~6번은 늘, 다 차면 다음 번호를 더 엶)
  capacity: number // 직접 고르거나 따라갈 때 들어갈 수 있는 인원
  autoFill: number // 자동 배정이 채우는 인원. 넘으면 다음 채널로 배정합니다
  totalCapacity: number
}

// 서버 응답을 믿고 쓰기 전에 모양을 확인합니다.
export function parseReply(raw: unknown): ChannelReply | null {
  const r = raw as Partial<ChannelReply> | null
  if (!r || typeof r !== 'object') return null
  const assignedOk = r.assigned === null || (Number.isInteger(r.assigned) && (r.assigned as number) >= 1)
  if (!assignedOk || !Number.isFinite(r.capacity) || !Number.isFinite(r.totalCapacity) || !Number.isFinite(r.total) || !Array.isArray(r.channels)) return null
  // 예전 서버(full·autoFill 없음)와 섞여도 동작하게 기본값을 채웁니다
  return { ...(r as ChannelReply), full: r.full === true, autoFill: Number.isFinite(r.autoFill) ? (r.autoFill as number) : (r.capacity as number) }
}


// ── 채널 인원 (#643, #646) ────────────────────────────────────
// "지금 N명 접속 중", 채널 배지, 채널 목록, 지도·바로 앉기의 장소별 인원을 모두 실시간 접속 목록 하나로 셉니다.
// 숫자에는 봇도 넣습니다. 빼면 화면 속 캐릭터 수와 숫자가 달라 봇을 알아채게 됩니다(2026-12-03 결정, #646).
// 봇은 서버 정원(사람 20)에 들어가지 않으므로, 화면 정원은 봇 자리(CHANNEL_BOT_ROOM)만큼 늘려 보이고
// "가득 참"·고르기 막기·빈 채널은 서버와 같이 실제 사람 수로 판정합니다.
// DB 가 채널마다 봇을 20명까지만 두므로(0083 bot_tick 의 c_max_per_channel) 숫자는 40 을 넘지 않습니다.
export const CHANNEL_BOT_ROOM = 20

// count: 사람 + 봇 (화면 숫자), people: 실제 사람 (가득 참·빈 채널 판정)
export type LiveChannel = { no: number; count: number; people: number }
type Tally = { count: number; people: number }

// 한 사람이 세어지는 채널. 탭이 여럿이면 장면 탭 먼저, 그다음 나중에 들어온 탭. 일반 페이지에 있어도 마지막 채널로 셉니다.
// 서버의 채널 인원(relay/src/online.ts 의 members())과 같은 기준입니다.
export function homeChannel(metas: { channel?: number; scene?: boolean; since?: number }[]): number | null {
  let best: { channel: number; scene: boolean; since: number } | null = null
  for (const m of metas) {
    if (m.channel === undefined) continue
    const cur = { channel: m.channel, scene: m.scene === true, since: m.since ?? 0 }
    if (!best || (cur.scene && !best.scene) || (cur.scene === best.scene && cur.since > best.since)) best = cur
  }
  return best?.channel ?? null
}

// 내 채널 사람만. 채널이 없으면(실험 배포, 아직 배정 전) 전부
export function inChannel<E extends { home: number | null }>(people: Map<string, E>, mine: number | null): Map<string, E> {
  if (mine === null) return people
  return new Map([...people].filter(([, p]) => p.home === mine))
}

type Counted = { home: number | null; bot: boolean }

// 내 채널 인원 (나 포함). 채널을 막 옮겨 명단에 아직 내가 반영되지 않았어도 나를 셉니다
export function headcount(people: Map<string, Counted>, mine: number | null, myId: string | null): Tally {
  const here = [...inChannel(people, mine)]
  const me = myId !== null && !here.some(([id]) => id === myId) ? 1 : 0
  return { count: here.length + me, people: here.filter(([, p]) => !p.bot).length + me }
}

// 채널 목록 숫자. 번호는 서버가 연 목록에 실시간으로 누가 있는 번호를 더하고, 숫자는 실시간 명단으로 셉니다
export function liveChannels(channels: ChannelInfo[], people: Map<string, Counted>): LiveChannel[] {
  const tally = new Map<number, Tally>()
  for (const p of people.values()) {
    if (p.home === null) continue
    const t = tally.get(p.home) ?? { count: 0, people: 0 }
    tally.set(p.home, { count: t.count + 1, people: t.people + (p.bot ? 0 : 1) })
  }
  const nos = new Set([...channels.map((c) => c.no), ...tally.keys()])
  return [...nos].sort((a, b) => a - b).map((no) => ({ no, ...(tally.get(no) ?? { count: 0, people: 0 }) }))
}

// 채널 목록: 내 채널은 지금 방 인원으로 덮어씁니다
export function channelList(channels: LiveChannel[], mine: number, my: Tally): LiveChannel[] {
  const list = channels.filter((c) => c.no !== mine)
  list.push({ no: mine, ...my })
  return list.sort((a, b) => a.no - b.no)
}

// 비어 있는 첫 번호 (실제 사람이 없는 채널. 봇만 있어도 빈 채널). "빈 채널로 옮기기"에 씁니다.
export function firstEmptyChannel(channels: LiveChannel[], mine: number): number {
  const used = new Set(channels.filter((c) => c.people > 0).map((c) => c.no))
  used.add(mine)
  let no = 1
  while (used.has(no)) no++
  return no
}

// 혼잡도: 자동 배정 인원 전이면 여유, 그 뒤 정원 전이면 혼잡(직접 고르면 들어갈 수 있음), 정원이면 가득 참
export type Crowd = 'quiet' | 'busy' | 'full'
export function crowdOf(count: number, autoFill: number, capacity: number): Crowd {
  if (count >= capacity) return 'full'
  return count >= autoFill ? 'busy' : 'quiet'
}

// 채널 하나를 화면에 보이는 모양: 정원은 봇 자리만큼 늘리고, 가득 참은 실제 사람으로.
// 가득 차지 않았으면 막대도 빨강이 되지 않게 혼잡까지만 둡니다(봇이 늦게 빠져 숫자가 정원에 닿은 동안)
export function channelView(c: Tally, capacity: number, autoFill: number): { capacity: number; full: boolean; crowd: Crowd } {
  const full = c.people >= capacity
  const crowd: Crowd = full ? 'full' : c.count >= autoFill + CHANNEL_BOT_ROOM ? 'busy' : 'quiet'
  return { capacity: capacity + CHANNEL_BOT_ROOM, full, crowd }
}
