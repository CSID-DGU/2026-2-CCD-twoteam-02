// 플래너 날짜 띠 (내 기록과 한 화면, #616 다음 작업). React 와 무관한 순수 로직입니다. (Node 로 검사)
//
//   hasWriting     그 장에 내가 쓴 게 하나라도 있는지 (글자·과목·체크·기분·예전 형광펜)
//   plannedDays    쓴 게 있는 날 (날짜 띠에 "계획 있음" 점)
// (가져오기에 .ts 를 붙인 건 Node 로 바로 검사하려고. Vite·tsc 는 둘 다 받습니다)
// 날짜는 'YYYY-MM-DD' 문자열이라 문자열 비교가 곧 날짜 순서입니다.
import { normalizePlanner } from './plannerLogic.ts'
import type { PlannerData } from './plannerLogic.ts'

export const MAX_AHEAD_DAYS = 7 // 앞날은 일주일까지 미리 씀 (날짜 띠·월 달력에서 갈 수 있는 끝)

export function hasWriting(d: PlannerData): boolean {
  return (
    d.dday.label !== '' ||
    d.dday.date !== '' ||
    d.wake !== '' ||
    d.goal !== '' ||
    d.memo !== '' ||
    d.mood !== null ||
    Object.keys(d.marks).length > 0 ||
    d.rows.some((r) => r.sub !== '' || r.subjectId !== null || r.topic !== '' || r.done)
  )
}

export function plannedDays(pages: { day: string; data: unknown }[]): Set<string> {
  return new Set(pages.filter((p) => hasWriting(normalizePlanner(p.data))).map((p) => p.day))
}
