// 내 D-day 목록 읽고 바꾸기 (profiles.ddays, 0079). 본인 행만 읽고 고칠 수 있음(0004).
// 한 번 읽은 값은 화면을 옮겨도 기억합니다(바로 앉기 최애 공간 useFavoritePlace 와 같은 방식).
// 처음 한 번: 목록이 비어 있으면 예전에 플래너 장에 적어 둔 가장 최근 D-day 를 옮겨 옵니다(이 브라우저에 한 번만, 지운 뒤 다시 살아나지 않게).
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { useSession } from '../auth/useSession'
import { latestDday, normalizeDdays } from './plannerLogic'
import type { Dday } from './plannerLogic'

type Mine = { userId: string; list: Dday[] }
let cached: Mine | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

const importedKey = (uid: string) => `dooteum.ddaysImported.${uid}`
const wasImported = (uid: string) => {
  try {
    return localStorage.getItem(importedKey(uid)) === '1'
  } catch {
    return true // 기억할 수 없으면 옮겨 오지 않음 (지운 D-day 가 계속 살아나지 않게)
  }
}
const markImported = (uid: string) => {
  try {
    localStorage.setItem(importedKey(uid), '1')
  } catch {
    // 기억 못 해도 괜찮음
  }
}

async function write(uid: string, list: Dday[]) {
  return supabase.from('profiles').update({ ddays: list }).eq('id', uid)
}

export function useDdays() {
  const { session } = useSession()
  const uid = session?.user.id
  const mine = useSyncExternalStore(subscribe, () => cached)

  useEffect(() => {
    if (!uid || (cached && cached.userId === uid)) return
    let alive = true
    void (async () => {
      const { data, error } = await supabase.from('profiles').select('ddays').eq('id', uid).single()
      if (!alive) return
      // 42703: 칸이 없음(0079 실행 전). 빈 목록으로 둠
      if (error && error.code === '42703') console.warn('profiles.ddays 칸이 없어요. 0079 마이그레이션을 실행해 주세요.')
      else if (error) console.error('D-day 를 불러오지 못했습니다:', error.message)
      let list = normalizeDdays((data as { ddays?: unknown } | null)?.ddays)
      if (!error && list.length === 0 && !wasImported(uid)) {
        const pages = await supabase.from('planner_pages').select('day, data').order('day', { ascending: false }).limit(120)
        if (!alive) return
        const old = latestDday((pages.data ?? []) as { day: string; data: unknown }[])
        if (old && !(await write(uid, [old])).error) list = [old]
        markImported(uid)
      }
      cached = { userId: uid, list }
      emit()
    })()
    return () => {
      alive = false
    }
  }, [uid])

  // 저장: 먼저 화면에 반영하고 DB 답을 기다림. 실패하면 되돌리고 안내문을 돌려줌 ('' 이면 성공)
  const save = useCallback(
    async (list: Dday[]) => {
      if (!uid) return '로그인이 필요합니다.'
      const before = cached
      const next: Mine = { userId: uid, list }
      cached = next
      emit()
      const { error } = await write(uid, list)
      if (error) {
        if (cached === next) {
          cached = before
          emit()
        }
        return `D-day 를 저장하지 못했어요: ${error.message}`
      }
      return ''
    },
    [uid],
  )

  const ok = mine !== null && mine.userId === uid
  return { list: ok ? mine.list : [], loaded: ok, save }
}
