// 내 기록 창(스터디 플래너와 한 화면)이 화면에 떠 있는지와 펼친 탭. R 키·메뉴의 "내 기록"이 같이 봅니다.
// 화면을 옮겨도 남도록 모듈 안에 두고(키맵 keymap.ts 와 같은 방식), 떠 있는지는 이 브라우저에 기억합니다(예전 플래너와 같은 이름).
import { useSyncExternalStore } from 'react'

export type NotebookTab = 'day' | 'month' | 'year' | 'dday'
// day: [일] 장을 이 날로 펼치라는 요청 (월 달력에서 날짜를 눌렀을 때). seq 가 바뀌면 같은 날도 다시 펼침
export type NotebookState = { open: boolean; tab: NotebookTab; jump: { day: string; seq: number } | null }

const OPEN_KEY = 'dooteum.planner.open'
const loadOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === '1'
  } catch {
    return false
  }
}
const saveOpen = (v: boolean) => {
  try {
    localStorage.setItem(OPEN_KEY, v ? '1' : '0')
  } catch {
    // 기억 못 해도 이번엔 그대로
  }
}

let state: NotebookState = { open: loadOpen(), tab: 'day', jump: null }
const listeners = new Set<() => void>()
function set(next: Partial<NotebookState>) {
  state = { ...state, ...next }
  if (next.open !== undefined) saveOpen(next.open)
  listeners.forEach((l) => l())
}

// 열면 1인칭 시점 잠금을 풀어 커서가 나오게 (가방을 열 때와 같음)
export function openNotebook(tab?: NotebookTab) {
  if (document.pointerLockElement) document.exitPointerLock()
  set({ open: true, ...(tab ? { tab } : {}) })
}
export const closeNotebook = () => set({ open: false })
export const toggleNotebook = () => (state.open ? closeNotebook() : openNotebook())
export const setNotebookTab = (tab: NotebookTab) => set({ tab })
export const openDay = (day: string) => set({ tab: 'day', jump: { day, seq: (state.jump?.seq ?? 0) + 1 } })

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useNotebook = () => useSyncExternalStore(subscribe, () => state)
