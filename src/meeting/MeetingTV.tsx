// 회의실 북쪽 벽(문 맞은편) TV (#305). 누가 화면을 공유하면 그 화면을 영상 텍스처로 입혀 모두에게 보여 줍니다.
//
// VideoTexture: <video> 의 지금 장면을 3D 판의 그림으로 쓰는 three 의 텍스처. 영상이 바뀌면 그림도 매 프레임 따라 바뀝니다.
// 공유 화면이 16:9 가 아니면 늘이지 않고 화면 안에 맞춰, 남는 곳은 검게 둡니다(fitRect).
// 화면을 누르면 크게 보기를 엽니다(마우스가 잠긴 1인칭 걷기에서는 누르지 않고 버튼·단축키로 엽니다).
import { useEffect, useState } from 'react'
import { SRGBColorSpace, VideoTexture } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { LABEL_PX, labelTexture } from '../space/labelTexture'
import { MEETING_ROOM } from './meetingLogic'
import { TV_W, TV_Y, fitRect } from './screenLogic'

const TV_H = (TV_W * 9) / 16
const BEZEL = 0.06 // 검은 테두리 두께
const DEPTH = 0.05 // TV 두께
const WALL_GAP = 0.13 // 북쪽 벽 가운데에서 TV 뒷면까지 (벽 두께의 반 + 조금)
const OFF_COLOR = '#0d0f12' // 꺼진 화면
const WAITING_W = 1.2 // "연결 중…" 글자판 가로(m)

type Props = {
  stream: MediaStream | null // 보여 줄 공유 화면 (없으면 꺼짐)
  waiting: boolean // 누가 공유 중인지 (영상의 첫 장면이 오기 전까지 "연결 중…")
  onOpen: () => void // 화면을 눌렀을 때 (크게 보기)
}

export function MeetingTV({ stream, waiting, onOpen }: Props) {
  const [startedFor, setStartedFor] = useState<MediaStream | null>(null) // 첫 장면이 온 영상
  const started = stream !== null && startedFor === stream
  const z = -MEETING_ROOM.size.d / 2 + WALL_GAP + DEPTH / 2
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!stream || document.pointerLockElement) return
    e.stopPropagation()
    onOpen()
  }
  return (
    <group position={[0, TV_Y, z]}>
      <mesh>
        <boxGeometry args={[TV_W + BEZEL * 2, TV_H + BEZEL * 2, DEPTH]} />
        <meshStandardMaterial color="#111214" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, DEPTH / 2 + 0.002]} onClick={click}>
        <planeGeometry args={[TV_W, TV_H]} />
        <meshBasicMaterial color={OFF_COLOR} />
      </mesh>
      {stream && <Picture stream={stream} onClick={click} onStart={setStartedFor} />}
      {/* 누가 공유 중인데 영상이 아직 없거나 첫 장면이 오기 전 (연결이 막혀 영상이 안 오면 계속 이 글자) */}
      {waiting && (!stream || !started) && (
        <mesh position={[0, 0, DEPTH / 2 + 0.004]}>
          <planeGeometry args={[WAITING_W, (WAITING_W * LABEL_PX.h) / LABEL_PX.w]} />
          <meshBasicMaterial map={labelTexture('연결 중…', OFF_COLOR)} transparent />
        </mesh>
      )}
    </group>
  )
}

// 공유 화면. 영상 크기를 알게 되면(또는 공유하는 창 크기가 바뀌면) TV 안에 비율을 지켜 맞춥니다.
type PictureProps = { stream: MediaStream; onClick: (e: ThreeEvent<MouseEvent>) => void; onStart: (stream: MediaStream) => void }

function Picture({ stream, onClick, onStart }: PictureProps) {
  const [shown, setShown] = useState<{ stream: MediaStream; texture: VideoTexture; w: number; h: number } | null>(null)

  useEffect(() => {
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.autoplay = true
    video.srcObject = stream
    const texture = new VideoTexture(video)
    texture.colorSpace = SRGBColorSpace
    const fit = () => {
      setShown({ stream, texture, ...fitRect(video.videoWidth, video.videoHeight, TV_W, TV_H) })
      onStart(stream)
    }
    video.addEventListener('loadedmetadata', fit)
    video.addEventListener('resize', fit)
    void video.play().catch(() => {}) // 소리가 없어 자동 재생이 막히지 않음
    return () => {
      video.removeEventListener('loadedmetadata', fit)
      video.removeEventListener('resize', fit)
      video.srcObject = null
      texture.dispose()
    }
  }, [stream, onStart])

  if (!shown || shown.stream !== stream) return null // 영상 크기를 알기 전에는 꺼진 화면 그대로
  return (
    <mesh position={[0, 0, DEPTH / 2 + 0.004]} onClick={onClick}>
      <planeGeometry args={[shown.w, shown.h]} />
      <meshBasicMaterial map={shown.texture} toneMapped={false} />
    </mesh>
  )
}
