// 공부 중 E로 일어날 때 확인 창을 띄우는 연결 (#558). 지점(BranchScene)과 바깥 공간(WorldScene)이 같이 씁니다.
//
// Player 는 앉아서 E 를 누르면 confirmStand 를 부르고(공부 중일 때만 채워 둠), 창에서 [끝내기]를 누르면
// standRef 를 true 로 바꿔 다음 프레임에 일어납니다. 창이 떠 있는 동안은 asking 으로 캐릭터를 멈춥니다(frozen).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useMyStudying } from '../realtime/onlineContext'
import { EndStudyConfirm } from './EndStudyConfirm'

export function useStandConfirm() {
  const studying = useMyStudying()
  const [asking, setAsking] = useState(false)
  // [끝내기]를 누르고 실제로 일어나기 전까지. 절전 모드(#647)는 이동안 3D 를 다시 그려 캐릭터가 일어날 수 있게 합니다.
  // 일어나면 공부가 끝나(studying false) 풀립니다. (이전 값과 비교해 렌더 중에 고치는 React 권장 방식)
  const [leaving, setLeaving] = useState(false)
  const [seenStudying, setSeenStudying] = useState(studying)
  if (studying !== seenStudying) {
    setSeenStudying(studying)
    if (!studying) setLeaving(false)
  }
  const confirmStand = useRef<(() => void) | null>(null)
  const standRef = useRef(false)

  // 공부 중일 때만 묻습니다. 시작 전·쉬는 자리에서는 E 로 바로 일어납니다
  useEffect(() => {
    confirmStand.current = studying ? () => setAsking(true) : null
  }, [studying])

  const end = useCallback(() => {
    standRef.current = true
    setAsking(false)
    setLeaving(true)
  }, [])
  const cancel = useCallback(() => setAsking(false), [])

  const dialog = asking ? <EndStudyConfirm onEnd={end} onCancel={cancel} endLabel="끝내고 일어나기" /> : null
  return { confirmStand, standRef, asking, leaving, dialog }
}
