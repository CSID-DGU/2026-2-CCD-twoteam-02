// 플래너 [D-day] 탭: 시험 같은 날을 한 번 정해 두면 날마다 "D-12"처럼 남은 날이 줄어듭니다. 계정에 저장(profiles.ddays, 0079), 최대 MAX_DDAYS 개.
// [일] 화면 위에는 다가오는 D-day 가 작은 칩으로 보입니다. 날짜는 브라우저 기본 창 대신 같은 모양의 작은 달력으로 고릅니다(DatePicker).
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { MAX_DDAYS, ddayText, shiftDay, weekdayOf } from './plannerLogic'
import type { Dday } from './plannerLogic'
import { useDdays } from './useDdays'
import { monthCells } from '../study/calendarLogic'

const WEEK = ['월', '화', '수', '목', '금', '토', '일']
const label = (day: string) => `${Number(day.slice(0, 4))}. ${Number(day.slice(5, 7))}. ${Number(day.slice(8))} (${weekdayOf(day)})`

// 날짜 고르기 칩 + 작은 달력
function DatePicker({ value, today, onChange }: { value: string; today: string; onChange: (day: string) => void }) {
  const [open, setOpen] = useState(false)
  const base = value || today
  const [month, setMonth] = useState(() => new Date(Number(base.slice(0, 4)), Number(base.slice(5, 7)) - 1, 1))
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))
  return (
    <div style={{ position: 'relative' }}>
      <button type="button" style={styles.dateChip} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        📅 {value ? label(value) : '날짜 고르기'}
      </button>
      {open && (
        <>
          <div style={styles.shade} onClick={() => setOpen(false)} />
          <div style={styles.pop} role="dialog" aria-label="날짜 고르기">
            <div style={styles.popHead}>
              <button type="button" style={styles.nav} onClick={() => move(-1)} aria-label="이전 달">‹</button>
              <b>{month.getFullYear()}년 {month.getMonth() + 1}월</b>
              <button type="button" style={styles.nav} onClick={() => move(1)} aria-label="다음 달">›</button>
            </div>
            <div style={styles.cal}>
              {WEEK.map((w) => (
                <span key={w} style={styles.week}>{w}</span>
              ))}
              {monthCells(month).map((c) => (
                <button
                  key={c.key}
                  type="button"
                  disabled={!c.inMonth}
                  onClick={() => {
                    onChange(c.key)
                    setOpen(false)
                  }}
                  style={{ ...styles.day, ...(c.inMonth ? null : { opacity: 0.2 }), ...(c.key === value ? styles.dayOn : c.key === today ? styles.dayToday : null) }}
                >
                  {c.day}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function DdayView({ today }: { today: string }) {
  const { list, loaded, save } = useDdays()
  const [error, setError] = useState('')
  const put = (next: Dday[]) => {
    void save(next).then((err) => {
      setError(err)
      if (err) window.setTimeout(() => setError(''), 4000)
    })
  }
  // 이름은 칸에서 바로 고치고, 칸을 벗어날 때 저장 (글자마다 저장하지 않게)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const commitLabel = (i: number) => {
    const v = drafts[i]
    if (v === undefined) return
    setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => Number(k) !== i)))
    if (v !== list[i].label) put(list.map((d, j) => (j === i ? { ...d, label: v } : d)))
  }
  const defaultDate = shiftDay(today, 30) // 새 D-day 는 한 달 뒤로 시작 (고쳐 쓰면 됨)

  if (!loaded) return <p style={styles.muted}>불러오는 중…</p>
  return (
    <div style={styles.body}>
      {list.map((d, i) => {
        const left = ddayText(d.date, today)
        const past = d.date < today
        return (
          <section key={i} style={{ ...styles.card, ...(past ? { opacity: 0.55 } : null) }}>
            <b style={{ ...styles.count, ...(left === 'D-DAY' ? { color: '#f87171' } : null) }}>{left}</b>
            <div style={styles.fields}>
              <input
                value={drafts[i] ?? d.label}
                maxLength={20}
                placeholder="이름 (예: 중간고사)"
                onChange={(e) => setDrafts((x) => ({ ...x, [i]: e.target.value }))}
                onBlur={() => commitLabel(i)}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                style={styles.name}
              />
              <DatePicker value={d.date} today={today} onChange={(date) => put(list.map((x, j) => (j === i ? { ...x, date } : x)))} />
            </div>
            <button type="button" style={styles.remove} onClick={() => put(list.filter((_, j) => j !== i))} aria-label={`${d.label || 'D-day'} 지우기`}>
              ✕
            </button>
          </section>
        )
      })}
      {list.length < MAX_DDAYS && (
        <button type="button" style={styles.add} onClick={() => put([...list, { label: '', date: defaultDate }])}>
          + D-day 추가
        </button>
      )}
      {error && <p style={styles.error}>{error}</p>}
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  body: { display: 'flex', flexDirection: 'column', gap: 8 },
  muted: { margin: 0, fontSize: 12, color: '#8d95a3' },
  error: { margin: 0, fontSize: 12, color: '#f87171' },
  card: { display: 'flex', alignItems: 'center', gap: 12, background: '#20232a', borderRadius: 12, padding: '10px 12px' },
  count: { minWidth: 64, fontSize: 20, color: '#fbbf24', fontVariantNumeric: 'tabular-nums' },
  fields: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' },
  name: { width: '100%', boxSizing: 'border-box', background: 'transparent', border: 'none', borderBottom: '1px solid #2f333c', outline: 'none', color: '#e8ebf0', font: 'inherit', fontSize: 14, padding: '2px 0' },
  remove: { border: 'none', background: 'transparent', color: '#6b7280', cursor: 'pointer', fontSize: 14 },
  add: { alignSelf: 'flex-start', padding: '6px 12px', borderRadius: 999, border: '1px dashed #4b5563', background: 'transparent', color: '#cfd3da', cursor: 'pointer', font: 'inherit', fontSize: 13 },
  dateChip: { padding: '3px 10px', borderRadius: 999, border: 'none', background: '#16181d', color: '#cfd3da', cursor: 'pointer', font: 'inherit', fontSize: 12 },
  shade: { position: 'fixed', inset: 0, zIndex: 4 },
  pop: { position: 'absolute', left: 0, top: '100%', marginTop: 6, zIndex: 5, width: 224, padding: 8, background: '#2a2e36', borderRadius: 10, boxShadow: '0 10px 24px rgba(0,0,0,.5)' },
  popHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 },
  nav: { width: 26, height: 24, border: 'none', borderRadius: 6, background: 'transparent', color: '#cfd3da', cursor: 'pointer', fontSize: 16 },
  cal: { display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 },
  week: { fontSize: 10, color: '#8d95a3', textAlign: 'center', paddingBottom: 2 },
  day: { height: 26, border: 'none', borderRadius: 6, background: 'transparent', color: '#cfd3da', cursor: 'pointer', font: 'inherit', fontSize: 12, padding: 0 },
  dayOn: { background: '#e8ebf0', color: '#16181d', fontWeight: 700 },
  dayToday: { boxShadow: 'inset 0 0 0 1px #6b7280' },
}
