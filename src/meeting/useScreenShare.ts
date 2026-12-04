// 회의실 화면 공유 켜기·끄기 (#305).
//
// getDisplayMedia: 브라우저가 "어떤 화면을 공유할까요?" 창을 띄우고, 사용자가 고른 창·탭·모니터의 영상을 돌려주는 기본 기능입니다.
// 고른 화면만, 회의 음성 연결(VoiceMesh)로 이 회의 참석자 브라우저에 직접 보냅니다. 서버로 보내거나 저장하지 않습니다.
// 소리는 보내지 않고(자료 보기가 목적), 회의 탭 자기 자신은 고르는 목록에서 뺍니다(화면 속 화면이 끝없이 반복됨).
// 브라우저 위쪽의 "공유 중지"를 누르면 영상이 끝나(ended) 공유 끝내기와 같게 처리합니다.
import { useCallback, useEffect, useRef, useState } from 'react'
import { SCREEN_MAX_FPS, SCREEN_MAX_H, SCREEN_MAX_W } from './screenLogic'

// 화면 공유를 지원하는 브라우저인지 (휴대폰 브라우저는 대부분 없음)
export const SCREEN_SHARE_SUPPORTED = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function'

// setScreenTrack: 음성 연결에 화면을 끼우거나 빼는 함수 (useVoice)
export function useScreenShare(setScreenTrack: (track: MediaStreamTrack | null) => Promise<void>) {
  const [since, setSince] = useState<number | null>(null) // 공유를 시작한 시각(ms). 공유 중이 아니면 null
  const [localStream, setLocalStream] = useState<MediaStream | null>(null) // 내 화면 (내 TV·크게 보기에 그대로 보여 줌)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const alive = useRef(true) // 회의 화면이 떠 있는지 (공유 창을 고르는 사이 회의가 끝날 수 있음)
  const picking = useRef(false) // 공유 창이 열려 있는지 (두 번 눌러 두 번 열리지 않게)

  const stop = useCallback(() => {
    const track = trackRef.current
    trackRef.current = null
    if (track) {
      track.onended = null
      track.stop()
    }
    void setScreenTrack(null)
    setLocalStream(null)
    setSince(null)
  }, [setScreenTrack])

  // 공유 시작. 실패하면 안내 문구를, 성공했거나 사용자가 취소했으면 '' 를 돌려줍니다.
  // someoneSharing: 공유 창을 고르는 사이 다른 사람이 공유를 시작했는지 (그러면 고른 화면을 버림)
  const start = useCallback(async (someoneSharing: () => boolean) => {
    if (!SCREEN_SHARE_SUPPORTED) return '이 브라우저에서는 화면을 공유할 수 없어요.'
    if (picking.current) return ''
    picking.current = true
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { max: SCREEN_MAX_FPS }, width: { max: SCREEN_MAX_W }, height: { max: SCREEN_MAX_H } },
        audio: false,
        selfBrowserSurface: 'exclude',
      } as DisplayMediaStreamOptions)
      const track = stream.getVideoTracks()[0]
      if (!alive.current || !track || someoneSharing()) {
        stream.getTracks().forEach((t) => t.stop()) // 회의를 나갔거나 다른 사람이 먼저 공유함: 바로 멈춰 브라우저 공유 표시도 꺼짐
        return !alive.current ? '' : !track ? '화면을 받지 못했어요.' : '다른 사람이 먼저 공유를 시작했어요.'
      }
      trackRef.current?.stop()
      trackRef.current = track
      track.onended = stop // 브라우저의 "공유 중지"
      await setScreenTrack(track)
      setLocalStream(stream)
      setSince(Date.now())
      return ''
    } catch (e) {
      const { name, message } = e as { name?: string; message?: string }
      // 운영체제가 브라우저의 화면 기록을 막았을 때 (맥: 시스템 설정 → 개인정보 보호 및 보안 → 화면 기록)
      if (name === 'NotAllowedError' && /system/i.test(message ?? '')) return '컴퓨터 설정에서 이 브라우저의 화면 기록 권한을 허용해 주세요.'
      // 사용자가 공유 창에서 취소하면 NotAllowedError 가 옵니다. 조용히 돌아갑니다.
      if (name === 'NotAllowedError' || name === 'AbortError') return ''
      return '화면을 공유하지 못했어요.'
    } finally {
      picking.current = false
    }
  }, [setScreenTrack, stop])

  // 회의 화면이 사라지면(회의 나가기) 공유도 끝냅니다.
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      trackRef.current?.stop()
      trackRef.current = null
    }
  }, [])

  return { since, localStream, start, stop }
}
