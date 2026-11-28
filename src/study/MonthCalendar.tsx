// 플래너 [월] 달력: 칸마다 날짜와 그날 집중 시간, 많이 한 날일수록 진한 초록.
// 칸을 누르면 그날 [일]로 가고(onPick), 칸 귀퉁이 OFF 로 쉬는 날을 켜고 끕니다.
// 라이브러리 없이 HTML 격자로 그립니다. 계산은 calendarLogic (Node 로 검사).
import type { CSSProperties } from 'react'
import { dayKey, formatClock, monthCells, relativeHeat } from './calendarLogic'

const WEEK = ['월', '화', '수', '목', '금', '토', '일']
// 칸 색 5단계 (0: 안 함 … 4: 내 기준으로 아주 많이, calendarLogic.relativeHeat).
// 어두운 카드 위에서는 어두운 초록이 오히려 "진해" 보여서, 같은 초록을 옅게(투명하게) → 선명하게 칠함. 많이 할수록 선명
const HEAT_COLORS = ['#2a2e36', 'rgba(63,165,102,.22)', 'rgba(63,165,102,.45)', 'rgba(63,165,102,.72)', '#43b06c']

type Props = {
  anchor: Date
  seconds: number[] // byDayOfMonth: 1일 ~ 말일
  rest: Set<string> // 쉬는 날 (dayKey)
  today: Date
  onToggleRest: (key: string) => void
  onPick: (key: string) => void // 그날 [일] 보기
  canPick: (key: string) => boolean // 너무 먼 앞날은 못 감
}

export function MonthCalendar({ anchor, seconds, rest, today, onToggleRest, onPick, canPick }: Props) {
  const todayKey = dayKey(today)
  const month = anchor.getMonth() + 1
  const heat = relativeHeat(seconds) // 진하기: 이달 내가 공부한 날의 가운데 값 기준 (사람마다 다르게)
  return (
    <div>
      <div style={styles.grid}>
        {WEEK.map((w) => (
          <div key={w} style={styles.head}>{w}</div>
        ))}
        {monthCells(anchor).map((c) => {
          if (!c.inMonth) return <div key={c.key} style={{ ...styles.cell, ...styles.out }}>{c.day}</div>
          const s = seconds[c.day - 1] ?? 0
          const off = rest.has(c.key)
          const level = heat(s)
          const pick = canPick(c.key)
          return (
            <div key={c.key} style={{ ...styles.cell, background: HEAT_COLORS[level], ...(c.key === todayKey ? styles.today : null) }}>
              <button
                type="button"
                disabled={!pick}
                onClick={() => onPick(c.key)}
                aria-label={`${month}월 ${c.day}일${s > 0 ? ` · ${formatClock(s)}` : ''}${off ? ' · 쉬는 날' : ''} (그날 보기)`}
                style={{ ...styles.day, cursor: pick ? 'pointer' : 'default' }}
              >
                <span style={styles.date}>{c.day}</span>
                {s > 0 && <b style={styles.time}>{formatClock(s)}</b>}
              </button>
              {/* 귀퉁이: 쉬는 날 켜기·끄기 */}
              <button
                type="button"
                onClick={() => onToggleRest(c.key)}
                aria-pressed={off}
                aria-label={`${month}월 ${c.day}일 쉬는 날 ${off ? '끄기' : '켜기'}`}
                title={off ? '쉬는 날 끄기' : '쉬는 날로 표시'}
                style={{ ...styles.off, ...(off ? styles.offOn : null) }}
              >
                OFF
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  grid: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 },
  head: { textAlign: 'center', color: '#aab0bb', fontSize: 12, padding: '2px 0' },
  cell: { height: 'clamp(40px, 9vw, 56px)', borderRadius: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', fontSize: 11, color: '#d7dbe2', minWidth: 0, overflow: 'hidden' },
  out: { opacity: 0.25, background: 'transparent' },
  day: { position: 'absolute', inset: 0, border: 'none', padding: 0, background: 'transparent', font: 'inherit', color: '#d7dbe2', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  today: { boxShadow: 'inset 0 0 0 2px #fff' }, // outline 은 키보드 초점 표시에 남겨 둠
  date: { position: 'absolute', top: 2, left: 4, fontSize: 'clamp(9px, 2.4vw, 12px)', lineHeight: 1.1 }, // 왼쪽 위 (오른쪽 위 OFF 딱지와 안 겹치게)
  time: { marginTop: 8, fontSize: 'clamp(11px, 2.8vw, 14px)', color: '#fff', fontWeight: 700, lineHeight: 1.2 },
  // OFF: 평소엔 흐린 점선 딱지, 쉬는 날이면 흰 딱지
  off: { position: 'absolute', top: 2, right: 2, fontSize: 7, fontWeight: 800, letterSpacing: 0.5, padding: '0 3px', borderRadius: 3, border: '1px solid transparent', background: 'transparent', color: 'rgba(255,255,255,.28)', cursor: 'pointer', fontFamily: 'inherit', lineHeight: 1.4 },
  offOn: { background: '#fff', color: '#16181d', border: '1px solid #fff' },
}
