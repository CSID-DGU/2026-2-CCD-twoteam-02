// 플래너 [일]: 날짜 띠, 오늘 계획(왼쪽)과 타임라인(오른쪽), 하루 요약, 과목별 시간.
// 타임라인의 공부를 누르면 이 자리에 그 공부를 자세히 보는 화면(RunDetail)이 열리고 ←로 돌아옵니다.
import { useMemo, useState } from 'react'
import type { CSSProperties, WheelEvent } from 'react'
import { useDayLogs, useDaySegments, useMarkedDays, usePlannerPage } from './usePlanner'
import { dayWindow, ddayText, focusRate, secondsBySubject, shiftDay, stoppedSeconds, stripDays, upcomingDdays, weekdayOf } from './plannerLogic'
import { useDdays } from './useDdays'
import { MAX_AHEAD_DAYS } from './notebookLogic'
import { TodayPlan } from './TodayPlan'
import { Timeline } from './Timeline'
import { toCells, toRuns } from '../study/bandLogic'
import { RunDetail } from '../study/DayBand'
import { SubjectBars } from '../study/RecordCharts'
import { formatHM } from '../study/recordsLogic'
import type { SubjectsApi } from '../study/useSubjects'
import { SubjectsPanel } from './SubjectsPanel'

const STRIP_HALF = 3 // 날짜 띠: 고른 날 앞뒤로 3일씩 (7칸)
// 오늘 계획·타임라인 카드 높이를 정해 둠. 할 일이 늘어도 카드는 그대로고 안에서 스크롤 (두 카드 높이가 같게)
const COL_H = 500
const NARROW_PLAN_H = 440 // 좁은 창(위아래로 쌓임)일 때
const NARROW_TIMELINE_H = 320
const TIMELINE_CHROME = 56 // 타임라인 카드에서 시간표 칸 밖(제목·10분 눈금·여백) 높이

type Props = {
  day: string
  today: string
  onDay: (day: string) => void
  narrow: boolean // 창이 좁으면 오늘 계획 위, 타임라인 아래로 쌓음
  api: SubjectsApi // 내 과목 (과목 관리에서 바로 바꿈)
  nameOf: (id: number | null) => string
  colorOf: (id: number | null) => string
}

export function DayView({ day, today, onDay, narrow, api, nameOf, colorOf }: Props) {
  const [managing, setManaging] = useState(false) // 과목 관리 화면
  const { data, update, save } = usePlannerPage(day)
  const segs = useDaySegments(day)
  const logs = useDayLogs(day)
  const marks = useMarkedDays()
  const { list: ddays } = useDdays()
  const { start, end } = dayWindow(day)
  const cells = useMemo(() => toCells(segs, start, end), [segs, start, end])
  const runs = useMemo(() => toRuns(cells), [cells])
  const [opened, setOpened] = useState<{ day: string; at: number } | null>(null) // 자세히 보는 공부 (그날의 시작 시각)
  const run = opened?.day === day ? runs.find((r) => r.startedAt === opened.at) : undefined
  const [showSubjects, setShowSubjects] = useState(false)

  const studied = useMemo(() => (logs ? secondsBySubject(logs) : null), [logs])
  const study = logs ? logs.reduce((sum, l) => sum + l.focusedSeconds, 0) : null
  const stop = stoppedSeconds(cells)
  const rate = study === null ? null : focusRate(study, stop)
  // 공부 시간은 있는데 상태 구간이 없으면 #235 전의 예전 기록
  const oldOnly = (study ?? 0) > 0 && segs.length === 0

  const last = shiftDay(today, MAX_AHEAD_DAYS) // 앞날은 일주일까지 미리 계획
  const go = (to: string) => onDay(to > last ? last : to)
  // 날짜 띠 위에서 휠을 굴리면 하루씩 (후루룩 넘기기)
  const onWheel = (e: WheelEvent) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
    if (Math.abs(d) < 8) return
    go(shiftDay(day, d > 0 ? 1 : -1))
  }

  if (managing) return <SubjectsPanel api={api} onBack={() => setManaging(false)} />
  if (run) {
    return (
      <div style={styles.card}>
        <RunDetail run={run} subject={nameOf(run.subjectId)} onBack={() => setOpened(null)} />
      </div>
    )
  }

  return (
    <div style={styles.body}>
      <div style={styles.strip} onWheel={onWheel}>
        <button type="button" style={styles.arrow} onClick={() => go(shiftDay(day, -7))} aria-label="일주일 전">«</button>
        <button type="button" style={styles.arrow} onClick={() => go(shiftDay(day, -1))} aria-label="전날">‹</button>
        {stripDays(day, STRIP_HALF).map((d) => {
          const ahead = d > last
          return (
            <button key={d} type="button" disabled={ahead} onClick={() => onDay(d)} aria-pressed={d === day} style={{ ...styles.date, ...(d === day ? styles.dateOn : null), ...(ahead ? { opacity: 0.25 } : null) }}>
              <span style={styles.wd}>{d === today ? '오늘' : weekdayOf(d)}</span>
              <b style={styles.dn}>{Number(d.slice(8))}</b>
              {/* 공부한 날은 초록 줄, 계획만 쓴 날은 회색 점 */}
              <i style={marks?.studied.has(d) ? styles.markStudy : marks?.planned.has(d) ? styles.markPlan : styles.markNone} />
            </button>
          )
        })}
        <button type="button" style={styles.arrow} onClick={() => go(shiftDay(day, 1))} disabled={day >= last} aria-label="다음 날">›</button>
        <button type="button" style={styles.arrow} onClick={() => go(shiftDay(day, 7))} disabled={day >= last} aria-label="일주일 뒤">»</button>
      </div>
      <div style={styles.month}>
        {Number(day.slice(0, 4))}년 {Number(day.slice(5, 7))}월 {Number(day.slice(8))}일 ({weekdayOf(day)})
        {/* 다가오는 D-day (관리는 [D-day] 탭). 이 날 기준으로 남은 날 */}
        {upcomingDdays(ddays, day).map((d) => (
          <span key={d.date + d.label} style={styles.dday}>
            <b>{ddayText(d.date, day)}</b> {d.label}
          </span>
        ))}
        {day !== today && (
          <button type="button" style={styles.todayBtn} onClick={() => onDay(today)}>
            오늘로
          </button>
        )}
      </div>

      <div style={narrow ? styles.stack : styles.cols}>
        <TodayPlan key={day} height={narrow ? NARROW_PLAN_H : COL_H} data={data} update={update} save={save} subjects={api.subjects} nameOf={nameOf} colorOf={colorOf} studied={studied} onManageSubjects={() => setManaging(true)} />
        <section style={{ ...styles.card, padding: '10px 6px 6px 8px', height: narrow ? NARROW_TIMELINE_H : COL_H, boxSizing: 'border-box' }}>
          <div style={styles.k}>타임라인</div>
          <Timeline
            cells={cells}
            runs={runs}
            dayStart={start}
            colorOf={colorOf}
            onOpen={(at) => setOpened({ day, at })}
            height={(narrow ? NARROW_TIMELINE_H : COL_H) - TIMELINE_CHROME}
            empty={oldOnly ? '예전 기록이라 시간대별로는 없어요.' : day > today ? '아직 오지 않은 날이에요.' : '이날은 공부 기록이 없어요.'}
          />
        </section>
      </div>

      <div style={styles.sum}>
        <div style={styles.sumBox}>
          공부<b style={styles.sumNum}>{study === null ? '…' : formatHM(study)}</b>
        </div>
        <div style={styles.sumBox} title="판정이 타이머를 멈춘 시간 (직접 누른 중지는 빼고)">
          멈춤<b style={styles.sumNum}>{oldOnly ? '-' : formatHM(stop)}</b>
        </div>
        <div style={styles.sumBox} title="공부 ÷ (공부 + 멈춤)">
          집중률<b style={styles.sumNum}>{oldOnly || rate === null ? '-' : `${rate}%`}</b>
        </div>
      </div>

      {logs && logs.length > 0 && (
        <section style={styles.card}>
          <button type="button" style={styles.fold} onClick={() => setShowSubjects((v) => !v)} aria-expanded={showSubjects}>
            <span>과목별 시간</span>
            {/* 꺾쇠를 글자 대신 선으로 (펼치면 위로 돌아감) */}
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ transform: showSubjects ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }}>
              <path d="M3 5.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {showSubjects && (
            <SubjectBars items={[...(studied ?? new Map())].sort((a, b) => b[1] - a[1]).map(([id, seconds]) => ({ id, name: nameOf(id), seconds }))} />
          )}
        </section>
      )}
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  body: { display: 'flex', flexDirection: 'column', gap: 10 },
  strip: { display: 'flex', alignItems: 'stretch', gap: 4 },
  arrow: { flex: 'none', width: 22, border: 'none', borderRadius: 8, background: 'transparent', color: '#8d95a3', cursor: 'pointer', fontSize: 16, padding: 0 },
  date: { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, padding: '5px 0 4px', border: 'none', borderRadius: 10, background: '#1d2027', color: '#8d95a3', cursor: 'pointer', font: 'inherit' },
  dateOn: { background: '#e8ebf0', color: '#16181d' },
  wd: { fontSize: 10 },
  dn: { fontSize: 15, lineHeight: 1.1 },
  markStudy: { width: 16, height: 3, borderRadius: 2, background: '#3fa566' },
  markPlan: { width: 4, height: 4, marginTop: -1, borderRadius: 2, background: '#6b7280' },
  markNone: { height: 3 },
  month: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#aab0bb', flexWrap: 'wrap' },
  todayBtn: { marginLeft: 'auto', padding: '2px 10px', borderRadius: 999, border: '1px solid #4b5563', background: 'transparent', color: '#e8ebf0', cursor: 'pointer', font: 'inherit', fontSize: 12 },
  cols: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 196px', gap: 10, alignItems: 'start' },
  dday: { fontSize: 11, padding: '1px 8px', borderRadius: 999, background: '#3a2f17', color: '#fbbf24', whiteSpace: 'nowrap' },
  stack: { display: 'flex', flexDirection: 'column', gap: 10 },
  card: { background: '#20232a', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 },
  k: { fontSize: 11, color: '#8d95a3', paddingLeft: 4 },
  sum: { display: 'flex', gap: 8 },
  sumBox: { flex: 1, background: '#20232a', borderRadius: 10, padding: '8px 10px', fontSize: 11, color: '#8d95a3' },
  sumNum: { display: 'block', fontSize: 17, color: '#fff', fontVariantNumeric: 'tabular-nums' },
  fold: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: 0, border: 'none', background: 'none', color: '#aab0bb', cursor: 'pointer', font: 'inherit', fontSize: 13 },
}
