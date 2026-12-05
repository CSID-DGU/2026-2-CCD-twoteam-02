// 머리 위 표시등: 상태 색 동그라미와, 자리 이탈·졸음일 때 붙는 아이콘. 색이 없는 상태(돌아다님·공부 시작 전)는 그리지 않습니다.
// 이름표(NameTag) 안에 넣어 이름표 왼쪽에 같은 높이로 붙습니다(#642). 예전에는 머리 바로 위(1.85)라 높은 머리카락에 가렸습니다.
// 앞에 있는 사람·물체에는 이름표와 같이 가려집니다.
import { CanvasTexture, SRGBColorSpace } from 'three'
import { LIGHT_COLOR, STATUS_ICON, lightOf } from './status'
import type { PresenceStatus } from './status'

const GAP = 0.04 // 이름표 왼쪽 끝과 표시등 사이
const RADIUS = 0.16
const BORDER = 0.03 // 바닥·벽과 구분되도록 두르는 테두리 두께
const ICON_SIZE = 0.4

// 이모지를 작은 캔버스에 그려 텍스처로 만듭니다. 폰트 파일 없이 시스템 이모지를 그대로 씁니다.
// 아이콘 종류가 몇 개뿐이라, 종류마다 한 번만 만들어 모든 참여자가 같이 씁니다.
const emojiTextures = new Map<string, CanvasTexture>()
function emojiTexture(emoji: string) {
  let t = emojiTextures.get(emoji)
  if (!t) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.font = '112px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(emoji, 64, 70)
    t = new CanvasTexture(canvas)
    t.colorSpace = SRGBColorSpace
    emojiTextures.set(emoji, t)
  }
  return t
}

function Icon({ emoji }: { emoji: string }) {
  const texture = emojiTexture(emoji)
  return (
    // 표시등 왼쪽 (오른쪽은 이름표)
    <mesh position={[-(RADIUS + ICON_SIZE / 2 + 0.02), 0, 0.002]}>
      <planeGeometry args={[ICON_SIZE, ICON_SIZE]} />
      <meshBasicMaterial map={texture} transparent />
    </mesh>
  )
}

// 이름표 왼쪽 끝을 (0, 0) 으로 보고 그 왼쪽에 그립니다. 방향(카메라를 향함)은 이름표의 Billboard 를 따릅니다.
export function StatusMarker({ status }: { status: PresenceStatus }) {
  const icon = STATUS_ICON[status]
  const light = lightOf(status)
  if (!light) return null
  return (
    <group position={[-(GAP + RADIUS + BORDER), 0, 0]}>
      <mesh>
        <circleGeometry args={[RADIUS + BORDER, 32]} />
        <meshBasicMaterial color="#20232a" />
      </mesh>
      <mesh position={[0, 0, 0.001]}>
        <circleGeometry args={[RADIUS, 32]} />
        <meshBasicMaterial color={LIGHT_COLOR[light]} />
      </mesh>
      {icon && <Icon emoji={icon} />}
    </group>
  )
}
