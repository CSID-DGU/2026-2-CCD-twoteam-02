// 화면 공유 크게 보기 (#305). 줌 화면처럼 왼쪽에 공유 화면을 크게, 오른쪽에 참석자 얼굴 칸을 작게 띄웁니다.
//
// 공유 화면은 3D 가 아니라 HTML <video> 로 그려 글씨가 선명합니다(object-fit: contain 으로 비율 유지).
// 얼굴 칸은 빈 자리(투명)만 만들고, 그 자리에 회의실 3D 화면이 사람마다 얼굴을 그립니다(FaceTiles).
// 그래서 이 화면의 배경은 투명하고, 공유 화면 영역만 검게 칠합니다.
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import type { TileSlots } from './FaceTiles'
import { tileColumns } from './screenLogic'

const TILE_W = 200 // 얼굴 칸 가로(px, 가장 클 때). 세로는 4:3
const TILE_MIN_W = 96 // 화면이 낮아도 이보다 작게는 줄이지 않음
const TILE_GAP = 8
const NAME_H = 20 // 칸 아래 이름 줄 높이(px)
const CHROME_H = 16 * 2 + 12 + 40 // 위아래 여백 + 아래 버튼 줄 (얼굴 칸에 쓸 수 없는 높이)

// 화면 높이에 칸이 다 들어가는 가로 크기. 칸은 3D 로 그려 CSS 로 잘리지 않으므로 넘치지 않게 줄입니다.
function tileWidth(count: number, cols: number, viewH: number): number {
  const rows = Math.max(1, Math.ceil(count / cols))
  const perRow = (viewH - CHROME_H) / rows - TILE_GAP - NAME_H
  return Math.max(TILE_MIN_W, Math.min(TILE_W, Math.floor((perRow * 4) / 3)))
}

// 버튼을 눌러도 포커스가 남지 않게 (Enter 로 채팅을 열 때 버튼이 다시 눌리지 않게)
const keepFocus = (e: MouseEvent) => e.preventDefault()

export type TilePerson = { userId: string; nickname: string; host: boolean; micOff: boolean; speaking: boolean; me: boolean }

type Props = {
  stream: MediaStream | null
  sharerName: string
  people: TilePerson[]
  slots: TileSlots
  micOn: boolean
  onMic: () => void
  onClose: () => void
  closeKey: string // 크게 보기 단축키 글자
  micKey: string
}

export function BigScreen({ stream, sharerName, people, slots, micOn, onMic, onClose, closeKey, micKey }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [loadedFor, setLoadedFor] = useState<MediaStream | null>(null) // 첫 장면이 온 영상 (그 전에는 "연결 중…")
  const [viewH, setViewH] = useState(() => window.innerHeight)
  useEffect(() => {
    const v = video.current
    if (!v) return
    v.srcObject = stream
    void v.play().catch(() => {})
  }, [stream])
  useEffect(() => {
    const resize = () => setViewH(window.innerHeight)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  const cols = tileColumns(people.length)
  const tileW = tileWidth(people.length, cols, viewH)
  return (
    <div style={styles.root}>
      <div style={styles.main}>
        <div style={styles.screen}>
          <video ref={video} muted playsInline autoPlay style={styles.video} onLoadedData={() => setLoadedFor(stream)} />
          {(!stream || loadedFor !== stream) && <span style={styles.waiting}>연결 중…</span>}
          <span style={styles.caption}>{sharerName} 님의 화면</span>
        </div>
        <div style={{ ...styles.tiles, gridTemplateColumns: `repeat(${cols}, ${tileW}px)` }}>
          {people.map((p) => (
            <div key={p.userId} style={styles.tileBox}>
              <div
                ref={(el) => {
                  if (el) slots.current?.set(p.userId, el)
                  else slots.current?.delete(p.userId)
                }}
                style={{ ...styles.tile, width: tileW, height: (tileW * 3) / 4, outline: p.speaking ? '3px solid #22c55e' : '1px solid #3a3f4b' }}
              />
              <span style={styles.name}>
                {p.micOff && '🔇 '}
                {p.host && '👑 '}
                {p.nickname}
                {p.me && ' (나)'}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div style={styles.bar}>
        <button type="button" style={styles.button} onMouseDown={keepFocus} onClick={onClose}>
          크게 보기 닫기 (Esc·{closeKey})
        </button>
        <button type="button" style={micOn ? styles.micOn : styles.button} onMouseDown={keepFocus} onClick={onMic}>
          {micOn ? `🎤 마이크 끄기 (${micKey})` : `🔇 마이크 켜기 (${micKey})`}
        </button>
      </div>
    </div>
  )
}

const button: CSSProperties = {
  padding: '8px 14px', borderRadius: 8, border: 'none', background: 'rgba(32,35,42,.95)',
  color: '#fff', font: '14px system-ui, sans-serif', cursor: 'pointer',
}
const styles: Record<string, CSSProperties> = {
  // 채팅창(zIndex 15)·안내 창(20)보다 아래, 회의실 버튼보다 위
  root: { position: 'fixed', inset: 0, zIndex: 12, display: 'flex', flexDirection: 'column', gap: 12, padding: 16, boxSizing: 'border-box' },
  main: { flex: 1, minHeight: 0, display: 'flex', gap: 16 },
  screen: { position: 'relative', flex: 1, minWidth: 0, borderRadius: 8, background: '#000', overflow: 'hidden' },
  video: { width: '100%', height: '100%', objectFit: 'contain', display: 'block' },
  waiting: { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#aab0bb', font: '15px system-ui, sans-serif' },
  caption: {
    position: 'absolute', left: 12, top: 12, padding: '4px 10px', borderRadius: 6, background: 'rgba(0,0,0,.6)',
    color: '#fff', font: '13px system-ui, sans-serif',
  },
  tiles: { display: 'grid', gap: TILE_GAP, alignContent: 'start' },
  tileBox: { display: 'flex', flexDirection: 'column', gap: 4 },
  tile: { borderRadius: 8 },
  name: { color: '#fff', font: '13px system-ui, sans-serif', textShadow: '0 1px 2px #000', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: TILE_W, height: NAME_H - 4 },
  bar: { display: 'flex', justifyContent: 'center', gap: 8 },
  button,
  micOn: { ...button, background: '#22c55e', color: '#0b1a10', fontWeight: 600 },
}
