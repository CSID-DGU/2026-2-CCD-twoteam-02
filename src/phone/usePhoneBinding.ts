// 폰 묶기 (#658) PC 쪽: 묶은 폰의 상태를 받아 "휴대폰을 쓰는 중인지"를 판정합니다.
//
// 결과(found)는 웹캠 휴대폰 감지와 같은 모양의 ref 로 돌려줘, 공부 판정(useFocusState)의 phone 자리에 그대로 넣습니다.
// 그래서 폰을 든 지 GRACE_MS 가 지나거나 다른 앱·탭으로 가면, 그 뒤는 지금 휴대폰 규칙(노란불 → 빨간불 "휴대폰 사용")을 따릅니다.
// 과목·지금 상태는 1초마다 폰으로 보내 폰 화면에 크게 보여 줍니다(연결 신호도 겸함).
import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { workerInterval } from '../lib/workerInterval'
import { LINK, boundFound, boundView, initialBound, stepBound } from './phoneLogic'
import type { BoundState, BoundView } from './phoneLogic'
import { openPhoneLink } from './phoneLink'
import type { PcMessage } from './phoneLink'

const CHECK_MS = 250 // 판정을 다시 계산하는 간격

// code: 일회용 연결 코드 (null 이면 묶지 않음). info: 폰에 보여 줄 과목·상태 (ref 라 바뀔 때마다 다시 연결하지 않음)
export function usePhoneBinding(code: string | null, info: RefObject<PcMessage>) {
  const found = useRef<{ found: boolean | null }>({ found: null })
  const [view, setView] = useState<BoundView>('none')

  useEffect(() => {
    if (!code) return
    let bound: BoundState = initialBound
    const link = openPhoneLink(code, 'pc', (message) => {
      bound = stepBound(bound, message.phase, Date.now())
    })
    const check = () => {
      const now = Date.now()
      found.current.found = boundFound(bound, now)
      setView(boundView(bound, now))
    }
    // 다른 탭에 가 있어도 판정이 늦어지지 않게 워커 신호를 씁니다(useFocusState 와 같음).
    const stopCheck = workerInterval(CHECK_MS, check)
    const stopSend = workerInterval(LINK.HEARTBEAT_MS, () => link.send(info.current))
    // 창을 닫거나 새로 고칠 때는 아래 정리가 돌지 않아, 페이지가 사라지기 직전에 "끝냄"을 보냅니다(sendOnLeave).
    // 그래도 못 가면(브라우저가 갑자기 꺼짐 등) 폰은 PC 신호가 PC_GONE_MS 동안 없을 때 스스로 멈춥니다.
    const onLeave = () => link.sendOnLeave({ subject: null, status: null, ended: true })
    window.addEventListener('pagehide', onLeave)
    const box = found.current
    return () => {
      window.removeEventListener('pagehide', onLeave)
      stopCheck()
      stopSend()
      link.send({ subject: null, status: null, ended: true })
      link.close()
      box.found = null
    }
  }, [code, info])

  // 묶지 않을 때는 마지막으로 본 상태를 남기지 않습니다.
  return { found, view: code ? view : ('none' as BoundView) }
}
