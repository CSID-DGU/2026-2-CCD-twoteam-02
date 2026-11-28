// 시각 고르기 칩 (플래너의 기상·취침). 브라우저 기본 시각 창 대신 창 색에 맞춘 작은 고르기 창을 띄웁니다.
//   칩을 누르면 왼쪽에 시(0~23), 오른쪽에 분(5분 단위). 시를 누르면 시가 바뀌고, 분을 누르면 바뀐 뒤 닫힘.
//   "지금"은 지금 시각(5분 단위로 내림), "지우기"는 비움.
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)
const pad = (n: number) => String(n).padStart(2, '0')

type Props = {
  label: string // "기상", "취침"
  icon: string
  value: string // "07:10" 또는 ''
  onChange: (v: string) => void
  defaultHour: number // 비어 있을 때 처음 보이고 분만 고르면 쓰는 시 (기상 7, 취침 23)
}

export function TimePicker({ label, icon, value, onChange, defaultHour }: Props) {
  const [open, setOpen] = useState(false)
  const [h, m] = value ? value.split(':').map(Number) : [null, null]
  const hourList = useRef<HTMLDivElement>(null)
  // 열 때 고른 시(없으면 defaultHour)가 보이게 스크롤
  useEffect(() => {
    if (!open || !hourList.current) return
    hourList.current.scrollTop = Math.max(0, ((h ?? defaultHour) - 2) * 28)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const set = (hour: number, minute: number) => onChange(`${pad(hour)}:${pad(minute)}`)
  const now = () => {
    const d = new Date()
    set(d.getHours(), Math.floor(d.getMinutes() / 5) * 5)
    setOpen(false)
  }

  return (
    <div style={{ position: 'relative' }}>
      <button type="button" style={{ ...styles.chip, ...(value ? styles.chipSet : null) }} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`${label} 시각 ${value || '없음'}`}>
        <span>{icon}</span>
        <span style={styles.k}>{label}</span>
        <b style={styles.v}>{value || '--:--'}</b>
      </button>
      {open && (
        <>
          <div style={styles.shade} onClick={() => setOpen(false)} />
          <div style={styles.pop} role="dialog" aria-label={`${label} 시각 고르기`}>
            <div style={styles.cols}>
              <div ref={hourList} style={styles.col}>
                {HOURS.map((x) => (
                  <button key={x} type="button" style={{ ...styles.cell, ...(x === h ? styles.on : null) }} onClick={() => set(x, m ?? 0)}>
                    {pad(x)}시
                  </button>
                ))}
              </div>
              <div style={styles.col}>
                {MINUTES.map((x) => (
                  <button
                    key={x}
                    type="button"
                    style={{ ...styles.cell, ...(x === m ? styles.on : null) }}
                    onClick={() => {
                      set(h ?? defaultHour, x)
                      setOpen(false)
                    }}
                  >
                    {pad(x)}분
                  </button>
                ))}
              </div>
            </div>
            <div style={styles.foot}>
              <button type="button" style={styles.footBtn} onClick={now}>지금</button>
              {value && (
                <button type="button" style={{ ...styles.footBtn, color: '#8d95a3' }} onClick={() => { onChange(''); setOpen(false) }}>
                  지우기
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  chip: { display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, border: '1px dashed #4b5563', background: 'transparent', color: '#e8ebf0', cursor: 'pointer', font: 'inherit', fontSize: 12 },
  chipSet: { border: '1px solid transparent', background: '#16181d' },
  k: { color: '#8d95a3', fontSize: 11 },
  v: { fontVariantNumeric: 'tabular-nums', fontSize: 13 },
  shade: { position: 'fixed', inset: 0, zIndex: 4 },
  pop: { position: 'absolute', left: 0, top: '100%', marginTop: 6, zIndex: 5, width: 168, padding: 6, background: '#2a2e36', borderRadius: 10, boxShadow: '0 10px 24px rgba(0,0,0,.5)' },
  cols: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 },
  col: { maxHeight: 196, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 },
  cell: { height: 26, flex: 'none', border: 'none', borderRadius: 6, background: 'transparent', color: '#cfd3da', cursor: 'pointer', font: 'inherit', fontSize: 13, fontVariantNumeric: 'tabular-nums' },
  on: { background: '#e8ebf0', color: '#16181d', fontWeight: 700 },
  foot: { display: 'flex', justifyContent: 'space-between', marginTop: 6, paddingTop: 6, borderTop: '1px solid #3a3f4b' },
  footBtn: { border: 'none', background: 'transparent', color: '#7ccf8f', cursor: 'pointer', font: 'inherit', fontSize: 12, padding: '2px 4px' },
}
