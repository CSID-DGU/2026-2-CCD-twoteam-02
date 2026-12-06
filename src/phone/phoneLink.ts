// 폰 묶기 (#658): PC 와 폰이 같은 방에서 상태를 주고받습니다. Supabase Realtime 의 방송(Broadcast)을 씁니다.
//
// 방 이름은 QR 에 넣은 일회용 코드로 정해(phone:코드) 코드를 아는 두 기기만 들어옵니다.
// 폰은 로그인하지 않아도 되도록 공개 방송 방을 씁니다(광장 축구공과 같은 방식). DB 에는 아무것도 남지 않습니다.
// 주고받는 것은 놓임·들림 같은 상태와 과목 이름뿐입니다. 센서 값 원본은 보내지 않습니다.
import { supabase } from '../lib/supabase'
import { phoneRoom } from './phoneLogic'
import type { PhonePhase } from './phoneLogic'
import type { PresenceStatus } from '../space/status'

// 폰 → PC
export type PhoneMessage = { phase: PhonePhase }
// PC → 폰: 폰 화면에 크게 보여 줄 것. ended 면 PC 가 묶기를 끝냄(일어남 등)
// halt: 공부를 멈춘 이유 (paused: 사용자가 누른 중지, break: 강의실 쉬는 시간). 멈춘 동안 status 는 idle 이라 둘을 구분하려고 따로 보냅니다.
export type PcMessage = { subject: string | null; status: PresenceStatus | null; halt?: 'paused' | 'break' | null; ended?: boolean }

type Side = 'pc' | 'phone'
type Incoming<S extends Side> = S extends 'pc' ? PhoneMessage : PcMessage
type Outgoing<S extends Side> = S extends 'pc' ? PcMessage : PhoneMessage

// 방에 들어가 상대가 보낸 것을 onMessage 로 받습니다. 돌려준 send 로 보내고, close 로 나옵니다.
// onJoin: 방에 들어간 순간 (들어가자마자 내 상태를 한 번 보내는 데 씀)
export function openPhoneLink<S extends Side>(code: string, side: S, onMessage: (message: Incoming<S>) => void, onJoin?: () => void) {
  const mine = side === 'pc' ? 'pc' : 'phone'
  const theirs = side === 'pc' ? 'phone' : 'pc'
  const ch = supabase.channel(phoneRoom(code), { config: { broadcast: { self: false } } })
  ch.on('broadcast', { event: theirs }, ({ payload }) => onMessage(payload as Incoming<S>)).subscribe((status) => {
    if (status === 'SUBSCRIBED') onJoin?.()
  })
  return {
    send: (message: Outgoing<S>) => void ch.send({ type: 'broadcast', event: mine, payload: message }),
    // 페이지가 사라지는 순간(창 닫기·새로 고침)에 보낼 때. 웹소켓은 그 순간 먼저 끊겨 못 갈 때가 많아,
    // Supabase 실시간의 REST 방송 주소로 keepalive 요청을 보냅니다(페이지가 닫혀도 브라우저가 끝까지 보냄).
    sendOnLeave: (message: Outgoing<S>) => {
      const headers: Record<string, string> = { apikey: ch.socket.apiKey ?? '', 'Content-Type': 'application/json' }
      if (ch.socket.accessTokenValue) headers.Authorization = `Bearer ${ch.socket.accessTokenValue}`
      const body = JSON.stringify({ messages: [{ topic: ch.subTopic, event: mine, payload: message, private: false }] })
      void fetch(ch.broadcastEndpointURL, { method: 'POST', keepalive: true, headers, body }).catch(() => {})
    },
    close: () => void supabase.removeChannel(ch),
  }
}

// QR 에 넣을 주소. 폰에서 찍으면 이 사이트의 /phone/코드 가 열립니다.
export const phoneUrl = (code: string) => `${window.location.origin}/phone/${code}`
