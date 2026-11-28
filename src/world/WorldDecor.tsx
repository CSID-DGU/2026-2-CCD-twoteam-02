// 광장 월드를 그리는 부품 (#315): 땅·길, 건물 바깥, 나무, 벤치, 가로등, 울타리. (분수는 Fountain.tsx)
//
// 모두 상자·원기둥·원뿔·구로 코드에서 그립니다(외부 모델 없음). 배치 값은 world.json 과 worldLogic.ts 에서 받습니다.
// 성능: 그림자는 끄고, 같은 모양이 여럿인 나무·벤치·가로등은 drei 의 Instances 로 그립니다.
//   Instances(인스턴싱): 같은 모양을 위치만 바꿔 한 번의 그리기 명령으로 여러 개 그리는 방법. 나무 40그루도 그리기 횟수는 몇 번뿐입니다.
// 색·재질은 worldMaterials.ts 에서 한 번 만들어 같이 씁니다. (밤에 가로등·창문이 빛나는 것도 거기서, #316)
import { useMemo } from 'react'
import type * as THREE from 'three'
import { Instance, Instances } from '@react-three/drei'
import { LABEL_PX, labelTexture } from '../space/labelTexture'
import { BENCH, ROOF_T, STORY_H, facingAngle, fenceSegments, gravelStrips, roofFloorOf, rotate, storiesOf } from './worldLogic'
import type { PlacedBuilding, PlazaLayout, Point } from './worldLogic'
import { MAT, applyGroundTextures, applyLawnTextures, brickWallMat, colorMat, lawnMat, litWindowMat, roofMat } from './worldMaterials'
import { HipRoof } from './HipRoof'
import { TILE, tiledPlane } from './worldTextures'
import { Facade } from './Facades'
import { mirrorGlassMat } from './mirrorGlass'
import { RoofDeck } from './RoofDeck'
import { LibraryDrum } from './LibraryDrum'
import { CampusHall } from './CampusHall'

// 크기·높이 (m)
const BUILDING_H = STORY_H // 건물 한 층 벽 높이 (실내 천장보다 높게). 여러 층 건물은 층수만큼 쌓습니다
const FLOOR_BAND = { t: 0.18, out: 0.08 } // 층 사이 띠 (지붕 색): 두께, 벽 밖으로 나온 길이
const ROOF = { t: ROOF_T, overhang: 0.3 } // 지붕 판 두께, 벽 밖으로 나온 길이
const DOOR_H = 2.2 // 입구 문 높이 (지점 출입문과 같음)
const SIGN = { width: 2.4, y: 2.85 } // 입구 위 간판
const WINDOW = { w: 2, h: 1.2, y: 1.7 } // 창문 판
const FENCE_H = 0.8
const LAYER = { plaza: 0.01, gravel: 0.014, path: 0.02 } // 땅 위로 띄우는 높이 (겹친 판이 깜빡이지 않게)
const TREE = { trunkR: 0.18, trunkH: 1.6, lowR: 1.4, lowH: 2, topR: 1.0, topH: 1.6 }
const BENCH_SHAPE = { seatY: 0.45, seatT: 0.08, backH: 0.5, backT: 0.08, legT: 0.08 }
const LAMP = { postR: 0.07, postH: 3, headR: 0.22 }

// ── 땅 ──────────────────────────────────────────────────────────────

// 잔디(월드 전체) + 가운데 바닥 + 길
// 가운데 바닥: 캠리단길(광장)은 울퉁불퉁한 돌 포장, 길은 벽돌, 둘레와 골목 양옆은 자갈 띠 (무늬는 worldTextures)
//             캠퍼스(ground 'lawn')는 잘 깎은 잔디 쿼드(밝고 어두운 줄무늬)와 예전 돌길 그대로
const LAWN = { stripe: 2, light: '#8fca72', dark: '#7dbb63' } // 줄 폭(m), 두 잔디 색
export function Ground({ plaza, buildings }: { plaza: PlazaLayout; buildings: PlacedBuilding[] }) {
  const lawn = plaza.ground === 'lawn'
  const stripes = lawn ? Math.ceil(plaza.plaza.w / LAWN.stripe) : 0
  useMemo(() => (lawn ? applyLawnTextures() : applyGroundTextures()), [lawn]) // 처음 한 번 무늬를 재질에 붙임 (캠퍼스는 잔디 결·콘크리트)
  const gravel = useMemo(() => gravelStrips(plaza, buildings.map((b) => b.rect)), [plaza, buildings])
  return (
    <group>
      {lawn ? (
        <mesh rotation-x={-Math.PI / 2} material={MAT.grass} geometry={tiledPlane(plaza.size.w, plaza.size.d, TILE.grass)} />
      ) : (
        <mesh rotation-x={-Math.PI / 2} material={MAT.meadow} geometry={tiledPlane(plaza.size.w, plaza.size.d, TILE.grass)} />
      )}
      {lawn ? (
        // 축구장 가운데에 맞춘 잔디 줄무늬. 가로 축구장이면 줄무늬도 같이 돌림
        <group position={[plaza.pitch?.x ?? 0, 0, plaza.pitch?.z ?? 0]} rotation-y={plaza.pitch?.across ? Math.PI / 2 : 0}>
          {Array.from({ length: stripes }, (_, i) => {
            const w = Math.min(LAWN.stripe, plaza.plaza.w - i * LAWN.stripe)
            return <mesh key={i} rotation-x={-Math.PI / 2} position={[-plaza.plaza.w / 2 + i * LAWN.stripe + w / 2, LAYER.plaza, 0]} material={lawnMat(i % 2 ? LAWN.dark : LAWN.light)} geometry={tiledPlane(w, plaza.plaza.d, TILE.grass)} />
          })}
        </group>
      ) : (
        <mesh rotation-x={-Math.PI / 2} position-y={LAYER.plaza} material={MAT.plaza} geometry={tiledPlane(plaza.plaza.w, plaza.plaza.d, TILE.cobble)} />
      )}
      {gravel.map((g, i) => (
        <mesh key={`g${i}`} rotation-x={-Math.PI / 2} position={[g.x, LAYER.gravel + (i % 2) * 0.001, g.z]} material={MAT.gravel} geometry={tiledPlane(g.w, g.d, TILE.gravel)} />
      ))}
      {plaza.paths.map((p, i) =>
        lawn ? (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[p.x, LAYER.path, p.z]} material={MAT.path} geometry={tiledPlane(p.w, p.d, TILE.concrete)} />
        ) : (
          <mesh key={i} rotation-x={-Math.PI / 2} position={[p.x, LAYER.path, p.z]} material={MAT.brick} geometry={tiledPlane(p.w, p.d, TILE.brick)} />
        ),
      )}
    </group>
  )
}

// 가장자리 낮은 울타리 (부딪힘은 worldLogic 의 plazaObstacles 가 같은 자리로 만듦).
// 정문이 붙은 쪽은 문 폭만큼 비워 그려, 문 너머로 이어지는 길이 보이게 합니다(fenceSegments).
export function Fence({ plaza }: { plaza: PlazaLayout }) {
  const boxes = useMemo(() => fenceSegments(plaza), [plaza])
  return (
    <group>
      {boxes.map((b, i) => (
        <mesh key={i} position={[b.x, FENCE_H / 2, b.z]} material={MAT.fence}>
          <boxGeometry args={[b.w, FENCE_H, b.d]} />
        </mesh>
      ))}
    </group>
  )
}

// ── 분수 ──  캠리단길 3단 분수는 Fountain.tsx

// ── 건물 ────────────────────────────────────────────────────────────

// 건물 바깥: 벽 상자 + 지붕 판 + 창문 + 입구 문 + 간판. (겉모습 크기는 world.json, 회의실 별관은 두지 않음)
// 건물 가운데에 입구 방향만큼 돌린 무리(group)를 두고, 그 안에서는 실내와 같은 좌표(입구가 +Z 쪽)로 그립니다.
// open: 열린 지점인지(아니면 회색 문), near: 입구 앞에 서 있는지(주황 문)
// 여러 층 건물(b.floors)은 층마다 벽 높이만큼 쌓고, 위층은 창 색을 그 지점 분위기로, 앞면 가운데에 "2F 이름" 간판을 답니다.
// glass: 원통 도서관 유리에 비출 실제 실내 (ShopInteriors). 광장 가게 창·위층 앞 창은 밖에서 안이 안 보이는 반사 유리(mirrorGlass)
// 지붕 위 루프탑 층(roof, 이끼 루프탑)은 벽을 쌓지 않고 지붕 위에 루프탑을 그대로 올립니다(RoofDeck). deck 이 false 면 안 그림
// (루프탑 안에서 바깥을 그릴 때: 루프탑 자체는 지점 화면이 그리므로 겹치지 않게)
type BuildingProps = { b: PlacedBuilding; open: boolean; near: boolean; glass?: THREE.Material; deck?: boolean }
// 모양이 원통(shape 'drum', 캠퍼스 도서관)이면 LibraryDrum, 아니면 네모 건물. 카페 창·루프탑에서 바깥을 그릴 때도 같은 모양이 되도록 여기서 나눔
export function Building(props: BuildingProps) {
  if (props.b.spec.shape === 'hall') return <CampusHall b={props.b} open={props.open} near={props.near} />
  return props.b.spec.shape === 'drum' ? <LibraryDrum b={props.b} open={props.open} near={props.near} glass={props.glass} /> : <BoxBuilding {...props} />
}

function BoxBuilding({ b, open, near, deck = true }: BuildingProps) {
  const sideways = b.spec.facing === 'east' || b.spec.facing === 'west'
  const w = sideways ? b.rect.d : b.rect.w // 실내 기준 가로·세로
  const d = sideways ? b.rect.w : b.rect.d
  const doorX = rotate(b.door.x - b.spec.x, b.door.z - b.spec.z, -b.angle).x // 실내 기준 입구 x
  const doorW = sideways ? b.door.d : b.door.w
  const stories = useMemo(() => storiesOf(b), [b]) // 벽을 쌓은 층 (루프탑 빼고)
  const roofFloor = roofFloorOf(b)
  const height0 = BUILDING_H * stories.length
  const wall = b.spec.wallTexture === 'brick' ? brickWallMat(b.spec.wall, Math.max(w, d), height0) : colorMat(b.spec.wall)
  const roof = roofMat(b.spec.roof) // 지붕 전용 재질 (눈이 쌓이면 하얗게, #329)
  const multi = stories.length > 1
  const facade = b.spec.facade // 캠리단길 파사드 (없으면 예전 앞면)
  const height = BUILDING_H * stories.length
  const signBg = open ? '#14532d' : '#374151'
  const sign = useMemo(() => labelTexture(multi ? `1F ${b.name}` : b.name, signBg), [b.name, multi, signBg])
  const floorSigns = useMemo(() => stories.slice(1).map((f) => labelTexture(`${f.level}F ${f.name}`, signBg)), [stories, signBg])
  const doorMat = near ? MAT.near : open ? MAT.doorOpen : MAT.doorSoon
  // 창문 자리: [x, z, 돌림] (실내 기준). 앞면은 입구 양옆, 옆면·뒷면은 둘씩
  const windows: [number, number, number][] = [
    [-w / 4 - 1, d / 2, 0],
    [w / 4 + 1, d / 2, 0],
    [-w / 4, -d / 2, Math.PI],
    [w / 4, -d / 2, Math.PI],
    [w / 2, -d / 4, Math.PI / 2],
    [w / 2, d / 4, Math.PI / 2],
    [-w / 2, -d / 4, -Math.PI / 2],
    [-w / 2, d / 4, -Math.PI / 2],
  ]
  const OUT = 0.01 // 벽면에서 띄우는 거리
  return (
    <group>
      <group position={[b.spec.x, 0, b.spec.z]} rotation-y={b.angle}>
        <mesh position-y={height / 2} material={wall}>
          <boxGeometry args={[w, height, d]} />
        </mesh>
        <mesh position-y={height + ROOF.t / 2} material={roof}>
          <boxGeometry args={[w + ROOF.overhang * 2, ROOF.t, d + ROOF.overhang * 2]} />
        </mesh>
        {/* 루프탑이 없는 건물: 낮은 모임지붕 (위에서 보기·미니맵에서 무늬 없는 어두운 네모로 보이지 않게, #614) */}
        {!roofFloor && <HipRoof w={w + ROOF.overhang * 2} d={d + ROOF.overhang * 2} y={height + ROOF.t} color={b.spec.roof} />}
        {stories.map((f, level) =>
          windows.map(([x, z, rot], i) =>
            facade && i < 2 && (level === 0 || facade === 'classic' || facade === 'garden') ? null : ( // 파사드가 있으면 1층 앞 창은 파사드가 그림 (별다방은 2층 띠 창도, 캠리 스퀘어는 층마다 앞면)
            <mesh
              key={`${level}-${i}`}
              position={[x + Math.sin(rot) * OUT, WINDOW.y + level * BUILDING_H, z + Math.cos(rot) * OUT]}
              rotation-y={rot}
              material={facade && level > 0 && i < 2 ? mirrorGlassMat() : f.window ? (facade ? litWindowMat(f.window) : colorMat(f.window)) : MAT.window}
            >
              <planeGeometry args={[WINDOW.w, WINDOW.h]} />
            </mesh>
          )),
        )}
        {facade && (
          <Facade style={facade} w={w} d={d} floorH={BUILDING_H} floors={stories.length} doorX={doorX} doorW={doorW} doorH={DOOR_H} name={b.name} floorSlugs={stories.map((f) => f.slug)} open={open} near={near} />
        )}
        {/* 층 사이 띠와 위층 간판 (파사드가 있으면 위층 간판도 파사드가 그림) */}
        {stories.slice(1).map((f, i) => (
          <group key={f.slug} position-y={(i + 1) * BUILDING_H}>
            <mesh material={roof}>
              <boxGeometry args={[w + FLOOR_BAND.out * 2, FLOOR_BAND.t, d + FLOOR_BAND.out * 2]} />
            </mesh>
            {!facade && (
              <mesh position={[doorX, WINDOW.y, d / 2 + OUT]}>
                <planeGeometry args={[SIGN.width, (SIGN.width * LABEL_PX.h) / LABEL_PX.w]} />
                <meshBasicMaterial map={floorSigns[i]} transparent />
              </mesh>
            )}
          </group>
        ))}
        {/* 지붕 위 루프탑: 지붕 판 위에 루프탑 지점을 그대로 (지점 좌표 = 지붕 좌표) */}
        {deck && roofFloor && (
          <group position-y={height + ROOF.t}>
            <RoofDeck slug={roofFloor.slug} />
          </group>
        )}
        {/* 입구 문·간판: 벽 밖으로 조금 나오게 (파사드가 있으면 파사드가 그림) */}
        {!facade && (
          <>
            <mesh position={[doorX, DOOR_H / 2, d / 2 + 0.08]} material={doorMat}>
              <boxGeometry args={[doorW, DOOR_H, 0.16]} />
            </mesh>
            <mesh position={[doorX, SIGN.y, d / 2 + OUT]}>
              <planeGeometry args={[SIGN.width, (SIGN.width * LABEL_PX.h) / LABEL_PX.w]} />
              <meshBasicMaterial map={sign} transparent />
            </mesh>
          </>
        )}
      </group>
    </group>
  )
}

// ── 같은 모양 여럿 (인스턴싱) ─────────────────────────────────────────

// 나무: 줄기 원기둥 + 잎 원뿔 두 단
export function Trees({ trees }: { trees: Point[] }) {
  const t = TREE
  const n = trees.length
  return (
    <group>
      <Instances limit={n} material={MAT.trunk}>
        <cylinderGeometry args={[t.trunkR, t.trunkR * 1.2, t.trunkH, 8]} />
        {trees.map((p, i) => (
          <Instance key={i} position={[p.x, t.trunkH / 2, p.z]} />
        ))}
      </Instances>
      <Instances limit={n} material={MAT.leaves}>
        <coneGeometry args={[t.lowR, t.lowH, 8]} />
        {trees.map((p, i) => (
          <Instance key={i} position={[p.x, t.trunkH + t.lowH / 2 - 0.4, p.z]} />
        ))}
      </Instances>
      <Instances limit={n} material={MAT.leavesTop}>
        <coneGeometry args={[t.topR, t.topH, 8]} />
        {trees.map((p, i) => (
          <Instance key={i} position={[p.x, t.trunkH + t.lowH + t.topH / 2 - 0.9, p.z]} />
        ))}
      </Instances>
    </group>
  )
}

// 벤치: 앉는 판 + 등받이(앉은 사람 뒤쪽) + 다리 둘. facing 은 앉은 사람이 보는 쪽
export function Benches({ benches }: { benches: PlazaLayout['benches'] }) {
  const s = BENCH_SHAPE
  const placed = benches.map((b) => {
    const angle = facingAngle(b.facing)
    const at = (lx: number, lz: number) => {
      const r = rotate(lx, lz, angle)
      return [b.x + r.x, b.z + r.z] as const
    }
    return { angle, back: at(0, -BENCH.d / 2 + s.backT / 2), legs: [at(-BENCH.w / 2 + 0.15, 0), at(BENCH.w / 2 - 0.15, 0)] }
  })
  const n = benches.length
  return (
    <group>
      <Instances limit={n} material={MAT.wood}>
        <boxGeometry args={[BENCH.w, s.seatT, BENCH.d]} />
        {benches.map((b, i) => (
          <Instance key={i} position={[b.x, s.seatY, b.z]} rotation-y={placed[i].angle} />
        ))}
      </Instances>
      <Instances limit={n} material={MAT.wood}>
        <boxGeometry args={[BENCH.w, s.backH, s.backT]} />
        {placed.map((p, i) => (
          <Instance key={i} position={[p.back[0], s.seatY + s.backH / 2, p.back[1]]} rotation-y={p.angle} />
        ))}
      </Instances>
      <Instances limit={n * 2} material={MAT.iron}>
        <boxGeometry args={[s.legT, s.seatY, BENCH.d]} />
        {placed.flatMap((p, i) =>
          p.legs.map(([x, z], j) => <Instance key={`${i}-${j}`} position={[x, s.seatY / 2, z]} rotation-y={p.angle} />),
        )}
      </Instances>
    </group>
  )
}

// 가로등: 기둥 + 등. 밤에 켜지는 빛은 #316 에서 붙입니다.
export function Lamps({ lamps }: { lamps: Point[] }) {
  const l = LAMP
  const n = lamps.length
  return (
    <group>
      <Instances limit={n} material={MAT.iron}>
        <cylinderGeometry args={[l.postR, l.postR * 1.3, l.postH, 8]} />
        {lamps.map((p, i) => (
          <Instance key={i} position={[p.x, l.postH / 2, p.z]} />
        ))}
      </Instances>
      <Instances limit={n} material={MAT.lampGlow}>
        <sphereGeometry args={[l.headR, 12, 8]} />
        {lamps.map((p, i) => (
          <Instance key={i} position={[p.x, l.postH + l.headR * 0.6, p.z]} />
        ))}
      </Instances>
    </group>
  )
}

