// 절전 모드 화면 (#647). 공부하는 동안 3D 화면을 멈추고 그 위를 이 화면으로 덮습니다.
//
// 타이머·지금 상태·과목·중지 버튼은 공부 막대(StudyRunner)가 이 화면 가운데에 크게 뜹니다.
// 여기에는 같이 공부하는 인원, 3D로 돌아가기, 공부 끝내기만 둡니다.
// 채팅·메뉴·자리 남은 시간은 이 화면보다 위(zIndex)에 그대로 뜹니다.
//
// 3D 를 멈춘 동안에는 캐릭터(Player)가 키를 처리하지 않으므로, 일어나기 키(E)는 여기서 받아 "공부를 끝낼까요?" 창을 띄웁니다.
import { useEffect } from 'react'
import type { CSSProperties } from 'react'
import { getKeymap, keyLabel, useKeymap } from '../menu/keymap'
import { isShortcut } from '../menu/shortcuts'
import { setPowerSave } from './powerSaveSetting'

type Props = {
  place: string // "이 지점", "캠리단길" 처럼 인원 앞에 붙일 말
  studying: number | null // 나를 포함해 지금 공부 중인 사람 수. 보여 주지 않을 때(실험 숨김 모드) null
  onEnd: () => void // 공부 끝내기 (끝낼지 묻는 창)
}

export function PowerSaveView({ place, studying, onEnd }: Props) {
  const keymap = useKeymap()
  // 둘러보느라 마우스가 3D 화면에 잠겨 있었으면 풀어 버튼을 누를 수 있게 합니다.
  useEffect(() => {
    if (document.pointerLockElement) document.exitPointerLock()
  }, [])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isShortcut(e) && e.code === getKeymap().interact) onEnd()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [onEnd])

  return (
    <div style={styles.root}>
      <div style={styles.body}>
        {studying !== null && <div style={styles.count}>{place}에서 {studying}명 공부 중</div>}
        <div style={styles.buttons}>
          <button type="button" style={styles.button} onClick={() => setPowerSave(false)}>
            3D로 돌아가기 ({keyLabel(keymap.powerSave)})
          </button>
          <button type="button" style={styles.button} onClick={onEnd}>
            공부 끝내기 ({keyLabel(keymap.interact)})
          </button>
        </div>
        <div style={styles.note}>🔋 절전 모드 · 3D 화면을 멈추고 웹캠 인식을 1초에 한 번으로 줄였어요</div>
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  // 공부 막대(10)·메뉴(10)·채팅(15)보다 아래, 3D 화면보다 위
  root: { position: 'fixed', inset: 0, zIndex: 9, background: '#16181d', color: '#fff', font: '15px system-ui, sans-serif' },
  // 가운데 공부 막대(StudyRunner large) 바로 아래
  body: { position: 'absolute', left: 0, right: 0, top: '50%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '0 16px' },
  count: { color: '#cbd5e1' },
  buttons: { display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  button: {
    padding: '8px 14px', borderRadius: 8, border: '1px solid #4b5563', background: 'rgba(32,35,42,.95)',
    color: '#fff', cursor: 'pointer', font: 'inherit',
  },
  note: { color: '#8b93a1', fontSize: 13 },
}
