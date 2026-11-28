// 플래너 [월]·[년] (예전 내 기록의 월·년 화면 그대로). 하루·월·년은 새벽 5시 기준입니다(recordsLogic).
//   MonthView  달 이동·합계·과목 고르기·[달력|목록](날짜를 누르면 그날 [일], 귀퉁이 OFF 쉬는 날)·과목별 비율
//   YearView   해 이동·합계·과목 고르기·[그래프|목록]·과목별 비율
// 목록은 예전 "표로 보기"(체크박스로 켜는 표)를 바꾼 것: 공부한 날(달)만 막대와 시간으로 한 줄씩.
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { byDayOfMonth, byMonthOfYear, bySubject, filterSubject, formatHM, periodRange, shiftAnchor, studiedSubjects, totalSeconds } from './recordsLogic'
import type { LogRow } from './recordsLogic'
import { useStudyLogs } from './useStudyLogs'
import { useRestDays } from './useRestDays'
import { canGoNextMonth, dayKey } from './calendarLogic'
import { MonthCalendar } from './MonthCalendar'
import { ColumnChart } from './RecordCharts'
import { SubjectDonut } from './SubjectDonut'
import type { Subject } from './subjectLogic'

type Common = {
  today: Date // 기록상 오늘 (recordDayOf)
  subjects: Subject[]
  nameOf: (id: number | null) => string
  colorOf: (id: number | null) => string
}

function Nav({ label, onPrev, onNext, canNext }: { label: string; onPrev: () => void; onNext: () => void; canNext: boolean }) {
  return (
    <div style={styles.nav}>
      <button type="button" style={styles.navButton} onClick={onPrev} aria-label="이전">◀</button>
      <span style={{ minWidth: 110, textAlign: 'center' }}>{label}</span>
      <button type="button" style={{ ...styles.navButton, opacity: canNext ? 1 : 0.3 }} disabled={!canNext} onClick={onNext} aria-label="다음">▶</button>
    </div>
  )
}

// 과목별로 나눠 보기 (전체 / 과목 하나). 그 기간에 기록이 있는 과목만 (recordsLogic.studiedSubjects)
function Chips({ subjects, value, onChange }: { subjects: Subject[]; value: number | null; onChange: (id: number | null) => void }) {
  if (subjects.length === 0) return null
  return (
    <div style={styles.chips}>
      {[{ id: null, name: '전체' }, ...subjects].map((s) => (
        <button key={s.id ?? 'all'} type="button" aria-pressed={value === s.id} style={{ ...styles.chip, ...(value === s.id ? styles.chipOn : null) }} onClick={() => onChange(s.id)}>
          {s.name}
        </button>
      ))}
    </div>
  )
}

// [달력|목록], [그래프|목록] 전환
function ViewSwitch({ value, labels, onChange }: { value: 0 | 1; labels: [string, string]; onChange: (v: 0 | 1) => void }) {
  return (
    <div style={styles.switch} role="tablist">
      {labels.map((l, i) => (
        <button key={l} type="button" role="tab" aria-selected={value === i} style={{ ...styles.switchBtn, ...(value === i ? styles.switchOn : null) }} onClick={() => onChange(i as 0 | 1)}>
          {l}
        </button>
      ))}
    </div>
  )
}

// 목록: 공부한 날(달)만 한 줄씩, 그 기간에서 가장 많이 한 줄을 꽉 채운 막대
function ListView({ rows, onPick }: { rows: { key: string; label: string; seconds: number }[]; onPick?: (key: string) => void }) {
  const shown = rows.filter((r) => r.seconds > 0)
  if (shown.length === 0) return <p style={styles.muted}>공부 기록이 없어요.</p>
  const max = Math.max(...shown.map((r) => r.seconds))
  return (
    <div style={styles.list}>
      {shown.map((r) => (
        <button key={r.key} type="button" disabled={!onPick} onClick={() => onPick?.(r.key)} style={{ ...styles.listRow, cursor: onPick ? 'pointer' : 'default' }}>
          <span style={styles.listLabel}>{r.label}</span>
          <span style={styles.listTrack}>
            <i style={{ ...styles.listBar, width: `${(r.seconds / max) * 100}%` }} />
          </span>
          <span style={styles.listTime}>{formatHM(r.seconds)}</span>
        </button>
      ))}
    </div>
  )
}

// 과목별 비율 (과목 하나만 골라 보면 비율이 의미 없어 숨김). 색은 타임라인·할 일 딱지와 같음
function Donut({ rows, nameOf, colorOf }: { rows: LogRow[] } & Pick<Common, 'nameOf' | 'colorOf'>) {
  if (totalSeconds(rows) === 0) return null
  return (
    <section style={styles.card}>
      <div style={styles.label}>과목별 비율</div>
      <SubjectDonut items={bySubject(rows).map((x) => ({ subjectId: x.subjectId, name: nameOf(x.subjectId), seconds: x.seconds }))} colorOf={colorOf} />
    </section>
  )
}

export function MonthView({ today, subjects, nameOf, colorOf, canPick, onPick }: Common & { canPick: (day: string) => boolean; onPick: (day: string) => void }) {
  const [anchor, setAnchor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [subjectId, setSubjectId] = useState<number | null>(null)
  const { start, end } = periodRange('month', anchor)
  const { rows, error } = useStudyLogs(start, end)
  const rest = useRestDays(start, end)
  const [restError, setRestError] = useState('')
  const toggleRest = (key: string) => {
    void rest.toggle(key).then((err) => {
      setRestError(err)
      if (err) window.setTimeout(() => setRestError(''), 3000)
    })
  }
  const filtered = rows ? filterSubject(rows, subjectId) : []
  const month = anchor.getMonth() + 1
  const days = byDayOfMonth(filtered, anchor)
  const label = `${anchor.getFullYear()}년 ${month}월`
  const [view, setView] = useState<0 | 1>(0) // 0 달력, 1 목록
  return (
    <div style={styles.body}>
      <div style={styles.row}>
        <Nav label={label} onPrev={() => setAnchor(shiftAnchor('month', anchor, -1))} onNext={() => setAnchor(shiftAnchor('month', anchor, 1))} canNext={canGoNextMonth(anchor, today)} />
        <span style={styles.total}>{rows ? formatHM(totalSeconds(filtered)) : '…'}</span>
      </div>
      <Chips subjects={studiedSubjects(subjects, rows ?? [], subjectId)} value={subjectId} onChange={setSubjectId} />
      <section style={styles.card}>
        <ViewSwitch value={view} labels={['달력', '목록']} onChange={setView} />
        {error && <p style={styles.error}>{error}</p>}
        {view === 0 ? (
          // 기록이 없는 달(미래 달 포함)도 쉬는 날을 찍을 수 있게 빈 달력을 보여 줍니다
          <MonthCalendar anchor={anchor} seconds={days} rest={rest.days} today={today} onToggleRest={toggleRest} onPick={onPick} canPick={canPick} />
        ) : (
          <ListView
            rows={days.map((s, i) => {
              const d = new Date(anchor.getFullYear(), anchor.getMonth(), i + 1)
              return { key: dayKey(d), label: `${month}월 ${i + 1}일 (${'일월화수목금토'[d.getDay()]})`, seconds: s }
            })}
            onPick={(key) => canPick(key) && onPick(key)}
          />
        )}
        {restError && <p style={styles.error}>{restError}</p>}
      </section>
      {subjectId === null && rows && <Donut rows={filtered} nameOf={nameOf} colorOf={colorOf} />}
    </div>
  )
}

export function YearView({ today, subjects, nameOf, colorOf }: Common) {
  const [anchor, setAnchor] = useState(() => new Date(today.getFullYear(), 0, 1))
  const [subjectId, setSubjectId] = useState<number | null>(null)
  const { start, end } = periodRange('year', anchor)
  const { rows, error } = useStudyLogs(start, end)
  const filtered = rows ? filterSubject(rows, subjectId) : []
  const total = totalSeconds(filtered)
  const months = byMonthOfYear(filtered)
  const next = shiftAnchor('year', anchor, 1)
  const label = `${anchor.getFullYear()}년`
  const [view, setView] = useState<0 | 1>(0) // 0 그래프, 1 목록
  return (
    <div style={styles.body}>
      <div style={styles.row}>
        <Nav label={label} onPrev={() => setAnchor(shiftAnchor('year', anchor, -1))} onNext={() => setAnchor(next)} canNext={periodRange('year', next).start <= new Date()} />
        <span style={styles.total}>{rows ? formatHM(total) : '…'}</span>
      </div>
      <Chips subjects={studiedSubjects(subjects, rows ?? [], subjectId)} value={subjectId} onChange={setSubjectId} />
      <section style={styles.card}>
        <ViewSwitch value={view} labels={['그래프', '목록']} onChange={setView} />
        {error ? (
          <p style={styles.error}>{error}</p>
        ) : rows === null ? (
          <p style={styles.muted}>기록을 불러오는 중…</p>
        ) : total === 0 ? (
          <p style={styles.muted}>이 해에는 공부 기록이 없어요.</p>
        ) : view === 0 ? (
          <ColumnChart values={months} tickLabel={(i) => `${i + 1}월`} tooltipLabel={(i) => `${anchor.getFullYear()}년 ${i + 1}월`} />
        ) : (
          <ListView rows={months.map((s, i) => ({ key: String(i), label: `${i + 1}월`, seconds: s }))} />
        )}
      </section>
      {subjectId === null && rows && <Donut rows={filtered} nameOf={nameOf} colorOf={colorOf} />}
    </div>
  )
}


const styles: Record<string, CSSProperties> = {
  body: { display: 'flex', flexDirection: 'column', gap: 10 },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  nav: { display: 'flex', alignItems: 'center', gap: 8 },
  navButton: { padding: '2px 8px', borderRadius: 6, border: '1px solid #4b5563', background: 'transparent', color: '#fff', cursor: 'pointer', font: 'inherit' },
  total: { fontSize: 22, fontWeight: 700, fontVariantNumeric: 'tabular-nums' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { padding: '3px 10px', borderRadius: 999, border: '1px solid #4b5563', background: 'transparent', color: '#fff', cursor: 'pointer', font: 'inherit', fontSize: 13 },
  chipOn: { background: '#3a3f4b', borderColor: '#aab0bb' },
  card: { padding: 12, borderRadius: 12, background: '#20232a', display: 'flex', flexDirection: 'column', gap: 10 },
  label: { color: '#aab0bb', fontSize: 13 },
  muted: { color: '#aab0bb', margin: 0 },
  error: { color: '#f87171', margin: 0 },
  switch: { alignSelf: 'flex-start', display: 'flex', background: '#16181d', padding: 2, borderRadius: 8 },
  switchBtn: { padding: '2px 12px', border: 'none', borderRadius: 6, background: 'transparent', color: '#8d95a3', cursor: 'pointer', font: 'inherit', fontSize: 12 },
  switchOn: { background: '#3a3f4b', color: '#fff' },
  list: { display: 'flex', flexDirection: 'column', gap: 2 },
  listRow: { display: 'grid', gridTemplateColumns: '108px 1fr 70px', alignItems: 'center', gap: 8, padding: '5px 4px', border: 'none', borderRadius: 6, background: 'transparent', color: '#e8ebf0', font: 'inherit', fontSize: 13, textAlign: 'left' },
  listLabel: { color: '#cfd3da' },
  listTrack: { height: 8, borderRadius: 4, background: '#2b2f38', overflow: 'hidden' },
  listBar: { display: 'block', height: '100%', borderRadius: 4, background: '#3fa566' },
  listTime: { textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#e8ebf0' },
}
