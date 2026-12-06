// 폰 묶기 (#658) PC 화면: QR 을 띄우고, 폰이 연결돼 놓일 때까지 단계별로 안내합니다.
//
// start: 공부 시작 전 (가운데 창). 폰이 놓이면 onReady 로 알리고, [취소]면 공부 시작 창으로 돌아갑니다.
// reconnect: 공부 중 연결이 끊겼을 때 (화면 가운데 경고). 끊긴 것을 모르고 계속 공부하지 않게 눈에 띄게 띄우고,
//   화면을 가리지는 않습니다. 폰이 다시 연결되면 저절로 닫힙니다.
// QR 그림은 qrcode-generator 로 이 컴퓨터 안에서 만듭니다(코드를 외부 QR 사이트로 보내지 않음).
// 코드는 다음에도 그대로 쓰므로(phoneCode.ts), 폰에서 이 주소를 열어 두면 찍지 않아도 이어집니다. [새 QR 만들기]로 바꿀 수 있습니다.
import { useEffect, useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import qrcode from 'qrcode-generator'
import { phoneUrl } from './phoneLink'
import type { BoundView } from './phoneLogic'

// 지금 폰 상태를 한 줄로
const VIEW_TEXT: Record<BoundView, string> = {
  none: '폰으로 QR 을 찍어 주세요',
  lost: '폰과 연결이 끊겼어요. 폰에서 페이지를 다시 열거나 QR 을 다시 찍어 주세요',
  waiting: '폰에서 [시작하기]를 눌러 움직임 센서를 허용해 주세요',
  nosensor: '이 폰은 움직임 센서를 쓸 수 없어요. 다른 폰이나 다른 방식을 골라 주세요',
  settling: '폰을 눕히거나 세워서 가만히 두세요 (2초)',
  lifted: '폰을 눕히거나 세워서 가만히 두세요 (2초)',
  hidden: '폰에서 이 페이지로 돌아와 주세요',
  placed: '놓였어요!',
}

type Props = {
  code: string | null // null: 코드를 불러오는 중 (QR 자리에 "준비 중")
  view: BoundView
  mode: 'start' | 'reconnect'
  onReady?: () => void // start: 폰이 놓임
  onCancel: () => void // start: 취소(공부 시작 창으로), reconnect: 닫기
  onNewCode: () => void // 새 코드로 바꿈 (폰을 바꾸거나 다시 묶을 때)
}

export function PhoneBindDialog({ code, view, mode, onReady, onCancel, onNewCode }: Props) {
  const url = code ? phoneUrl(code) : null
  const qr = useMemo(() => {
    if (!url) return null
    const q = qrcode(0, 'M')
    q.addData(url)
    q.make()
    return q.createDataURL(5, 2)
  }, [url])

  // 폰이 놓이면 바로 넘어갑니다. 놓임으로 바뀐 순간에 한 번만 부릅니다(onReady 가 새로 만들어져도 다시 부르지 않게 ref 로 읽음).
  const readyRef = useRef(onReady)
  useEffect(() => {
    readyRef.current = onReady
  }, [onReady])
  useEffect(() => {
    if (view === 'placed') readyRef.current?.()
  }, [view])

  const connected = view !== 'none' && view !== 'lost'
  const steps = [
    { done: connected, text: '폰 카메라로 QR 찍기 (전에 연 폰 화면이 있으면 그 화면을 열기)' },
    { done: connected && view !== 'waiting' && view !== 'nosensor', text: '폰에서 [시작하기] 누르기' },
    { done: view === 'placed', text: '폰을 눕히거나 세워서 가만히 두기' },
  ]

  return (
    <div style={mode === 'start' ? styles.backdrop : styles.center}>
      <div style={mode === 'start' ? styles.panel : styles.warning}>
        <div style={styles.title}>{mode === 'start' ? '📱 폰 묶기' : '⚠️ 폰과 연결이 끊겼어요'}</div>
        {mode === 'reconnect' && (
          <div style={styles.warnText}>끊긴 동안은 휴대폰 사용으로 봐서 공부 시간이 멈춰요. 폰에서 폰 묶기 페이지를 다시 열거나 QR 을 찍어 주세요.</div>
        )}
        {qr ? <img src={qr} alt="폰으로 찍을 QR" style={styles.qr} /> : <div style={{ ...styles.qr, ...styles.qrWait }}>QR 준비 중…</div>}
        {url && <div style={styles.url}>{url}</div>}
        {mode === 'start' && (
          <ol style={styles.steps}>
            {steps.map((s) => (
              <li key={s.text} style={{ color: s.done ? '#4ade80' : '#cbd5e1' }}>
                {s.done ? '✓ ' : ''}
                {s.text}
              </li>
            ))}
          </ol>
        )}
        {mode === 'start' && <div style={{ ...styles.now, color: view === 'nosensor' || view === 'lost' ? '#f87171' : '#facc15' }}>{VIEW_TEXT[view]}</div>}
        {mode === 'start' && (
          <div style={styles.hint}>
            폰 화면은 켜 둔 채로 두세요(놓아 두면 폰 화면이 어두워져요). 폰을 들면 5초 뒤부터, 다른 앱으로 가면 바로 휴대폰 사용으로 봐요.
            폰에서 이 주소를 홈 화면에 추가해 두면 다음부터는 QR 을 찍지 않아도 돼요.
          </div>
        )}
        <div style={styles.actions}>
          <button type="button" style={styles.link} onClick={onNewCode}>
            새 QR 만들기
          </button>
          <button type="button" style={styles.secondary} onClick={onCancel}>
            {mode === 'start' ? '취소' : '닫기'}
          </button>
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  // 공부 시작 창(20)과 같은 높이
  backdrop: { position: 'fixed', inset: 0, zIndex: 20, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,.45)' },
  // 공부 막대(10) 위, 채팅(15) 아래. 화면 가운데 (뒤를 어둡게 가리지 않음)
  center: { position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', zIndex: 12 },
  panel: {
    width: 340, padding: 20, borderRadius: 12, background: '#20232a', color: '#fff',
    font: '14px/1.6 system-ui, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
  },
  warning: {
    width: 300, padding: 18, borderRadius: 12, background: 'rgba(32,35,42,.97)', color: '#fff', border: '2px solid #ef4444',
    boxShadow: '0 8px 32px rgba(0,0,0,.5)', font: '14px/1.6 system-ui, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
  },
  warnText: { color: '#fca5a5', fontSize: 13, textAlign: 'center' },
  title: { fontSize: 17, fontWeight: 600, alignSelf: 'flex-start' },
  qr: { width: 180, height: 180, imageRendering: 'pixelated', background: '#fff', borderRadius: 8 },
  qrWait: { display: 'grid', placeItems: 'center', background: '#2a2e36', color: '#8b93a1', fontSize: 13 },
  url: { color: '#8b93a1', fontSize: 11, wordBreak: 'break-all', textAlign: 'center' },
  steps: { margin: 0, paddingLeft: 20, alignSelf: 'stretch' },
  now: { fontWeight: 600, textAlign: 'center' },
  hint: { color: '#aab0bb', fontSize: 12 },
  actions: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', alignSelf: 'stretch' },
  link: { padding: 0, border: 'none', background: 'none', color: '#aab0bb', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 12 },
  secondary: {
    padding: '6px 12px', borderRadius: 6, border: '1px solid #4b5563', background: 'transparent',
    color: '#fff', cursor: 'pointer', font: 'inherit',
  },
}
