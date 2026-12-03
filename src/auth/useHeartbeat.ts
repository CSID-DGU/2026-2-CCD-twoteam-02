// "아직 접속해 있다"를 주기적으로 알립니다. (#170)
//
// 왜 여기(앱 전체)에 있나:
//   #155 에서 접속이 끊기면 자리를 반납하게 만들면서, 신호를 보내는 곳을 지점 화면
//   하나로 뒀습니다. 그래서 자리를 받고 로비나 트래킹 화면으로 가면 신호가 끊기고
//   5분 뒤 자리를 잃었습니다. 접속 여부는 "지점 화면에 있는 중"이 아니라
//   "서비스에 접속 중"으로 판단해야 하므로, 주소와 무관하게 도는 이곳으로 옮깁니다.
//
//   탭을 닫거나 노트북이 절전으로 들어가면 신호가 멈춥니다. 그건 의도된 동작입니다.
//
// 지점 화면의 SeatTimeCorner 도 같은 함수를 부릅니다. 거기서는 남은 시간과 영수증에
// 쓸 자리 정보가 필요해서 응답을 쓰는 것이고, 여기서는 신호만 보냅니다.
// 1분에 한 번 더 부르는 비용은 무시할 수준이라 둘을 합치지 않았습니다.
//
// 내 채널 번호도 같이 보냅니다(#646, 0082). DB 가 채널별 실제 인원을 세어 채널마다 봇 수를 맞춥니다.
// 채널을 옮기면 1분을 기다리지 않고 바로 한 번 보냅니다. 채널을 쓰지 않는 배포(중계 서버 없음, 실험)나
// 아직 채널이 정해지기 전에는 예전처럼 인자 없이 부르고, DB 는 기존 채널을 그대로 둡니다.
import { useEffect } from 'react'
import { sendNow, supabase } from '../lib/supabase'
import { useMyChannel } from '../realtime/myChannel'
import { relayUrl } from '../realtime/relayLink'
import { useSession } from './useSession'

// 자리를 비우는 기준은 5분입니다(0017). 그보다 넉넉히 자주 보냅니다.
export const HEARTBEAT_MS = 60 * 1000

export function useHeartbeat() {
  const { session } = useSession()
  const userId = session?.user.id
  const myChannel = useMyChannel()
  const channel = relayUrl() ? myChannel : null

  useEffect(() => {
    if (!userId) return
    // 자리가 없는 사람도 부르지만, 그때는 DB 가 고칠 행이 없어 사실상 아무 일도 하지 않습니다.
    const send = () =>
      sendNow(channel === null ? supabase.rpc('heartbeat') : supabase.rpc('heartbeat', { p_channel: channel }), '접속 신호를 보내지 못했습니다')
    send()
    const timer = setInterval(send, HEARTBEAT_MS)
    return () => clearInterval(timer)
  }, [userId, channel])
}
