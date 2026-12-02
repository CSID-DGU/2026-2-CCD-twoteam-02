// 스터디 플래너 (내 기록과 한 화면, 하루 한 장). React 와 무관한 순수 로직입니다. (Node 로 검사)
//
//   plannerDayOf  지금 시각이 어느 날 플래너인지. 하루는 새벽 5시에 시작 (내 기록도 같은 기준, recordsLogic)
//   dayWindow     그날 플래너가 맡는 시간 (5시 ~ 다음 날 5시)
//   stoppedSeconds·focusRate  하루 요약의 멈춤·집중률 (직접 누른 중지는 빼고)
//   stripDays     날짜 띠에 보일 날들
//   secondsBySubject  과목별 공부 시간 (할 일 줄 옆에 실제로 한 시간)
//   gridCells·runAtCell  타임라인 10분 칸 144개 (칸 안 공부·멈춤·중지의 자리)와 칸을 눌렀을 때 열 공부
//   isRowEmpty·canCheck  할 일 한 줄이 비었는지, 체크할 수 있는지(할 일을 쓴 줄만)
//   normalizePlanner  DB 에 저장된 칸 내용(jsonb)을 화면이 쓰는 모양으로. 모양이 깨져도 빈 칸으로 채움
//   normalizeDdays·upcomingDdays·latestDday  D-day 목록 (계정에 저장, profiles.ddays 0079)
import type { BandCell, BandRun } from '../study/bandLogic'

export const DAY_START_HOUR = 5
export const MAX_ROWS = 30 // 할 일 최대 줄 수 (예전 장은 8줄)
export const MAX_DDAYS = 3 // D-day 최대 개수 (0079 의 검사와 같음)
export const CELLS = 24 * 6 // 타임라인 10분 칸 수
export const MAX_TEXT = 200 // 칸 하나에 쓸 수 있는 글자 수 (메모 칸은 MAX_MEMO)
export const MAX_MEMO = 1000
export const MOODS = 6 // 기분 얼굴 수 (0 화남 … 5 아주 좋음)
const MIN = 60000
const DAY = 24 * 60 * MIN

const pad = (n: number) => String(n).padStart(2, '0')
const dayString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function plannerDayOf(nowMs: number): string {
  const d = new Date(nowMs)
  if (d.getHours() < DAY_START_HOUR) d.setDate(d.getDate() - 1)
  return dayString(d)
}

function parseDay(day: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

export function dayWindow(day: string): { start: number; end: number } {
  const d = parseDay(day) ?? new Date()
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), DAY_START_HOUR).getTime()
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, DAY_START_HOUR).getTime() // 서머타임이 있어도 다음 날 5시
  return { start, end: next }
}

export const shiftDay = (day: string, by: number) => {
  const d = parseDay(day) ?? new Date()
  d.setDate(d.getDate() + by)
  return dayString(d)
}

// 하루 요약 (타임라인 아래 칸): 공부 상태 구간(bandLogic.toCells)에서 멈춘 시간을 셉니다.
// 멈춤 = 판정이 타이머를 멈춘 시간(자리 이탈·졸음·다른 화면·휴대폰·가이드라인 이탈).
// 내가 직접 누른 중지(paused)는 쉬려고 멈춘 것이라 멈춤·집중률에 넣지 않습니다(타임라인에는 회색으로 보임).
export function stoppedSeconds(cells: BandCell[]): number {
  return cells.filter((c) => c.kind !== 'focus' && c.kind !== 'paused').reduce((sum, c) => sum + (c.endedAt - c.startedAt) / 1000, 0)
}

// 집중률(%): 공부 ÷ (공부 + 멈춤). 둘 다 0 이면 null (보여 줄 게 없음)
export function focusRate(studySeconds: number, stopSeconds: number): number | null {
  const all = studySeconds + stopSeconds
  return all > 0 ? Math.round((studySeconds / all) * 100) : null
}

// 날짜 띠에 보일 날들: 고른 날을 가운데 두고 앞뒤 half 일씩
export const stripDays = (day: string, half: number) => Array.from({ length: half * 2 + 1 }, (_, i) => shiftDay(day, i - half))

// 과목별 공부 시간(초): 할 일 줄 옆에 "실제로 한 시간"을 붙이는 데 씀 (지운 과목은 null)
export function secondsBySubject(logs: { subjectId: number | null; focusedSeconds: number }[]): Map<number | null, number> {
  const out = new Map<number | null, number>()
  for (const l of logs) out.set(l.subjectId, (out.get(l.subjectId) ?? 0) + l.focusedSeconds)
  return out
}

export const isRowEmpty = (r: PlannerRow) => r.topic === '' && r.sub === '' && r.subjectId === null && !r.done
// 체크할 수 있는지: 할 일 글자를 쓴 줄만 (과목만 고르고 할 일을 안 쓴 줄도 체크 안 됨). 할 일을 지우면 체크도 풀림(TodayPlan)
export const canCheck = (r: PlannerRow) => r.topic.trim() !== ''

// 타임라인 10분 칸 (5:00 → 0번, 다음 날 4:50 → 143번). 예전 종이 시간표와 같은 칸
//   focusMs: 공부한 시간
//   stopMs: 판정이 타이머를 멈춘 시간(빨강), pausedMs: 내가 누른 중지(회색)
//   pieces: 칸 안에서 실제로 그 일이 있던 자리 (시각 순서). from·to 는 칸의 왼쪽 0 ~ 오른쪽 1
export type GridPiece = { kind: 'focus' | 'stop' | 'paused'; subjectId: number | null; from: number; to: number }
export type GridCell = { focusMs: number; stopMs: number; pausedMs: number; pieces: GridPiece[] }
export function gridCells(cells: BandCell[], dayStart: number): GridCell[] {
  const out: GridCell[] = Array.from({ length: CELLS }, () => ({ focusMs: 0, stopMs: 0, pausedMs: 0, pieces: [] }))
  for (const c of cells) {
    const kind = c.kind === 'focus' ? 'focus' : c.kind === 'paused' ? 'paused' : 'stop'
    let a = Math.max(c.startedAt, dayStart)
    const b = Math.min(c.endedAt, dayStart + DAY)
    while (a < b) {
      const i = Math.floor((a - dayStart) / (10 * MIN))
      const cellStart = dayStart + i * 10 * MIN
      const to = Math.min(b, cellStart + 10 * MIN)
      const g = out[i]
      if (kind === 'focus') g.focusMs += to - a
      else if (kind === 'paused') g.pausedMs += to - a
      else g.stopMs += to - a
      // 바로 이어진 같은 종류는 한 조각으로 (예: 졸음 뒤 자리 이탈은 빨간 줄 하나)
      const piece = { kind, subjectId: c.subjectId, from: (a - cellStart) / (10 * MIN), to: (to - cellStart) / (10 * MIN) } as const
      const last = g.pieces.at(-1)
      if (last && last.kind === kind && last.to === piece.from && (kind !== 'focus' || last.subjectId === c.subjectId)) last.to = piece.to
      else g.pieces.push({ ...piece })
      a = to
    }
  }
  return out
}

// 칸(i)을 눌렀을 때 열 공부 한 번. 칸과 겹치는 공부가 여럿이면 가장 많이 겹치는 것, 없으면 null
export function runAtCell(runs: BandRun[], dayStart: number, i: number): BandRun | null {
  const a = dayStart + i * 10 * MIN
  const b = a + 10 * MIN
  let best: BandRun | null = null
  let bestMs = 0
  for (const r of runs) {
    const overlap = Math.min(b, r.endedAt) - Math.max(a, r.startedAt)
    if (overlap > bestMs) [best, bestMs] = [r, overlap]
  }
  return best
}

export function ddayText(target: string, day: string): string {
  const a = parseDay(target)
  const b = parseDay(day)
  if (!a || !b) return ''
  const diff = Math.round((a.getTime() - b.getTime()) / DAY)
  return diff === 0 ? 'D-DAY' : diff > 0 ? `D-${diff}` : `D+${-diff}`
}

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
export const weekdayOf = (day: string) => WEEKDAYS[(parseDay(day) ?? new Date()).getDay()]

// 과목 색은 study/subjectLogic.subjectColorOf (내 과목 순서로, 기록 도넛과 같은 색)
// 예전 형광펜 색 수. 손으로 칠하기는 없앴지만(시간표는 공부 기록으로만 칠함) 저장된 칠하기(marks)를 지우지 않고 그대로 들고 다니려고 검사에만 씀
const OLD_MARKERS = 4
const OLD_CELLS = 24 * 6 // 예전 10분 칸 시간표의 칸 수 (형광펜 칸 번호 검사용)

// subjectId: SUB 칸에서 고른 내 과목. 예전 장처럼 null 이고 sub 글자만 있으면 그 글자를 그대로 보여 줌
export type PlannerRow = { sub: string; topic: string; done: boolean; subjectId: number | null }
export type PlannerData = {
  dday: { label: string; date: string } // 예전에 장마다 적던 D-day. 이제 계정의 D-day 목록(Dday)을 쓰고, 이 값은 처음 한 번 옮겨 올 때만 읽음
  wake: string // 기상 시각 "07:10"
  sleep: string // 취침 시각 "23:40" (자정 넘으면 "01:30")
  goal: string
  rows: PlannerRow[]
  mood: number | null
  memo: string
  marks: Record<number, number> // 예전에 손으로 칠한 칸 (칸 번호 → 형광펜 색 번호). 화면에 그리지 않고 저장만 유지
}

const text = (v: unknown, max = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, max) : '')
const clock = (v: unknown) => (/^\d{1,2}:\d{2}$/.test(text(v)) ? text(v) : '')

export function normalizePlanner(raw: unknown): PlannerData {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const rows = Array.isArray(o.rows) ? o.rows : []
  const dd = o.dday && typeof o.dday === 'object' ? (o.dday as Record<string, unknown>) : {}
  const marks: Record<number, number> = {}
  if (o.marks && typeof o.marks === 'object') {
    for (const [k, v] of Object.entries(o.marks as Record<string, unknown>)) {
      const i = Number(k)
      if (Number.isInteger(i) && i >= 0 && i < OLD_CELLS && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < OLD_MARKERS) marks[i] = v
    }
  }
  return {
    dday: { label: text(dd.label, 20), date: parseDay(text(dd.date)) ? text(dd.date) : '' },
    wake: clock(o.wake),
    sleep: clock(o.sleep),
    goal: text(o.goal),
    // 저장된 줄을 MAX_ROWS 까지 읽고, 끝의 빈 줄은 버림 (예전 장은 늘 8줄이 저장돼 있었음)
    rows: trimRows(
      rows.slice(0, MAX_ROWS).map((v) => {
        const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
        const subjectId = typeof r.subjectId === 'number' && Number.isInteger(r.subjectId) && r.subjectId > 0 ? r.subjectId : null
        return { sub: text(r.sub, 20), topic: text(r.topic), done: r.done === true, subjectId }
      }),
    ),
    mood: typeof o.mood === 'number' && Number.isInteger(o.mood) && o.mood >= 0 && o.mood < MOODS ? o.mood : null,
    memo: text(o.memo, MAX_MEMO),
    marks,
  }
}

// 끝의 빈 줄을 떼어 냄
export function trimRows(rows: PlannerRow[]): PlannerRow[] {
  let n = rows.length
  while (n > 0 && isRowEmpty(rows[n - 1])) n--
  return rows.slice(0, n)
}

// ── D-day (계정에 저장, profiles.ddays) ─────────────────────────
export type Dday = { label: string; date: string } // date: 'YYYY-MM-DD'

// DB 값 → 목록. 날짜가 이상한 것은 버리고 MAX_DDAYS 개까지
export function normalizeDdays(raw: unknown): Dday[] {
  if (!Array.isArray(raw)) return []
  const out: Dday[] = []
  for (const v of raw) {
    const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
    const date = text(o.date)
    if (parseDay(date)) out.push({ label: text(o.label, 20), date })
    if (out.length >= MAX_DDAYS) break
  }
  return out
}

// [일] 위에 보일 D-day: 오늘(day) 이후로 남은 것만, 가까운 순서
export const upcomingDdays = (list: Dday[], day: string) => list.filter((d) => d.date >= day).sort((a, b) => a.date.localeCompare(b.date))

// 처음 한 번 옮겨 올 D-day: 예전에 장에 적어 둔 것 중 가장 최근 날의 것 (없으면 null)
export function latestDday(pages: { day: string; data: unknown }[]): Dday | null {
  const sorted = [...pages].sort((a, b) => b.day.localeCompare(a.day))
  for (const p of sorted) {
    const d = normalizePlanner(p.data).dday
    if (d.date) return { label: d.label, date: d.date }
  }
  return null
}
