// 절전 모드 켜기·끄기 (#647). 이 브라우저에 기억해, 다음에 앉아 공부를 시작하면 바로 절전 모드로 엽니다.
//
// 절전 모드: 공부하는 동안 3D 화면을 그리지 않고 타이머·집중 상태만 보여 주며, 얼굴·팔 인식도 1초에 한 번으로 줄입니다.
// 컴퓨터가 뜨거워지는 것(#137)을 줄이려고 둡니다. FPS 표시 설정(menu/perfSetting)과 같은 방식으로 기억합니다.
import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'dooteum.powerSave'
const listeners = new Set<() => void>()

function load(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'on'
  } catch {
    return false
  }
}

let current = load()

export const getPowerSave = () => current

export function setPowerSave(on: boolean) {
  current = on
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
  } catch {
    // 기억하지 못해도 이번 접속에서는 바뀐 값을 씁니다.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const usePowerSave = () => useSyncExternalStore(subscribe, getPowerSave)
