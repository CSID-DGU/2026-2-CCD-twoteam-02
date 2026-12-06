// 폰 묶기 (#658) 폰 화면 (/phone/코드). PC 의 QR 을 찍으면 열립니다. 로그인하지 않아도 됩니다.
//
// 폰을 눕히거나 세워서 가만히 두면 "놓임", 집어 들거나(기울기·돌림·밀기·화면 만짐) 다른 앱·잠금으로 가면 "들림"으로 PC 에 알립니다.
// 판정은 phoneLogic.ts 의 순수 로직이 하고, 여기서는 센서 값을 넘기고 상태를 보내고 화면을 그립니다.
//
// 쓰는 브라우저 기능
//   DeviceMotion: 움직임 센서(가속도·회전). 아이폰은 버튼을 눌러 허용을 받아야 하고 HTTPS 에서만 됩니다.
//   Screen Wake Lock: 화면이 저절로 꺼지지 않게 합니다. 꺼지면 센서가 멈춰 집어 들어도 모르기 때문입니다.
//   Page Visibility: 다른 앱·잠금으로 가면 알 수 있습니다.
// 센서 값 원본은 이 폰 밖으로 보내지 않습니다. 주소에 ?debug=1 을 붙이면 수치를 보고, ?sense=TILT_DEG=15 처럼 기준값을 바꿔 시험합니다.
//
// 놓여 있는 동안은 화면을 거의 검게 바꿉니다. 화면은 켜 둬야 센서가 오지만, 검은 화면은 배터리를 덜 쓰고 눈에도 덜 띕니다.
// 검은 화면에도 PC 의 지금 상태(공부 중·자리 이탈 등)를 표시등 색으로 흐리게 보여 줍니다.
// PC 에서 공부를 멈추면(중지·쉬는 시간) 검은 화면을 풀고 "중지 중"을 크게 보여 줍니다. 그동안은 폰을 써도 공부 시간에 영향이 없습니다.
//
// 흐름: 폰은 PC 를 따라갑니다(phoneLogic 의 pcLink). 폰에서 따로 시작하지 않습니다.
//   PC 가 폰 묶기로 공부하는 동안에만 센서와 화면 켜 두기를 켭니다.
//   [시작하기]는 센서 허용(아이폰)을 받는 버튼이라, PC 가 묶기 중인데 아직 허용을 안 받았을 때만 보입니다.
//   한 번 허용하면 이 페이지를 열어 둔 동안은 다시 누르지 않아도, PC 가 묶기를 시작할 때마다 자동으로 감지합니다.
//   PC 가 끝내면(일어남·묶기 끔·새 QR, 창 닫기·새로 고침) 감지를 멈추고 다음 묶기를 기다립니다.
//   창을 닫아 "끝냄"이 못 와도 PC 신호가 PC_GONE_MS 동안 없으면 같은 방식으로 멈춥니다.
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { LINK, initialMotion, isCode, liftBy, pcBinding, pcLink, senseFrom, stepMotion } from './phoneLogic'
import type { MotionState, PcLink, PhonePhase } from './phoneLogic'
import { openPhoneLink } from './phoneLink'
import type { PcMessage } from './phoneLink'
import { HomeScreenHint } from './HomeScreenHint'
import { useHomeScreen } from './homeScreen'
import { LIGHT_COLOR, lightOf } from '../space/status'
import type { PresenceStatus } from '../space/status'

const NO_SENSOR_MS = 1000 // 허용 뒤 이 시간 안에 센서 값이 안 오면 센서가 없는 기기로 봄
const TICK_MS = 200 // 화면을 다시 그리는 간격

// PC 의 지금 상태 (폰 화면에 크게)
const PC_STATUS: Partial<Record<PresenceStatus, string>> = {
  focus: '공부 중',
  hold: '확인 중',
  outframe: '자세 확인 중',
  away: '자리 이탈',
  drowsy: '졸음',
  offscreen: '다른 화면 사용 중',
  phone: '휴대폰 사용',
}

// 아이폰 사파리에만 있는 센서 허용 요청
type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> }

// 화면 켜 두기를 쓸 수 있는 브라우저인지
const WAKE_OK = typeof navigator !== 'undefined' && 'wakeLock' in navigator

// 화면에 그릴 것 (센서는 1초에 수십 번 오므로 ref 에 두고, TICK_MS 마다 이 값으로 옮겨 그림)
type Snapshot = { phase: PhonePhase; motion: MotionState; sensor: string; pc: PcMessage | null; link: PcLink; wake: boolean; now: number }

export function PhonePage() {
  const code = window.location.pathname.split('/')[2]
  const params = new URLSearchParams(window.location.search)
  const debug = params.get('debug') === '1'
  const [sense] = useState(() => senseFrom(params.get('sense')))

  const [permitted, setPermitted] = useState(false) // [시작하기]로 센서 허용을 받음 (이 페이지를 연 동안 유지)
  const [problem, setProblem] = useState('') // 센서 허용 거절 등
  const motion = useRef<MotionState>(initialMotion)
  const sensor = useRef<'unknown' | 'ok' | 'none'>('unknown')
  const sensingRef = useRef(false) // 지금 감지 중 (아래 sensing 을 ref 로도 들고 있음. 센서 콜백에서 읽음)
  const pc = useRef<{ message: PcMessage | null; at: number }>({ message: null, at: 0 })
  const sendRef = useRef<(phase: PhonePhase) => void>(() => {})
  const lastSent = useRef<PhonePhase | null>(null)
  const wakeLock = useRef<WakeLockSentinel | null>(null) // 잡은 화면 켜 두기 (없으면 null)
  const wakePending = useRef(false) // 화면 켜 두기를 요청하는 중 (두 번 잡지 않게)
  const home = useHomeScreen() // 화면이 어두워져도 설치 창·앱 정보를 붙잡아 두도록 여기서 부름
  const [snap, setSnap] = useState<Snapshot>({ phase: 'waiting', motion: initialMotion, sensor: 'unknown', pc: null, link: 'none', wake: false, now: 0 })

  // 지금 PC 로 보낼 상태
  const phaseNow = (): PhonePhase => {
    if (document.hidden) return 'hidden'
    if (!sensingRef.current) return 'waiting'
    if (sensor.current === 'none') return 'nosensor'
    return motion.current.phase
  }
  // 상태가 바뀌었으면 바로 보냅니다 (연결 신호는 아래에서 1초마다 따로)
  const sendIfChanged = () => {
    const phase = phaseNow()
    if (phase !== lastSent.current) sendRef.current(phase)
  }

  // PC 와 같은 방에 들어갑니다.
  useEffect(() => {
    if (!isCode(code)) return
    const link = openPhoneLink(
      code,
      'phone',
      (message) => {
        pc.current = { message, at: Date.now() }
      },
      () => sendRef.current(phaseNow()),
    )
    sendRef.current = (phase) => {
      lastSent.current = phase
      link.send({ phase })
    }
    const beat = window.setInterval(() => sendRef.current(phaseNow()), LINK.HEARTBEAT_MS)
    // 화면 갱신: ref 에 있는 값을 화면 상태로 옮깁니다. PC 가 묶기 중인지(link)도 여기서 정해, 감지를 켜고 끕니다.
    const tick = window.setInterval(() => {
      const now = Date.now()
      const link = pcLink(pc.current.at, pc.current.message?.ended === true, now)
      setSnap({ phase: phaseNow(), motion: motion.current, sensor: sensor.current, pc: pc.current.message, link, wake: wakeLock.current !== null, now })
    }, TICK_MS)
    return () => {
      window.clearInterval(beat)
      window.clearInterval(tick)
      sendRef.current = () => {}
      link.close()
    }
    // phaseNow 는 ref 만 읽어 매번 같은 결과를 내므로 다시 연결하지 않습니다.
  }, [code])

  // 코드 없이 열었을 때도(센서 시험) 화면은 갱신합니다.
  useEffect(() => {
    if (isCode(code)) return
    const tick = window.setInterval(() => setSnap({ phase: phaseNow(), motion: motion.current, sensor: sensor.current, pc: null, link: 'none', wake: wakeLock.current !== null, now: Date.now() }), TICK_MS)
    return () => window.clearInterval(tick)
  }, [code])

  // 화면 켜 두기. 감지를 시작할 때와 페이지로 돌아올 때마다 다시 잡습니다(벗어나면 브라우저가 풀어 버림).
  // 버튼을 누르지 않고 자동으로 시작할 때 브라우저가 거절하면, 화면을 처음 만질 때 다시 잡습니다(아래 onTouch).
  const keepAwake = async () => {
    if (!WAKE_OK || wakeLock.current || wakePending.current) return
    wakePending.current = true
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (!sensingRef.current) {
        void lock.release() // 기다리는 사이 감지가 꺼짐 (PC 가 끝냄)
        return
      }
      wakeLock.current = lock
      lock.addEventListener('release', () => {
        if (wakeLock.current === lock) wakeLock.current = null
      })
    } catch {
      // 거절되면 화면을 처음 만질 때 다시 잡습니다.
    } finally {
      wakePending.current = false
    }
  }

  // 감지할지: 센서 허용을 받았고 PC 가 폰 묶기 중일 때. 코드 없이 연 센서 시험(?debug=1)은 허용만 받으면 감지합니다.
  const sensing = permitted && (isCode(code) ? pcBinding(snap.link) : debug)

  // 센서·페이지 벗어남·화면 만짐·화면 방향을 받고, 화면 켜 두기를 잡습니다. 감지가 꺼지면 모두 풀고 처음 상태로.
  useEffect(() => {
    if (!sensing) return
    sensingRef.current = true
    motion.current = initialMotion
    sensor.current = 'unknown'
    void keepAwake()
    sendIfChanged()
    const onMotion = (e: DeviceMotionEvent) => {
      if (!sensingRef.current) return // 멈춘 뒤 듣기를 풀기 전에 들어온 값은 버림
      const g = e.accelerationIncludingGravity
      if (!g || g.x === null || g.y === null || g.z === null) return
      sensor.current = 'ok'
      const a = e.acceleration
      const r = e.rotationRate
      motion.current = stepMotion(
        motion.current,
        {
          t: Date.now(),
          gravity: { x: g.x, y: g.y, z: g.z },
          motion: a && a.x !== null && a.y !== null && a.z !== null ? { x: a.x, y: a.y, z: a.z } : null,
          rotation: r && r.alpha !== null && r.beta !== null && r.gamma !== null ? { x: r.alpha, y: r.beta, z: r.gamma } : null,
        },
        sense,
      )
      sendIfChanged()
    }
    const lift = (reason: 'touch' | 'screen' | 'hidden') => {
      if (!sensingRef.current) return
      motion.current = liftBy(motion.current, reason)
      sendIfChanged()
    }
    const onVisible = () => {
      if (document.hidden) lift('hidden')
      else {
        void keepAwake()
        sendIfChanged()
      }
    }
    const onTouch = () => {
      lift('touch')
      void keepAwake() // 자동 시작 때 못 잡았으면 여기서 (만지는 것은 브라우저가 허락하는 순간)
    }
    const onTurn = () => lift('screen')
    window.addEventListener('devicemotion', onMotion)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pointerdown', onTouch)
    screen.orientation?.addEventListener('change', onTurn)
    const noSensor = window.setTimeout(() => {
      if (sensor.current === 'unknown') {
        sensor.current = 'none'
        sendIfChanged()
      }
    }, NO_SENSOR_MS)
    return () => {
      window.removeEventListener('devicemotion', onMotion)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pointerdown', onTouch)
      screen.orientation?.removeEventListener('change', onTurn)
      window.clearTimeout(noSensor)
      sensingRef.current = false
      motion.current = initialMotion
      sensor.current = 'unknown'
      void wakeLock.current?.release()
      wakeLock.current = null
      sendIfChanged() // 준비(waiting)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sensing, sense])

  // 감지가 꺼져 있으면 화면 켜 두기도 풉니다 ([시작하기]를 누른 순간 PC 가 끝내 위 효과가 돌지 않은 경우까지).
  useEffect(() => {
    if (sensing) return
    sensingRef.current = false
    void wakeLock.current?.release()
    wakeLock.current = null
  }, [sensing])

  // 나갈 때 화면 켜 두기를 풉니다.
  useEffect(() => () => void wakeLock.current?.release(), [])

  // [시작하기]: 아이폰은 이 버튼을 누른 순간에만 센서 허용을 물을 수 있습니다. 허용을 받으면 감지는 위 sensing 이 켭니다.
  async function start() {
    setProblem('')
    const ask = (window.DeviceMotionEvent as unknown as MotionPermission | undefined)?.requestPermission
    if (ask) {
      try {
        if ((await ask()) !== 'granted') {
          setProblem('움직임 센서를 허용해야 쓸 수 있어요. 사파리를 닫았다 다시 열고 허용을 눌러 주세요.')
          return
        }
      } catch {
        setProblem('움직임 센서 허용을 받지 못했어요. 주소가 https 인지 확인해 주세요.')
        return
      }
    }
    sensingRef.current = true // 버튼은 PC 가 묶기 중일 때만 보이므로 곧 감지가 켜짐 (화면 켜 두기를 바로 받으려고 미리 켬)
    void keepAwake() // 버튼을 누른 순간이라 아이폰도 화면 켜 두기를 허락함
    setPermitted(true)
  }

  const { phase, motion: m, pc: pcInfo, link } = snap
  const pcLost = link === 'lost'
  const live = link === 'live' && pcInfo !== null // PC 가 지금 보내고 있는 상태
  const binding = isCode(code) && pcBinding(link) // PC 가 폰 묶기 중
  const settleLeft = sensing && m.stillSince !== null && phase !== 'placed' ? Math.max(0, sense.SETTLE_MS - (snap.now - m.stillSince)) : null
  const halt = live ? (pcInfo.halt ?? null) : null // PC 에서 공부를 멈춤 (중지·쉬는 시간)
  // PC 를 기다리는 중: 아직 연결 전(none) 또는 PC 가 끝냄·사라짐(off)
  const waitFor = !isCode(code) ? null : link === 'none' ? WAIT.none : link === 'off' ? (pcInfo?.ended ? WAIT.ended : WAIT.gone) : null
  const big = waitFor ?? (halt ? HALT[halt] : BIG[phase])
  const pcLight = pcInfo?.status ? lightOf(pcInfo.status) : null // 공부 전·멈춤(idle)은 색 없음
  const pcText = live && pcInfo.status ? PC_STATUS[pcInfo.status] : undefined
  const showStart = !permitted && (binding || (!isCode(code) && debug)) // 허용 버튼: PC 가 묶기 중인데 아직 허용 전일 때만
  // 놓여 있으면 화면을 거의 검게 (폰을 들거나 화면을 만지면 "들림"이 되어 다시 밝아짐). 공부를 멈췄으면 밝게 둠
  const dim = sensing && phase === 'placed' && !halt

  const debugBox = debug && (
    <pre style={styles.debug}>
      {[
        `phase ${phase}  sensor ${snap.sensor}  wake ${snap.wake ? 'on' : 'off'}  link ${link}`,
        `tilt ${m.readout.tilt.toFixed(1)}° (> ${sense.TILT_DEG})`,
        `rot ${m.readout.rot.toFixed(1)}°/s (> ${sense.TURN_DEG_S})  acc ${m.readout.acc.toFixed(2)} (> ${m.readout.pushLimit.toFixed(2)})`,
        `noise ${m.noise.toFixed(3)}  떨림 ${m.tremors}  들림 ${m.lifts}  이유 ${m.reason ?? '-'}`,
        `sense ${Object.entries(sense).map(([k, v]) => `${k}=${v}`).join(',')}`,
      ].join('\n')}
    </pre>
  )

  if (dim) {
    return (
      <div style={styles.dimRoot}>
        <div style={{ ...styles.dimMain, ...(pcLost ? styles.dimLost : pcText && pcLight ? { color: LIGHT_COLOR[pcLight] } : null) }}>
          {pcLost ? 'PC 와 연결이 끊겼어요' : pcText ? `● ${pcText}` : '놓여 있어요'}
          {live && pcInfo.subject ? ` · ${pcInfo.subject}` : ''}
        </div>
        <div style={styles.dimSub}>{pcText ? '폰 놓여 있음 · ' : ''}들거나 만지면 다시 밝아져요</div>
        {!WAKE_OK && <div style={styles.dimSub}>이 브라우저는 화면 켜 두기를 못 해요. 설정에서 자동 잠금을 꺼 주세요.</div>}
        {debugBox}
      </div>
    )
  }

  return (
    <div style={styles.root}>
      <div style={styles.top}>
        <span style={styles.brand}>두뜀 · 폰 묶기</span>
        <span style={{ color: TOP[topOf(code, link, pcInfo)].color }}>{TOP[topOf(code, link, pcInfo)].text}</span>
      </div>

      {!isCode(code) && <div style={styles.note}>PC 공부 시작 화면에서 "폰 묶기"를 고르고 QR 을 찍어 열어 주세요.</div>}

      <div style={{ ...styles.circle, background: big.color }}>
        <div style={styles.bigText}>{big.text}</div>
        {settleLeft !== null && !halt && <div style={styles.subText}>{Math.ceil(settleLeft / 1000)}초만 그대로…</div>}
      </div>
      <div style={styles.help}>{big.help}</div>

      {live && (
        <div style={styles.pc}>
          {pcInfo.subject && <div style={styles.subject}>{pcInfo.subject}</div>}
          {pcInfo.status && PC_STATUS[pcInfo.status] && (
            <div style={{ color: pcLight ? LIGHT_COLOR[pcLight] : '#cbd5e1', fontWeight: 600 }}>● {PC_STATUS[pcInfo.status]}</div>
          )}
        </div>
      )}

      {showStart && (
        <button type="button" style={styles.start} onClick={() => void start()}>
          시작하기
        </button>
      )}
      {problem && <div style={styles.problem}>{problem}</div>}
      {sensing && !WAKE_OK && <div style={styles.problem}>이 브라우저는 화면 켜 두기를 못 해요. 설정에서 자동 잠금을 꺼 주세요.</div>}
      {sensing && WAKE_OK && !snap.wake && phase !== 'hidden' && <div style={styles.note}>화면이 꺼지지 않게 켜 두는 중… 계속 보이면 화면을 한 번 눌러 주세요.</div>}

      {isCode(code) && <HomeScreenHint home={home} />}

      <div style={styles.privacy}>움직임 센서 값은 이 폰 밖으로 보내지 않아요. PC 에는 놓임·들림만 알려요.</div>

      {debugBox}
    </div>
  )
}

// 위쪽 연결 표시
type Top = 'nocode' | 'none' | 'live' | 'lost' | 'ended' | 'gone'
const TOP: Record<Top, { color: string; text: string }> = {
  nocode: { color: '#f87171', text: '연결 코드 없음' },
  none: { color: '#aab0bb', text: 'PC 기다리는 중' },
  live: { color: '#4ade80', text: 'PC 와 연결됨' },
  lost: { color: '#f87171', text: 'PC 와 연결이 끊겼어요' },
  ended: { color: '#aab0bb', text: 'PC 에서 공부를 끝냈어요' },
  gone: { color: '#f87171', text: 'PC 와 연결이 끊겼어요' },
}
function topOf(code: string | undefined, link: PcLink, pc: PcMessage | null): Top {
  if (!isCode(code)) return 'nocode'
  if (link === 'off') return pc?.ended ? 'ended' : 'gone'
  return link
}

// PC 를 기다리는 중 (감지 꺼짐, [시작하기] 없음). PC 가 폰 묶기를 시작하면 자동으로 이어집니다.
const WAIT_COLOR = '#374151'
const WAIT = {
  none: { color: WAIT_COLOR, text: '대기', help: 'PC 에서 폰 묶기로 공부를 시작하면 자동으로 연결돼요. 이 페이지를 열어 두세요.' },
  ended: { color: WAIT_COLOR, text: '대기', help: 'PC 에서 공부를 끝냈어요. 다음에 폰 묶기로 시작하면 자동으로 연결돼요.' },
  gone: { color: WAIT_COLOR, text: '대기', help: 'PC 와 연결이 끊겨 감지를 멈췄어요. PC 에서 다시 폰 묶기로 시작하면 자동으로 연결돼요.' },
}

// PC 에서 공부를 멈췄을 때 (가운데 동그라미를 이것으로 바꿈)
const HALT_HELP = '지금은 폰을 써도 공부 시간에 영향이 없어요. 다시 시작하기 전에 내려놓아 주세요.'
const HALT: Record<'paused' | 'break', { color: string; text: string; help: string }> = {
  paused: { color: '#374151', text: '⏸ 공부 중지 중', help: HALT_HELP },
  break: { color: '#374151', text: '☕ 쉬는 시간', help: HALT_HELP },
}

// 가운데 큰 동그라미
const BIG: Record<PhonePhase, { color: string; text: string; help: string }> = {
  waiting: { color: '#374151', text: '준비', help: '[시작하기]를 누르고 움직임 센서를 허용해 주세요.' },
  nosensor: { color: '#7f1d1d', text: '센서 없음', help: '이 기기는 움직임 센서를 쓸 수 없어요. PC 에서 다른 방식을 골라 주세요.' },
  settling: { color: '#a16207', text: '놓아 두세요', help: '책상에 눕히거나 벽에 세워서 2초 동안 그대로 두세요.' },
  placed: { color: '#15803d', text: '놓여 있어요', help: '이대로 두고 공부하세요. 폰을 들거나 다른 앱으로 가면 PC 에 알려요.' },
  lifted: { color: '#b91c1c', text: '폰을 들었어요', help: '다시 눕히거나 세워서 가만히 두세요. 5초 넘게 들고 있으면 휴대폰 사용으로 봐요.' },
  hidden: { color: '#b91c1c', text: '페이지를 벗어남', help: '다른 앱으로 가면 바로 휴대폰 사용으로 봐요. 이 페이지로 돌아와 다시 놓아 두세요.' },
}

const styles: Record<string, CSSProperties> = {
  root: {
    minHeight: '100dvh', boxSizing: 'border-box', padding: '16px 20px 24px', background: '#16181d', color: '#fff',
    font: '15px/1.5 system-ui, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14,
    userSelect: 'none', WebkitUserSelect: 'none',
  },
  top: { alignSelf: 'stretch', display: 'flex', justifyContent: 'space-between', fontSize: 13 },
  brand: { fontWeight: 600, color: '#cbd5e1' },
  circle: {
    width: 'min(70vw, 280px)', aspectRatio: '1', borderRadius: '50%', display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', marginTop: 12, transition: 'background .3s',
  },
  bigText: { fontSize: 28, fontWeight: 700 },
  subText: { fontSize: 15, opacity: 0.85 },
  help: { color: '#cbd5e1', textAlign: 'center', maxWidth: 320 },
  pc: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 },
  subject: { fontSize: 20, fontWeight: 600 },
  start: {
    padding: '12px 28px', borderRadius: 10, border: 'none', background: '#22c55e', color: '#0b1a10',
    fontSize: 18, fontWeight: 700, cursor: 'pointer',
  },
  problem: { color: '#f87171', textAlign: 'center', maxWidth: 320 },
  note: { color: '#aab0bb', textAlign: 'center', maxWidth: 320, fontSize: 13 },
  // 놓여 있을 때: 거의 검은 화면에 흐린 글자만
  dimRoot: {
    minHeight: '100dvh', boxSizing: 'border-box', padding: 24, background: '#000', color: '#52525b',
    font: '14px/1.6 system-ui, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6,
    userSelect: 'none', WebkitUserSelect: 'none', textAlign: 'center',
  },
  dimMain: { fontSize: 16, color: '#71717a', opacity: 0.75 }, // 표시등 색도 흐리게
  dimLost: { color: '#ef4444', opacity: 1, fontWeight: 600 }, // PC 와 끊김은 어두운 화면에서도 눈에 띄게
  dimSub: { fontSize: 12, color: '#3f3f46' },
  privacy: { color: '#6b7280', fontSize: 12, textAlign: 'center', maxWidth: 320, marginTop: 'auto' },
  debug: { alignSelf: 'stretch', textAlign: 'left', margin: 0, padding: 8, borderRadius: 8, background: '#0b0c0f', color: '#a3e635', fontSize: 11, whiteSpace: 'pre-wrap' },
}
