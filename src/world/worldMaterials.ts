// 광장 월드의 색과 재질 (#315, #316). 화면 부품(WorldDecor)과 하늘(WorldSky)이 같이 씁니다.
//
// 재질은 여기서 한 번 만들어 같이 씁니다. (컴포넌트마다 새로 만들면 같은 색이라도 재질이 따로 생김)
// 밤에는 가로등 등과 창문이 빛납니다. 빛나는 정도는 WorldSky 가 매 프레임 setNightGlow 로 바꿉니다.
// (.tsx 에서 컴포넌트가 아닌 것을 내보내면 개발 서버의 빠른 새로고침이 깨져서 따로 둔 파일입니다)
import * as THREE from 'three'
import { groundTextures } from './worldTextures'

// 색
export const COLOR = {
  grass: '#7cb36b',
  plaza: '#d9cdb8',
  path: '#cfc2aa',
  brick: '#cf9474', // 캠리단길 벽돌 길 (무늬 그림의 색조)
  gravel: '#cfc6b6', // 캠리단길 자갈 띠
  meadow: '#a9d878', // 캠리단길 잔디 (무늬 그림의 색조)
  stone: '#b9b2a6',
  water: '#5fb3d9',
  waterLight: '#8ccfeb',
  trunk: '#7a5534',
  leaves: '#3f8f4a',
  leavesTop: '#4fa65a',
  wood: '#a0784d',
  iron: '#3a3f47',
  lampGlow: '#fff6d5',
  bulb: '#ffd58a',
  window: '#2b3a4a',
  fence: '#9a7b55',
  // 입구 문: 지금 로비 문과 같은 색
  doorOpen: '#4ade80',
  doorSoon: '#6b7280',
  near: '#f59e0b',
}

// 밤 빛남 (#316): 가로등 등은 낮에도 살짝, 밤에 밝게. 창문은 밤에만 따뜻한 노란빛
// bulb: 캠리단길 전구 줄 (가로등보다 노란 전구색)
const GLOW = { lampDay: 0.3, lampNight: 1.6, window: 0.9, windowColor: '#ffcf7a', bulbDay: 0.2, bulbNight: 2.2 }

// 재질 (모듈에서 한 번)
const mat = (color: string, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, ...extra })
export const MAT = {
  grass: mat(COLOR.grass),
  plaza: mat(COLOR.plaza),
  path: mat(COLOR.path),
  brick: mat(COLOR.brick),
  gravel: mat(COLOR.gravel),
  meadow: mat(COLOR.meadow),
  stone: mat(COLOR.stone),
  water: mat(COLOR.water),
  trunk: mat(COLOR.trunk),
  leaves: mat(COLOR.leaves),
  leavesTop: mat(COLOR.leavesTop),
  wood: mat(COLOR.wood),
  iron: mat(COLOR.iron),
  lampGlow: mat(COLOR.lampGlow, { emissive: COLOR.lampGlow, emissiveIntensity: GLOW.lampDay }),
  bulb: mat(COLOR.bulb, { emissive: COLOR.bulb, emissiveIntensity: GLOW.bulbDay }),
  window: mat(COLOR.window, { emissive: GLOW.windowColor, emissiveIntensity: 0 }),
  fence: mat(COLOR.fence),
  doorOpen: mat(COLOR.doorOpen),
  doorSoon: mat(COLOR.doorSoon),
  near: mat(COLOR.near),
}
// 밤 빛남을 바꿉니다 (glow 0 낮 ~ 1 밤). 가로등·창문 재질은 모든 가로등·건물이 같이 쓰므로 한 번 바꾸면 전부 바뀝니다.
// 매 프레임 불려도 값이 그대로면 재질을 건드리지 않습니다.
let lastGlow = -1
// 셰이더가 같이 읽는 밤 값 (캠퍼스 유리, hallGlass)
export const NIGHT_UNIFORM = { value: 0 }
export function setNightGlow(glow: number) {
  if (glow === lastGlow) return
  lastGlow = glow
  NIGHT_UNIFORM.value = Math.max(0, glow)
  MAT.lampGlow.emissiveIntensity = GLOW.lampDay + (GLOW.lampNight - GLOW.lampDay) * glow
  MAT.window.emissiveIntensity = GLOW.window * glow
  for (const m of shopWindows.values()) m.emissiveIntensity = SHOP_GLOW.day + (SHOP_GLOW.night - SHOP_GLOW.day) * glow
  for (const m of litWindows.values()) m.emissiveIntensity = GLOW.window * glow
  MAT.bulb.emissiveIntensity = GLOW.bulbDay + (GLOW.bulbNight - GLOW.bulbDay) * glow
}
// 지금 밤 빛남 (0 낮 ~ 1 밤). 캠리단길 밤 채움광이 매 프레임 읽습니다
export const nightGlow = () => Math.max(0, lastGlow)

// 캠리단길 위층 창: 층마다 다른 유리 색 그대로, 밤에는 다른 창처럼 따뜻한 불빛 (colorMat 창은 밤에도 꺼져 보임)
const litWindows = new Map<string, THREE.MeshStandardMaterial>()
export function litWindowMat(color: string) {
  let m = litWindows.get(color)
  if (!m) {
    m = mat(color, { emissive: GLOW.windowColor, emissiveIntensity: GLOW.window * Math.max(0, lastGlow) })
    litWindows.set(color, m)
  }
  return m
}

// 캠리단길 가게 창: 실내 그림(facadeTextures.interiorTexture)을 붙이고, 같은 그림으로 빛나게 함
// 낮에는 살짝(유리 너머가 보이게), 밤에는 실내 불빛처럼 밝게. 그림마다 한 번만 만듭니다
const SHOP_GLOW = { day: 0.25, night: 1.1 }
const shopWindows = new Map<THREE.Texture, THREE.MeshStandardMaterial>()
export function shopWindowMat(interior: THREE.Texture) {
  let m = shopWindows.get(interior)
  if (!m) {
    m = mat('#ffffff', { map: interior, emissive: '#ffffff', emissiveMap: interior, roughness: 0.25, metalness: 0.1 })
    m.emissiveIntensity = SHOP_GLOW.day + (SHOP_GLOW.night - SHOP_GLOW.day) * Math.max(0, lastGlow)
    shopWindows.set(interior, m)
  }
  return m
}

// 차양·간판처럼 그림을 붙인 판 (그림마다 한 번). 투명 부분이 있으면 잘라 냄
const pictureMats = new Map<THREE.Texture, THREE.MeshStandardMaterial>()
export function pictureMat(t: THREE.Texture) {
  let m = pictureMats.get(t)
  if (!m) {
    m = mat('#ffffff', { map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide })
    pictureMats.set(t, m)
  }
  return m
}

// 건물마다 다른 벽·지붕 색은 색별로 한 번만 만듭니다.
const colorMats = new Map<string, THREE.MeshStandardMaterial>()
export function colorMat(color: string) {
  let m = colorMats.get(color)
  if (!m) {
    m = mat(color)
    colorMats.set(color, m)
  }
  return m
}

// ── 눈 쌓임 (#329) ──────────────────────────────────────────────────
// 실제 서울 적설(Open-Meteo snow_depth)로 정한 쌓인 정도(0~1)만큼 공용 재질의 색을 눈 색 쪽으로 섞습니다.
// 새 물체를 더하지 않고 색만 바꾸므로 가볍습니다. 재질을 여러 물체가 같이 쓰므로 한 번 바꾸면 광장·캠퍼스가 전부 바뀝니다.
//   잔디·캠퍼스 줄무늬 잔디·지붕·나무 위쪽 100%, 나무 아래쪽 50%, 광장 돌바닥·길 50%(밟힌 느낌, 길이 구분되게)
//   벤치·울타리·가로등·벽은 그대로
// 지붕과 줄무늬 잔디는 같은 색의 다른 부분(벽 등)까지 하얘지지 않게 전용 재질(roofMat·lawnMat)을 씁니다.
const SNOW_COLOR = new THREE.Color('#f2f5f9')
const SNOW_PART = { full: 1, half: 0.5 } // 재질마다 덮이는 정도 (쌓인 정도에 곱함)
const COVER_STEP = 100 // 쌓인 정도를 1/100 단위로 바꿈 (매 프레임 색을 다시 칠하지 않게)
type Snowy = { mat: THREE.MeshStandardMaterial; base: THREE.Color; part: number }
const snowy: Snowy[] = []
let lastCover = 0
const addSnowy = (m: THREE.MeshStandardMaterial, part: number) => {
  const s = { mat: m, base: m.color.clone(), part }
  snowy.push(s)
  m.color.copy(s.base).lerp(SNOW_COLOR, lastCover * part) // 이미 쌓여 있으면 새로 만든 재질도 맞춰 칠함
  return m
}
addSnowy(MAT.grass, SNOW_PART.full)
addSnowy(MAT.leavesTop, SNOW_PART.full)
addSnowy(MAT.leaves, SNOW_PART.half)
addSnowy(MAT.plaza, SNOW_PART.half)
addSnowy(MAT.path, SNOW_PART.half)
addSnowy(MAT.brick, SNOW_PART.half)
addSnowy(MAT.gravel, SNOW_PART.full)
addSnowy(MAT.meadow, SNOW_PART.full)

// 지붕 전용 재질 (색별로 한 번만). 눈이 오면 다 덮임
const roofMats = new Map<string, THREE.MeshStandardMaterial>()
export function roofMat(color: string) {
  let m = roofMats.get(color)
  if (!m) {
    m = addSnowy(mat(color), SNOW_PART.full)
    roofMats.set(color, m)
  }
  return m
}

// 기와 결 지붕 (#614, 루프탑 없는 네모 건물의 모임지붕): 건물 지붕 색을 조금 밝게 하고, 처마와 나란한 줄(기와 줄)을 그림.
// 위에서 볼 때 지붕으로 읽히게 하려는 것. uv 는 위에서 본 자리(m)라 TILE_ROWS 로 1m 당 줄 수를 정함. 눈이 오면 다 덮임
const TILE_ROWS = 2 // 1m 에 기와 줄 수
const LIGHTEN = 0.3 // 지붕 색을 흰색 쪽으로 이만큼 (어두운 지붕도 밤에 까만 네모로 보이지 않게)
let tileTexture: THREE.CanvasTexture | null = null
const tiledRoofs = new Map<string, THREE.MeshStandardMaterial>()
export function tiledRoofMat(color: string) {
  let m = tiledRoofs.get(color)
  if (!m) {
    if (!tileTexture) {
      const c = document.createElement('canvas')
      c.width = c.height = 32
      const g = c.getContext('2d')!
      g.fillStyle = '#ffffff'
      g.fillRect(0, 0, 32, 32)
      g.fillStyle = '#c8c8c8' // 줄 그림자 (지붕 색에 곱해짐)
      g.fillRect(0, 27, 32, 5)
      g.fillStyle = '#e2e2e2'
      g.fillRect(15, 0, 2, 26) // 기와 이음매
      tileTexture = new THREE.CanvasTexture(c)
      tileTexture.wrapS = tileTexture.wrapT = THREE.RepeatWrapping
      tileTexture.repeat.set(TILE_ROWS / 1.5, TILE_ROWS)
      tileTexture.colorSpace = THREE.SRGBColorSpace
    }
    const lit = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), LIGHTEN)
    m = addSnowy(mat(`#${lit.getHexString()}`, { map: tileTexture, roughness: 0.9, vertexColors: true }), SNOW_PART.full) // vertexColors: 비탈면마다 밝기
    tiledRoofs.set(color, m)
  }
  return m
}

// 무늬 있는 지붕 (원통 도서관): 콘크리트 결. 위 면 UV 가 원판 전체 0~1 이라 ROOF_TILES 번 반복. 눈이 오면 다 덮임
const ROOF_TILES = 4
const texturedRoofs = new Map<string, THREE.MeshStandardMaterial>()
export function texturedRoofMat(color: string) {
  let m = texturedRoofs.get(color)
  if (!m) {
    const t = groundTextures().concrete
    const map = t.map.clone()
    const bump = t.bump.clone()
    for (const x of [map, bump]) {
      x.repeat.set(ROOF_TILES, ROOF_TILES)
      x.needsUpdate = true
    }
    m = addSnowy(mat(color, { map, bumpMap: bump, bumpScale: BUMP, roughness: 0.95 }), SNOW_PART.full)
    texturedRoofs.set(color, m)
  }
  return m
}

// 줄무늬 잔디 전용 재질 (색별로 한 번만). 눈이 오면 다 덮임
const lawnMats = new Map<string, THREE.MeshStandardMaterial>()
export function lawnMat(color: string) {
  let m = lawnMats.get(color)
  if (!m) {
    m = addSnowy(mat(color), SNOW_PART.full)
    if (lawnTextured) withPair(m, groundTextures().grass)
    lawnMats.set(color, m)
  }
  return m
}

// 무늬(색·요철 한 쌍)를 재질에 붙임
function withPair(m: THREE.MeshStandardMaterial, pair: { map: THREE.Texture; bump: THREE.Texture }) {
  m.map = pair.map
  m.bumpMap = pair.bump
  m.bumpScale = BUMP
  m.needsUpdate = true
}

// 캠퍼스(잔디 쿼드) 바닥 무늬: 잔디·축구장 줄무늬에 잔디 결, 길에 콘크리트. 처음 그릴 때 한 번만
let lawnTextured = false
export function applyLawnTextures() {
  if (lawnTextured) return
  lawnTextured = true
  const t = groundTextures()
  withPair(MAT.grass, t.grass)
  withPair(MAT.path, t.concrete)
  for (const m of lawnMats.values()) withPair(m, t.grass)
}

// 무늬 벽 (건물·장식 가게): 벽 색 + 무늬(벽돌·회벽·나무 판자). 상자 면마다 그림 한 장이 늘어나므로
// 크기(w·h m)에 맞춰 반복 수를 정함. 무늬 그림은 같이 쓰고 반복 수만 다른 복사본
export type WallTexture = 'brick' | 'stucco' | 'planks'
const WALL_TILE: Record<WallTexture, number> = { brick: 2, stucco: 3, planks: 2.4 } // 그림 한 장이 덮는 벽 크기(m)
const WALL_BUMP: Record<WallTexture, number> = { brick: 0.8, stucco: 0.4, planks: 0.6 }
const texturedWalls = new Map<string, THREE.MeshStandardMaterial>()
export function wallMat(kind: WallTexture, color: string, w: number, h: number) {
  const key = `${kind}|${color}|${w.toFixed(2)}|${h.toFixed(2)}`
  let m = texturedWalls.get(key)
  if (!m) {
    const t = groundTextures()[kind]
    const map = t.map.clone()
    const bump = t.bump.clone()
    for (const x of [map, bump]) {
      x.wrapS = x.wrapT = THREE.RepeatWrapping
      x.repeat.set(w / WALL_TILE[kind], h / WALL_TILE[kind])
      x.needsUpdate = true
    }
    m = mat(color, { map, bumpMap: bump, bumpScale: WALL_BUMP[kind] })
    texturedWalls.set(key, m)
  }
  return m
}
export const brickWallMat = (color: string, w: number, h: number) => wallMat('brick', color, w, h)

// 쌓인 정도를 바꿉니다 (0 없음 ~ 1 다 덮임). WorldSky 가 매 프레임 불러도 1/100 단위로 바뀔 때만 다시 칠합니다.
export function setSnowCover(cover: number) {
  const c = Math.round(Math.min(1, Math.max(0, cover)) * COVER_STEP) / COVER_STEP
  if (c === lastCover) return
  lastCover = c
  for (const s of snowy) s.mat.color.copy(s.base).lerp(SNOW_COLOR, c * s.part)
}

// 캠리단길 바닥 무늬(돌·벽돌·자갈)를 재질에 붙입니다. 처음 그릴 때 한 번만 (캔버스는 브라우저에서만 만들 수 있어 모듈을 읽을 때가 아니라 그때)
const BUMP = 1.2 // 요철 세기
let textured = false
export function applyGroundTextures() {
  if (textured) return
  textured = true
  const t = groundTextures()
  for (const [m, pair] of [[MAT.plaza, t.cobble], [MAT.brick, t.brick], [MAT.gravel, t.gravel], [MAT.meadow, t.grass]] as const) {
    m.map = pair.map
    m.bumpMap = pair.bump
    m.bumpScale = BUMP
    m.needsUpdate = true
  }
}

// 캠리단길 풀·꽃 재질 (색별로 한 번만). 눈이 오면 하얘짐. 바람에 흔들리게 셰이더에 한 줄을 끼움(swayMaterial)
const plantMats = new Map<string, THREE.MeshStandardMaterial>()
export function plantMat(color: string, sway = true) {
  const key = `${color}|${sway}`
  let m = plantMats.get(key)
  if (!m) {
    m = addSnowy(mat(color, { side: THREE.DoubleSide, vertexColors: true }), SNOW_PART.half)
    if (sway) swayMaterial(m)
    plantMats.set(key, m)
  }
  return m
}

// 바람: 모든 풀·꽃이 같은 시간 값을 씀. WorldScene 의 Garden 이 매 장면 tickWind 로 늘림
const WIND = { value: 0 }
const SWAY = { amp: 0.09, speed: 1.6 } // 끝이 흔들리는 폭(m, 높이 1m 기준), 빠르기
export function tickWind(time: number) {
  WIND.value = time
}
// 모델 높이(y)가 클수록 많이, 자리(인스턴스 위치)마다 박자를 달리 흔듭니다. 뿌리(y=0)는 그대로
function swayMaterial(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = WIND
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 swayAt = instanceMatrix[3].xz;
        #else
          vec2 swayAt = vec2(0.0);
        #endif
        float swayK = max(position.y, 0.0);
        transformed.x += sin(uWind * ${SWAY.speed.toFixed(2)} + swayAt.x * 0.55 + swayAt.y * 0.35) * ${SWAY.amp.toFixed(3)} * swayK;
        transformed.z += cos(uWind * ${(SWAY.speed * 0.8).toFixed(2)} + swayAt.x * 0.3 + swayAt.y * 0.6) * ${(SWAY.amp * 0.6).toFixed(3)} * swayK;`,
      )
  }
}
