// 폰 묶기 (#658): 폰이 가만히 놓여 있는지 판정하는 순수 로직. React·브라우저와 무관합니다.
//
// 두 쪽이 씁니다.
//   폰(/phone): 움직임 센서(DeviceMotion) 값을 받아 "놓임 / 들림"을 정합니다(stepMotion).
//   PC(공부 화면): 폰이 보낸 상태와 연결 신호로 "휴대폰을 쓰는 중인지"를 정합니다(stepBound, boundFound).
//     결과는 웹캠 휴대폰 감지 자리(focusLogic 의 phone)에 그대로 넣어, 그 뒤는 지금 휴대폰 규칙(노란불 → 빨간불)을 따릅니다.
//
// 센서 값 원본은 폰 밖으로 보내지 않습니다. 보내는 것은 놓임·들림 같은 상태뿐입니다.

// ── 기준값 (폰) ─────────────────────────────────────────────
// 실제 폰으로 맞출 임시값입니다. /phone?debug=1 로 수치를 보고, ?sense=TILT_DEG=15,PUSH_ACC=3 처럼 주소로 바꿔 시험합니다.
// 놓임은 방향을 보지 않습니다(눕혀도, 벽에 세워 둬도 됨). 폰을 실제로 쓰려면 이 페이지 화면을 만지거나(들림)
// 다른 앱으로 가야(벗어남) 하므로, 방향 대신 "가만히 있는지"만 봅니다.
export const SENSE = {
  SETTLE_MS: 2000, // 이만큼 가만히 있어야 놓임
  STILL_ROT: 10, // 가만히: 회전 속도(도/초)가 이보다 작음
  STILL_ACC: 0.4, // 가만히: 움직임 가속도(m/s², 중력 뺌)가 이보다 작음
  TILT_DEG: 12, // 놓았을 때보다 이만큼 기울면 들림
  TURN_DEG_S: 60, // 이보다 빠르게 돌리면 (TURN_MS 동안 이어지면) 들림
  TURN_MS: 150,
  PUSH_ACC: 2.5, // 이보다 세게 밀거나 들어 올리면 (PUSH_MS 동안 이어지면) 들림. 주변 진동만큼 더 올라감
  PUSH_MS: 200,
  NOISE_K: 3, // 주변 진동(평소 흔들림 크기)의 이 배수만큼 PUSH_ACC 를 올림. 흔들리는 책상에서도 쓰게
  TREMOR_GAP_MS: 1500, // 책상 떨림은 들림이 아니라 떨림으로만 세고, 이 간격에 한 번만 셈
  GRAVITY_SMOOTH: 0.15, // 중력 방향을 부드럽게 따라가는 비율 (센서 한 번마다)
  NOISE_SMOOTH: 0.02, // 주변 진동 크기를 따라가는 비율
  BIAS_SMOOTH: 0.02, // 자이로가 조금씩 틀어지는 값(치우침)을 따라가는 비율
}
export type Sense = typeof SENSE

// "?sense=TILT_DEG=15,PUSH_ACC=3" 를 읽어 기준값을 바꿉니다. 모르는 이름·숫자가 아닌 값은 무시합니다.
export function senseFrom(param: string | null, base: Sense = SENSE): Sense {
  const next = { ...base }
  for (const pair of (param ?? '').split(',')) {
    const [key, raw] = pair.split('=')
    const value = Number(raw)
    if (key in next && raw !== undefined && raw !== '' && Number.isFinite(value)) next[key as keyof Sense] = value
  }
  return next
}

// ── 폰: 움직임 판정 ─────────────────────────────────────────
type Vec = { x: number; y: number; z: number }

// 센서 한 번의 값. 브라우저 DeviceMotionEvent 에서 꺼낸 것
export type MotionSample = {
  t: number // 받은 시각(ms)
  gravity: Vec // accelerationIncludingGravity (중력 포함 가속도)
  motion: Vec | null // acceleration (중력 뺀 가속도). 없는 기기도 있음
  rotation: Vec | null // rotationRate (도/초, alpha·beta·gamma 를 x·y·z 로)
}

// settling: 놓아 두기를 기다리는 중, placed: 놓임, lifted: 놓였다가 들림 (다시 가만히 두면 놓임으로 돌아감)
export type MotionPhase = 'settling' | 'placed' | 'lifted'
export type LiftReason = 'tilt' | 'turn' | 'push' | 'touch' | 'screen' | 'hidden'

export type MotionState = {
  phase: MotionPhase
  gravity: Vec | null // 부드럽게 따라간 중력 방향
  base: Vec | null // 놓였을 때의 중력 방향 (단위 벡터)
  stillSince: number | null // 평평하고 가만히 있기 시작한 시각
  turnSince: number | null // 빠르게 돌리기 시작한 시각
  pushSince: number | null // 세게 움직이기 시작한 시각
  noise: number // 놓여 있는 동안의 평소 흔들림 크기
  bias: Vec // 자이로 치우침
  lastTremor: number | null
  tremors: number // 떨림 횟수 (수치 보기용)
  lifts: number // 들린 횟수
  reason: LiftReason | null // 마지막으로 들린 이유
  readout: { tilt: number; rot: number; acc: number; pushLimit: number } // 수치 보기용
}

export const initialMotion: MotionState = {
  phase: 'settling', gravity: null, base: null, stillSince: null, turnSince: null, pushSince: null,
  noise: 0, bias: { x: 0, y: 0, z: 0 }, lastTremor: null, tremors: 0, lifts: 0, reason: null,
  readout: { tilt: 0, rot: 0, acc: 0, pushLimit: SENSE.PUSH_ACC },
}

const len = (v: Vec) => Math.hypot(v.x, v.y, v.z)
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const lerp = (a: Vec, b: Vec, k: number): Vec => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k })
const unit = (v: Vec): Vec => {
  const l = len(v) || 1
  return { x: v.x / l, y: v.y / l, z: v.z / l }
}
const DEG = 180 / Math.PI
// 두 방향 사이 각도(도)
const angle = (a: Vec, b: Vec) => Math.acos(Math.min(1, Math.max(-1, (a.x * b.x + a.y * b.y + a.z * b.z) / ((len(a) || 1) * (len(b) || 1))))) * DEG

// 들림으로 바꿉니다. 다시 놓으려면 처음처럼 SETTLE_MS 동안 가만히 있어야 합니다.
function lift(s: MotionState, reason: LiftReason): MotionState {
  return { ...s, phase: 'lifted', base: null, stillSince: null, turnSince: null, pushSince: null, lifts: s.lifts + 1, reason }
}

// 센서 값 한 번으로 다음 상태를 냅니다.
export function stepMotion(s: MotionState, sample: MotionSample, sense: Sense = SENSE): MotionState {
  const { t } = sample
  const gravity = s.gravity ? lerp(s.gravity, sample.gravity, sense.GRAVITY_SMOOTH) : sample.gravity
  // 움직임 크기: 중력 뺀 가속도가 있으면 그것을, 없으면 지금 값과 부드럽게 따라간 중력의 차이를 씁니다.
  const acc = sample.motion ? len(sample.motion) : len(sub(sample.gravity, gravity))
  const rawRot = sample.rotation ?? { x: 0, y: 0, z: 0 }
  const rot = len(sub(rawRot, s.bias))
  const pushLimit = sense.PUSH_ACC + sense.NOISE_K * s.noise
  const tilt = s.base ? angle(gravity, s.base) : 0
  const next: MotionState = { ...s, gravity, readout: { tilt, rot, acc, pushLimit } }

  if (s.phase !== 'placed') {
    // 놓아 두기를 기다리는 중: 어느 방향이든 가만히 SETTLE_MS 이어지면 놓임
    const still = rot < sense.STILL_ROT && acc < sense.STILL_ACC
    if (!still) return { ...next, stillSince: null }
    const stillSince = s.stillSince ?? t
    if (t - stillSince < sense.SETTLE_MS) return { ...next, stillSince }
    // 놓임: 지금 중력 방향을 기준으로 삼고, 지금 회전 값을 자이로 치우침으로 잡습니다.
    return { ...next, phase: 'placed', base: unit(gravity), stillSince, turnSince: null, pushSince: null, noise: acc, bias: rawRot, reason: null }
  }

  // 놓인 동안: 기울기·돌림·밀기 중 하나면 들림
  if (tilt > sense.TILT_DEG) return lift(next, 'tilt')
  const turnSince = rot > sense.TURN_DEG_S ? (s.turnSince ?? t) : null
  if (turnSince !== null && t - turnSince >= sense.TURN_MS) return lift(next, 'turn')
  const pushSince = acc > pushLimit ? (s.pushSince ?? t) : null
  if (pushSince !== null && t - pushSince >= sense.PUSH_MS) return lift(next, 'push')

  // 들림이 아니면: 짧게 튄 흔들림은 떨림으로 세고, 조용할 때는 평소 흔들림·자이로 치우침을 천천히 따라갑니다.
  let { tremors, lastTremor, noise, bias } = s
  const shaken = acc > pushLimit / 2 || rot > sense.TURN_DEG_S / 2
  if (shaken) {
    if (lastTremor === null || t - lastTremor >= sense.TREMOR_GAP_MS) {
      tremors += 1
      lastTremor = t
    }
  } else {
    noise += (acc - noise) * sense.NOISE_SMOOTH
    bias = lerp(bias, rawRot, sense.BIAS_SMOOTH)
  }
  return { ...next, turnSince, pushSince, tremors, lastTremor, noise, bias }
}

// 센서 밖에서 알게 된 들림: 화면을 만짐(touch), 화면 방향이 바뀜(screen), 페이지를 벗어남(hidden).
// 놓인 동안에만 들림으로 바꾸고, 아니면 가만히 있던 시간만 처음부터 다시 셉니다.
export function liftBy(s: MotionState, reason: 'touch' | 'screen' | 'hidden'): MotionState {
  return s.phase === 'placed' ? lift(s, reason) : { ...s, stillSince: null }
}

// ── 폰 ↔ PC 주고받기 ────────────────────────────────────────
// 폰이 PC 로 보내는 상태.
//   waiting: 센서 허용 전, nosensor: 움직임 센서가 없는 기기, hidden: 페이지를 벗어남(다른 앱·잠금·화면 꺼짐)
export type PhonePhase = 'waiting' | 'nosensor' | MotionPhase | 'hidden'

export const LINK = {
  HEARTBEAT_MS: 1000, // 폰·PC 가 서로 상태를 다시 보내는 간격 (연결 신호)
  // 이만큼 신호가 없으면 연결이 끊긴 것으로 봄 (1초마다 오는 신호를 4번 연속 놓침).
  // 아이폰은 다른 앱으로 가는 순간 페이지를 얼려 "벗어남"을 못 보낼 때가 있어, 그때는 이 시간으로 알아챕니다.
  LOST_MS: 5000,
  GRACE_MS: 5000, // 폰을 든 뒤 이만큼은 봐줌 (알림을 잠깐 보는 정도). 그 뒤 휴대폰 판정으로 넘어감
  // 다른 앱·탭으로 간 것(hidden)은 봐주지 않고 바로 휴대폰 판정으로 넘어감. 흘끗 보는 것보다 확실한 딴짓이라서
  // 폰이 PC 신호를 이만큼 못 받으면 PC 가 사라진 것(창 닫음·새로 고침에서 "묶기 끝냄"을 못 보냄)으로 보고 감지를 멈춤(pcLink 의 off).
  // 인터넷이 잠깐 끊겼다 이 안에 다시 이어지면 폰을 건드리지 않아도 감지를 그대로 이어 감
  PC_GONE_MS: 30000,
}

// 일회용 연결 코드: QR 에 넣는 무작위 값. 아는 사람만 같은 방에 들어옵니다.
export function makeCode(random: (bytes: Uint8Array<ArrayBuffer>) => void): string {
  const bytes = new Uint8Array(new ArrayBuffer(16))
  random(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
export const isCode = (code: string | null | undefined): code is string => !!code && /^[0-9a-f]{32}$/.test(code)
export const phoneRoom = (code: string) => `phone:${code}`

// ── PC: 폰 상태로 휴대폰 사용 판정 ─────────────────────────────
export type BoundState = {
  phase: PhonePhase | null // 마지막으로 받은 폰 상태 (아직 못 받았으면 null)
  lastSeen: number | null // 마지막으로 신호를 받은 시각
  awaySince: number | null // 놓임이 아니게 된 시각
}
export const initialBound: BoundState = { phase: null, lastSeen: null, awaySince: null }

// 폰 상태를 받았을 때
export function stepBound(s: BoundState, phase: PhonePhase, now: number): BoundState {
  const away = phase !== 'placed'
  return { phase, lastSeen: now, awaySince: away ? (s.awaySince ?? now) : null }
}

// PC 화면에 보여 줄 폰 상태. lost: 연결 끊김
export type BoundView = 'none' | 'lost' | PhonePhase
export function boundView(s: BoundState, now: number): BoundView {
  if (s.lastSeen === null || s.phase === null) return 'none'
  if (now - s.lastSeen >= LINK.LOST_MS) return 'lost'
  return s.phase
}

// 휴대폰을 쓰는 중으로 볼지 (focusLogic 의 phone 자리에 넣는 값).
// 다른 앱·탭으로 갔거나, 놓임이 아니게 된 지 GRACE_MS 가 지났거나, 신호가 LOST_MS 동안 없으면 true.
export function boundFound(s: BoundState, now: number): boolean {
  if (s.lastSeen === null) return true // 한 번도 연결되지 않음
  if (now - s.lastSeen >= LINK.LOST_MS) return true
  if (s.phase === 'hidden') return true
  return s.awaySince !== null && now - s.awaySince >= LINK.GRACE_MS
}

// ── 폰 쪽: PC 를 따라가기 ─────────────────────────────────────
// 폰은 PC 가 폰 묶기로 공부하는 동안에만 감지합니다. 폰에서 따로 시작하지 않습니다.
//   none: 아직 PC 신호를 못 받음 (PC 가 폰 묶기를 시작하면 자동으로 이어짐)
//   live: PC 가 묶기 중 (신호를 받는 중)
//   lost: LOST_MS 넘게 신호가 없음. 잠깐 끊긴 것일 수 있어 감지는 계속함
//   off: PC 가 끝냈거나(끝냄 신호) PC_GONE_MS 넘게 신호가 없음. 감지를 멈추고 다음 묶기를 기다림
export type PcLink = 'none' | 'live' | 'lost' | 'off'

// lastAt: 마지막으로 PC 신호를 받은 시각 (0 이면 아직 못 받음), ended: 마지막 신호가 끝냄인지
export function pcLink(lastAt: number, ended: boolean, now: number): PcLink {
  if (lastAt === 0) return 'none'
  if (ended) return 'off'
  const gap = now - lastAt
  if (gap >= LINK.PC_GONE_MS) return 'off'
  if (gap >= LINK.LOST_MS) return 'lost'
  return 'live'
}

// PC 가 묶기 중이라 감지해야 하는지 (잠깐 끊긴 동안도 포함)
export const pcBinding = (link: PcLink) => link === 'live' || link === 'lost'
