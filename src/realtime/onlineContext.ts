// 접속 상태를 화면들에 나눠 주는 통로 (#176). 실제 연결은 OnlineProvider 가 합니다.
//
// React context: 앱 맨 위에서 한 번 만든 값을 아래 어느 화면에서든 꺼내 쓰게 하는 장치입니다.
// 접속 상태 방에는 한 번만 들어가야 해서(여러 번 들어가면 같은 사람이 겹쳐 셈) 맨 위에 하나만 둡니다.
import { createContext, useContext, useEffect, useMemo } from 'react'
import { inChannel } from './channelLogic'
import { ELSEWHERE } from './online'

// 한 사람의 접속 상태
export type OnlineEntry = {
  place: string // 지금 있는 곳 (로비·지점 slug·그 밖의 화면)
  studying: boolean // 공부 세션이 도는 중인지 (친구 탭 표시, #49)
  quiet: boolean // 귓속말 방해금지 중인지 (보낼 때 "알림 없이 전달돼요" 안내용, #216)
  channel: number | null // 그 사람의 채널 번호 (친구 따라가기용, #442, #481). 채널이 없는 실험 배포면 null
  home: number | null // 인원을 셀 채널 (#643). 일반 페이지에 있어도 마지막 채널. 서버 채널 인원과 같은 기준
  bot: boolean // 같이 공부하는 봇인지 (#50). 채널 인원에는 세지 않음 (#643)
}

// 채팅 통로 (#473). 중계 서버(VITE_RELAY_URL)를 쓰면 접속 표시 연결로 채팅·알림도 주고받습니다.
// 서버가 보낸 사람의 친구·그룹을 DB 에서 확인해 친구·멤버에게만 전달합니다. Supabase 를 쓰는 실험 배포는 null 이고
// 예전처럼 친구마다 Supabase 비공개 방을 씁니다(ChatProvider).
export type ChatTarget = { u: string } | { g: number } // 친구 한 명 또는 내 그룹
export type ChatIncoming = { from: string; group: number | null; event: string; payload: Record<string, unknown> }
export type ChatPort = {
  send: (to: ChatTarget, event: string, payload: Record<string, unknown>) => Promise<boolean> // 서버가 전달했는지
  refresh: () => void // 친구·그룹이 바뀌었으니 서버가 DB 에서 다시 읽게 합니다
  listen: (fn: (m: ChatIncoming) => void) => () => void
}

export type OnlineValue = {
  people: Map<string, OnlineEntry> // 접속 중인 계정 번호 → 상태
  studying: boolean // 내가 공부 중인지
  setPlace: (place: string) => void // 내가 지금 있는 곳을 바꿉니다
  setStudying: (studying: boolean) => void // 내 공부 중 여부를 바꿉니다
  setQuiet: (quiet: boolean) => void // 내 방해금지 여부를 바꿉니다
  yielded: boolean // 같은 계정의 다른 탭(기기)에 장면을 양보했는지 (#347)
  takeOver: () => void // 여기서 계속하기: 이 탭이 다시 장면을 씀
  chat: ChatPort | null // 채팅 통로 (#473). 실험 배포는 null
  channel: number | null // 내 채널 (#643). 실험 배포나 배정 전이면 null
}

export const OnlineContext = createContext<OnlineValue>({
  people: new Map(),
  studying: false,
  setPlace: () => {},
  setStudying: () => {},
  setQuiet: () => {},
  yielded: false,
  takeOver: () => {},
  chat: null,
  channel: null,
})

// 같은 계정은 한 번에 한 탭만 쓰기 (#347): 이 탭이 양보했는지와 다시 쓰기
export function useTabGate() {
  const { yielded, takeOver } = useContext(OnlineContext)
  return { yielded, takeOver }
}

// 채팅 통로 (#473). null 이면 Supabase 방으로 주고받습니다
export function useChatPort() {
  return useContext(OnlineContext).chat
}

// 접속 중인 사람들
export function useOnline() {
  return useContext(OnlineContext).people
}

// 내 채널에 접속 중인 사람들 (#643). 지도·바로 앉기의 장소별 인원에 씁니다. 채널이 없으면 전부
export function useChannelPeople() {
  const { people, channel } = useContext(OnlineContext)
  return useMemo(() => inChannel(people, channel), [people, channel])
}

// 내가 공부 중인지 (귓속말 방해금지, #49)
export function useMyStudying() {
  return useContext(OnlineContext).studying
}

// 이 화면에 있는 동안 내가 있는 곳을 place 로 표시합니다. 화면을 떠나면 "그 밖의 화면"으로 돌립니다.
export function useOnlinePlace(place: string) {
  const { setPlace } = useContext(OnlineContext)
  useEffect(() => {
    setPlace(place)
    return () => setPlace(ELSEWHERE)
  }, [place, setPlace])
}

// 공부 세션이 도는 동안 "공부 중"으로 표시합니다. 끝나거나 화면을 떠나면 풉니다. (#49)
export function useStudyingFlag(active: boolean) {
  const { setStudying } = useContext(OnlineContext)
  useEffect(() => {
    setStudying(active)
    return () => setStudying(false)
  }, [active, setStudying])
}

// 귓속말 방해금지 중이면 친구에게 알립니다. 꺼지거나 화면을 떠나면 풉니다. (#216)
export function useQuietFlag(active: boolean) {
  const { setQuiet } = useContext(OnlineContext)
  useEffect(() => {
    setQuiet(active)
    return () => setQuiet(false)
  }, [active, setQuiet])
}
