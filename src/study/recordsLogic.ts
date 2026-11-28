// 공부 기록 합산: 저장된 조각(study_logs 한 줄 = 최대 5분)을 일·월·년 단위로 더합니다.
// React·DB 와 무관한 순수 로직입니다. 날짜 경계는 브라우저의 현지 시간(한국 시간) 기준입니다.
// 하루는 스터디 플래너와 같이 새벽 5시에 시작합니다(DAY_START_HOUR). 밤 1시 공부는 그 전날에 들어갑니다.
// 5시를 넘기는 조각은 시작한 날에 넣습니다. 조각이 5분 이하라 차이가 거의 없습니다.
import { DAY_START_HOUR } from '../planner/plannerLogic'

// subjectId 가 null 이면 지운 과목의 기록입니다. (#369, 지워도 공부 시간은 남음)
export type LogRow = { startedAt: string; subjectId: number | null; focusedSeconds: number }
export type Period = 'day' | 'month' | 'year'

// 어느 날의 기록인지 (그날 0시의 Date). 새벽 5시 전이면 전날입니다.
export function recordDayOf(at: Date): Date {
  const shift = at.getHours() < DAY_START_HOUR ? -1 : 0
  return new Date(at.getFullYear(), at.getMonth(), at.getDate() + shift)
}

// 보고 있는 구간의 시작(포함)과 끝(미포함). 기록을 읽어 올 범위로 씁니다. 모두 새벽 5시에 자릅니다.
//   일: 그날 5시 ~ 다음 날 5시, 월: 1일 5시 ~ 다음 달 1일 5시, 년: 1월 1일 5시 ~ 다음 해 1월 1일 5시
export function periodRange(period: Period, anchor: Date): { start: Date; end: Date } {
  const y = anchor.getFullYear(), m = anchor.getMonth(), d = anchor.getDate(), h = DAY_START_HOUR
  if (period === 'day') return { start: new Date(y, m, d, h), end: new Date(y, m, d + 1, h) }
  if (period === 'month') return { start: new Date(y, m, 1, h), end: new Date(y, m + 1, 1, h) }
  return { start: new Date(y, 0, 1, h), end: new Date(y + 1, 0, 1, h) }
}

// 앞뒤 구간으로 옮깁니다. (◀ ▶)
export function shiftAnchor(period: Period, anchor: Date, step: number): Date {
  const y = anchor.getFullYear(), m = anchor.getMonth(), d = anchor.getDate()
  if (period === 'day') return new Date(y, m, d + step)
  if (period === 'month') return new Date(y, m + step, 1)
  return new Date(y + step, 0, 1)
}

// 과목 고르기 칩에 보일 과목: 그 기간(rows)에 공부 기록이 있는 과목만 (정리한 과목도 기록이 있던 기간에만 보임).
// keep: 지금 골라 둔 과목. 기록이 없는 기간으로 옮겨도 칩이 남아 있어야 다시 눌러 풀 수 있음
export function studiedSubjects<T extends { id: number }>(subjects: T[], rows: LogRow[], keep: number | null): T[] {
  const ids = new Set(rows.map((r) => r.subjectId))
  return subjects.filter((s) => ids.has(s.id) || s.id === keep)
}

// 과목을 고르면 그 과목만, null 이면 전체
export const filterSubject = (rows: LogRow[], subjectId: number | null) =>
  subjectId === null ? rows : rows.filter((r) => r.subjectId === subjectId)

export const totalSeconds = (rows: LogRow[]) => rows.reduce((sum, r) => sum + r.focusedSeconds, 0)

// 일: 과목별 합계 (많은 순). 지운 과목(null)은 한 줄로 묶입니다.
export function bySubject(rows: LogRow[]): { subjectId: number | null; seconds: number }[] {
  const map = new Map<number | null, number>()
  for (const r of rows) map.set(r.subjectId, (map.get(r.subjectId) ?? 0) + r.focusedSeconds)
  return [...map].map(([subjectId, seconds]) => ({ subjectId, seconds })).sort((a, b) => b.seconds - a.seconds)
}

// 월: 날짜별 합계 (1일 ~ 말일, 공부 안 한 날은 0)
export function byDayOfMonth(rows: LogRow[], anchor: Date): number[] {
  const days = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()
  const out = new Array<number>(days).fill(0)
  for (const r of rows) out[recordDayOf(new Date(r.startedAt)).getDate() - 1] += r.focusedSeconds
  return out
}

// 년: 월별 합계 (1월 ~ 12월)
export function byMonthOfYear(rows: LogRow[]): number[] {
  const out = new Array<number>(12).fill(0)
  for (const r of rows) out[recordDayOf(new Date(r.startedAt)).getMonth()] += r.focusedSeconds
  return out
}

// 화면 제목용 날짜 글자
export function periodLabel(period: Period, anchor: Date): string {
  const y = anchor.getFullYear(), m = anchor.getMonth() + 1, d = anchor.getDate()
  if (period === 'day') return `${y}년 ${m}월 ${d}일`
  if (period === 'month') return `${y}년 ${m}월`
  return `${y}년`
}

// 초 → "3시간 12분", "45분", "40초", "0분"
// 1분이 안 되면 초로 보여 줍니다. 분으로 버리면 기록이 있는데도 "0분"으로 보였습니다(#114).
export function formatHM(seconds: number): string {
  const s = Math.floor(seconds)
  if (s > 0 && s < 60) return `${s}초`
  const minutes = Math.floor(s / 60)
  const h = Math.floor(minutes / 60), m = minutes % 60
  if (h === 0) return `${m}분`
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`
}

