// 내 기록 화면 (/records): 과목별 공부 시간을 일·월·년 단위로 봅니다.
// 월 단위는 달력(칸마다 시간, 진한 초록일수록 많이 함, 칸을 누르면 쉬는 날 OFF), 월·년은 과목별 비율 도넛도.
// 저장된 기록은 초록불(집중)일 때 쌓인 시간만 담고 있습니다. (src/study/StudyRunner)
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { BackLink } from '../menu/BackLink'
import { useSession } from '../auth/useSession'
import { useSubjects } from './useSubjects'
import { subjectName } from './subjectLogic'
import { useStudyLogs } from './useStudyLogs'
import {
  byDayOfMonth, byMonthOfYear, bySubject, filterSubject, formatHM,
  periodLabel, periodRange, recordDayOf, shiftAnchor, totalSeconds,
} from './recordsLogic'
import type { Period } from './recordsLogic'
import { ColumnChart, SubjectBars } from './RecordCharts'
import { MonthCalendar } from './MonthCalendar'
import { SubjectDonut } from './SubjectDonut'
import { useRestDays } from './useRestDays'
import { canGoNextMonth } from './calendarLogic'
import { subjectColorOf } from './subjectLogic'
import { useStudySegments } from './useStudySegments'
import { toCells, toRuns } from './bandLogic'
import { DayBand, RunDetail } from './DayBand'
import { FlowerPath } from '../level/FlowerPath'
import { useMyTitle } from '../level/useMyTitle'

const TABS: { key: Period; label: string }[] = [
  { key: 'day', label: '일' },
  { key: 'month', label: '월' },
  { key: 'year', label: '년' },
]

// 기록 본문. 페이지(/records)와 로비·지점 위 창이 같이 씁니다.
export function RecordsView() {
  const { session } = useSession()
  const { subjects, loading: subjectsLoading } = useSubjects(session?.user.id) // 정리한 과목도 같이 옵니다 (#369)
  const { seconds: titleSeconds } = useMyTitle(session?.user.id) // 꽃 피는 길: 전체 누적 (기간과 무관, 저장 전 공부 포함)
  const [period, setPeriod] = useState<Period>('day')
  const [anchor, setAnchor] = useState(() => recordDayOf(new Date())) // 보고 있는 날짜 (새벽 5시 전이면 전날)
  const [subjectId, setSubjectId] = useState<number | null>(null) // null 이면 전체
  const [showTable, setShowTable] = useState(false)
  const [openedRun, setOpenedRun] = useState<number | null>(null) // 공부 흐름에서 고른 공부(시작 시각). 고르면 그 공부만의 화면

  const { start, end } = periodRange(period, anchor)
  const { rows, error } = useStudyLogs(start, end)
  const flow = useStudySegments(start, end, period === 'day') // 하루 띠 (#235): 일 탭에서만 읽음
  const cells = flow.rows ? toCells(flow.rows, start.getTime(), end.getTime()) : []
  const opened = period === 'day' ? toRuns(cells).find((r) => r.startedAt === openedRun) : undefined
  // 다음 구간이 미래(아직 시작 안 함)면 ▶ 를 막습니다. 월 단위만 쉬는 날을 미리 찍도록 다음 한 달까지 열어 둡니다.
  const now = new Date()
  const today = recordDayOf(now) // 기록상 오늘 (새벽 5시 전이면 어제)
  const isFuture = period === 'month' ? !canGoNextMonth(anchor, today) : periodRange(period, shiftAnchor(period, anchor, 1)).start > now
  const rest = useRestDays(start, end) // 쉬는 날 (월 달력에서만 씀)
  const [restError, setRestError] = useState('')
  const toggleRest = (key: string) => {
    void rest.toggle(key).then((err) => {
      setRestError(err)
      if (err) window.setTimeout(() => setRestError(''), 3000)
    })
  }

  // 지운 과목은 "(지운 과목)", 과목 목록을 아직 못 읽었으면 "…" (#115: 읽기 전에 이름을 지어내지 않음)
  const nameOf = (id: number | null) => subjectName(subjects, id, subjectsLoading)
  const filtered = rows ? filterSubject(rows, period === 'day' ? null : subjectId) : []
  const total = totalSeconds(filtered)
  const month = anchor.getMonth() + 1

  // 표로 보기·그래프에 같이 쓰는 값
  // key: 줄 구분용. 일은 과목 번호(지운 과목은 'deleted'), 월·년은 날짜 칸 번호 (#115: 이름은 겹칠 수 있음)
  const table: { key: string; id?: number | null; label: string; seconds: number }[] =
    period === 'day'
      ? bySubject(filtered).map((s) => ({ key: String(s.subjectId ?? 'deleted'), id: s.subjectId, label: nameOf(s.subjectId), seconds: s.seconds }))
      : period === 'month'
        ? byDayOfMonth(filtered, anchor).map((s, i) => ({ key: String(i), label: `${month}월 ${i + 1}일`, seconds: s }))
        : byMonthOfYear(filtered).map((s, i) => ({ key: String(i), label: `${i + 1}월`, seconds: s }))

  // 공부 하나를 고르면 탭·날짜·합계 없이 그 공부만 보여 줍니다.
  if (opened) {
    return <RunDetail run={opened} subject={nameOf(opened.subjectId)} onBack={() => setOpenedRun(null)} />
  }

  return (
    <div style={styles.body}>
      {titleSeconds !== null && <FlowerPath seconds={titleSeconds} />}
      <div style={styles.row}>
        <div style={styles.tabs} role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={period === t.key}
              style={{ ...styles.tab, ...(period === t.key ? styles.tabOn : null) }}
              onClick={() => setPeriod(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={styles.nav}>
          <button type="button" style={styles.navButton} onClick={() => setAnchor(shiftAnchor(period, anchor, -1))} aria-label="이전">◀</button>
          <span style={{ minWidth: 140, textAlign: 'center' }}>{periodLabel(period, anchor)}</span>
          <button type="button" style={{ ...styles.navButton, opacity: isFuture ? 0.3 : 1 }} disabled={isFuture} onClick={() => setAnchor(shiftAnchor(period, anchor, 1))} aria-label="다음">▶</button>
        </div>
      </div>

      {/* 과목별로 나눠 보기: 일 단위는 이미 과목별로 보여 주므로 월·년에서만 씁니다. */}
      {period !== 'day' && subjects.length > 0 && (
        <div style={styles.chips}>
          {[{ id: null, name: '전체' }, ...subjects].map((s) => (
            <button
              key={s.id ?? 'all'}
              type="button"
              style={{ ...styles.chip, ...(subjectId === s.id ? styles.chipOn : null) }}
              onClick={() => setSubjectId(s.id)}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      <section style={styles.card}>
        <div style={styles.totalLabel}>
          {period === 'day' ? '이날' : period === 'month' ? '이번 달' : '올해'} 공부 시간
          {period !== 'day' && subjectId !== null && ` · ${nameOf(subjectId)}`}
        </div>
        <div style={styles.total}>{rows ? formatHM(total) : '…'}</div>

        {error ? (
          <p style={styles.error}>{error}</p>
        ) : rows === null ? (
          <p style={styles.muted}>기록을 불러오는 중…</p>
        ) : period === 'month' ? (
          // 월: 기록이 없는 달(미래 달 포함)도 쉬는 날을 찍을 수 있게 빈 달력을 보여 줍니다.
          <>
            <MonthCalendar anchor={anchor} seconds={byDayOfMonth(filtered, anchor)} rest={rest.days} today={today} onToggleRest={toggleRest} />
            {restError && <p style={styles.error}>{restError}</p>}
          </>
        ) : total === 0 ? (
          <p style={styles.muted}>이 기간에는 공부 기록이 없어요.</p>
        ) : period === 'day' ? (
          <SubjectBars items={table.map((t) => ({ id: t.id, name: t.label, seconds: t.seconds }))} />
        ) : (
          <ColumnChart
            values={table.map((t) => t.seconds)}
            tickLabel={(i) => `${i + 1}월`}
            tooltipLabel={(i) => table[i].label}
          />
        )}

        {rows && total > 0 && (
          <label style={styles.tableToggle}>
            <input type="checkbox" checked={showTable} onChange={(e) => setShowTable(e.target.checked)} /> 표로 보기
          </label>
        )}
        {rows && total > 0 && showTable && (
          <table style={styles.table}>
            <tbody>
              {table.filter((t) => t.seconds > 0).map((t) => (
                <tr key={t.key}>
                  <td style={styles.td}>{t.label}</td>
                  <td style={{ ...styles.td, textAlign: 'right' }}>{formatHM(t.seconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* 과목별 비율 (월·년): 과목 하나만 골라 보면 비율이 의미 없어 숨깁니다. 색은 플래너 시간표와 같음 */}
      {period !== 'day' && subjectId === null && rows && total > 0 && (
        <section style={styles.card}>
          <div style={styles.totalLabel}>과목별 비율 · {periodLabel(period, anchor)}</div>
          <SubjectDonut
            items={bySubject(filtered).map((x) => ({ subjectId: x.subjectId, name: nameOf(x.subjectId), seconds: x.seconds }))}
            colorOf={(id) => subjectColorOf(subjects, id)}
          />
        </section>
      )}

      {/* 공부 흐름 (#235): 그날 공부를 켜 둔 시간을 초록(집중)·빨강(타이머가 멈춘 시간)으로. 본인만 봅니다. */}
      {period === 'day' && (cells.length > 0 || total > 0) && (
        <section style={styles.card}>
          <div style={styles.totalLabel}>공부 흐름</div>
          {flow.error ? (
            <p style={styles.error}>{flow.error}</p>
          ) : flow.rows === null ? (
            <p style={styles.muted}>불러오는 중…</p>
          ) : cells.length === 0 ? (
            <p style={styles.muted}>공부 흐름은 이 기능을 넣은 뒤의 기록부터 보여요.</p>
          ) : (
            <DayBand cells={cells} nameOf={nameOf} subjectColor={(id) => subjectColorOf(subjects, id)} dayStart={start.getTime()} onOpen={setOpenedRun} />
          )}
        </section>
      )}
    </div>
  )
}

// 주소로 직접 들어왔을 때의 페이지. 로비·지점에서는 창(src/menu/InfoPanel)으로 엽니다.
export default function RecordsPage() {
  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <header style={styles.header}>
          <h1 style={styles.title}>내 기록</h1>
          <BackLink style={styles.link} />
        </header>
        <RecordsView />
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  body: { display: 'flex', flexDirection: 'column', gap: 12 },
  page: { minHeight: '100vh', background: '#16181d', color: '#fff', font: '14px/1.6 system-ui, sans-serif' },
  container: { maxWidth: 720, margin: '0 auto', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 12 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  title: { margin: 0, fontSize: 22, color: '#fff' },
  link: { color: '#fff', padding: '6px 12px', borderRadius: 8, border: 'none', background: 'rgba(255,255,255,.08)', cursor: 'pointer', font: 'inherit' },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  tabs: { display: 'flex', gap: 4, padding: 3, borderRadius: 8, background: '#20232a' },
  tab: { padding: '4px 14px', borderRadius: 6, border: 'none', background: 'transparent', color: '#aab0bb', cursor: 'pointer', font: 'inherit' },
  tabOn: { background: '#3a3f4b', color: '#fff' },
  nav: { display: 'flex', alignItems: 'center', gap: 8 },
  navButton: { padding: '2px 8px', borderRadius: 6, border: '1px solid #4b5563', background: 'transparent', color: '#fff', cursor: 'pointer', font: 'inherit' },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: { padding: '3px 10px', borderRadius: 999, border: '1px solid #4b5563', background: 'transparent', color: '#fff', cursor: 'pointer', font: 'inherit' },
  chipOn: { background: '#3a3f4b', borderColor: '#aab0bb' },
  card: { padding: 16, borderRadius: 12, background: '#20232a', display: 'flex', flexDirection: 'column', gap: 12 },
  totalLabel: { color: '#aab0bb' },
  total: { fontSize: 32, fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' },
  muted: { color: '#aab0bb', margin: 0 },
  error: { color: '#f87171', margin: 0 },
  tableToggle: { color: '#aab0bb', cursor: 'pointer', fontSize: 13 },
  table: { borderCollapse: 'collapse', width: '100%' },
  td: { padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,.08)' },
}
