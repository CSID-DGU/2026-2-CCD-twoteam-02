// 크게 보기의 얼굴 칸 (#305). 회의실 3D 화면(Canvas) 안에 두고, 크게 보기를 연 동안만 그립니다.
//
// 공부할 때 오른쪽 아래 "내 모습 화면"(SelfView)과 같은 모습으로 그립니다: 어두운 배경, 같은 조명,
// 머리부터 가슴·양팔까지 정면에서 비추는 카메라. 회의실 장면을 다시 비추지 않고, 칸마다 그 사람 캐릭터 하나만 있는
// 작은 무대(따로 만든 장면)를 둡니다. 그래서 테이블·벽·다른 사람에 가리지 않습니다.
// 캐릭터는 그 사람이 보내오는 고개·눈·입·팔을 그대로 따라 움직입니다(사진이 아님). 나는 내가 보낼 상태(meRef)를 읽습니다.
//
// 3D 화면을 사람마다 따로 만들지 않고(브라우저가 여는 3D 화면 수 제한, #137), 회의실 3D 화면 하나에서 칸 자리만 잘라 그립니다(scissor).
// createPortal: 같은 3D 화면 안에 따로 만든 장면에 컴포넌트를 그려 넣는 React Three Fiber 기능입니다(무대 하나 = 장면 하나).
// useFrame 의 두 번째 값(1)을 주면 원래 하던 회의실 화면 그리기를 멈추고 이 함수가 대신 그립니다.
// 크게 보기가 회의실 화면을 가리므로 회의실은 그리지 않고, 칸만 초당 TILE_HZ 번 그립니다(그리지 않은 프레임에는 직전 그림이 남음).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode, RefObject } from 'react'
import { createPortal, useFrame } from '@react-three/fiber'
import { Color, PerspectiveCamera, Scene } from 'three'
import { SeatedCharacter } from '../space/SeatedCharacter'
import type { PresenceState } from '../realtime/participants'
import type { LiveStates } from '../realtime/liveStates'
import { TILE_HZ } from './screenLogic'

// 내 모습 화면(SelfView)의 카메라를 캐릭터 크기(0.6)에 맞춰 줄인 값
const CHAR_SCALE = 0.6
const LOOK_AT_Y = 2.0 * CHAR_SCALE // 가슴과 머리 사이
const CAMERA_DISTANCE = 4.5 * CHAR_SCALE // 팔을 벌리거나 들어도 칸 안에 들어오는 거리
const TILE_FOV = 35
const TILE_BG = '#20232a' // 내 모습 화면과 같은 배경
const PAGE_BG = new Color('#16181d') // 칸 밖(크게 보기 배경)
const ORIGIN = { no: 0, x: 0, z: 0, rot: 0 } // 무대 가운데, 카메라(+Z) 쪽을 봄

// 칸 카메라. 모든 무대가 같은 자리에 캐릭터를 세우므로 하나를 같이 씁니다(크게 보기는 한 번에 하나).
const camera = new PerspectiveCamera(TILE_FOV, 4 / 3, 0.1, 20)
camera.position.set(0, LOOK_AT_Y, CAMERA_DISTANCE)
camera.lookAt(0, LOOK_AT_Y, 0)
const savedClear = new Color()

// 계정 번호 → 칸 div (BigScreen 이 채우고 여기서 읽음)
export type TileSlots = RefObject<Map<string, HTMLElement>>

export type TileModel = { userId: string; model: string }

type Props = {
  people: TileModel[] // 칸에 그릴 사람 (나 포함). 차림을 모르는 사람은 빼고 넘김
  myId: string
  meRef: RefObject<PresenceState | null> // 내가 보낼 상태 (내 칸)
  live: LiveStates // 다른 사람의 최신 상태
  slots: TileSlots
}

export function FaceTiles({ people, myId, meRef, live, slots }: Props) {
  const stages = useRef(new Map<string, Scene>()) // 계정 번호 → 무대
  const next = useRef(0) // 다음에 그릴 시각(초)

  useFrame(({ gl, clock }) => {
    if (clock.elapsedTime < next.current) return
    next.current = clock.elapsedTime + 1 / TILE_HZ
    const canvas = gl.domElement.getBoundingClientRect()
    gl.getClearColor(savedClear)
    const savedAlpha = gl.getClearAlpha()

    // 캔버스 전체를 배경색으로 지우고 칸마다 그 사람 무대를 그립니다.
    gl.setScissorTest(false)
    gl.setViewport(0, 0, canvas.width, canvas.height)
    gl.setClearColor(PAGE_BG, 1)
    gl.clear()
    gl.setScissorTest(true)
    for (const p of people) {
      const el = slots.current?.get(p.userId)
      const stage = stages.current.get(p.userId)
      if (!el || !stage) continue
      const r = el.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) continue
      camera.aspect = r.width / r.height
      camera.updateProjectionMatrix()
      const x = r.left - canvas.left
      const y = canvas.bottom - r.bottom // three 는 아래쪽이 0
      gl.setViewport(x, y, r.width, r.height)
      gl.setScissor(x, y, r.width, r.height)
      gl.render(stage, camera)
    }
    gl.setScissorTest(false)
    gl.setViewport(0, 0, canvas.width, canvas.height)
    gl.setClearColor(savedClear, savedAlpha)
  }, 1)

  return (
    <>
      {people.map((p) => (
        <Stage key={p.userId} stages={stages} userId={p.userId}>
          {p.userId === myId ? (
            <SeatedCharacter stand spot={ORIGIN} model={p.model} live={meRef} />
          ) : (
            <OtherCharacter userId={p.userId} model={p.model} live={live} />
          )}
        </Stage>
      ))}
    </>
  )
}

// 한 사람의 무대: 따로 만든 장면에 배경·조명(내 모습 화면과 같음)과 캐릭터를 둡니다.
function Stage({ stages, userId, children }: { stages: RefObject<Map<string, Scene>>; userId: string; children: ReactNode }) {
  const [scene] = useState(() => new Scene())
  useEffect(() => {
    const map = stages.current
    map.set(userId, scene)
    return () => {
      map.delete(userId)
    }
  }, [stages, userId, scene])
  return createPortal(
    <>
      <color attach="background" args={[TILE_BG]} />
      <ambientLight intensity={1.5} />
      <directionalLight position={[3, 5, 4]} intensity={1.5} />
      {children}
    </>,
    scene,
  )
}

// 다른 사람: 그 사람의 최신 상태만 구독해 고개·눈·팔·입을 따라갑니다(OtherParticipants 와 같은 방식).
function OtherCharacter({ userId, model, live }: { userId: string; model: string; live: LiveStates }) {
  const subscribe = useCallback((onChange: () => void) => live.subscribe(userId, onChange), [live, userId])
  const p = useSyncExternalStore(subscribe, () => live.get(userId))
  return <SeatedCharacter stand spot={ORIGIN} model={model} head={p?.head} eyes={p?.eyes} arms={p?.arms} mouth={p?.mouth} />
}
