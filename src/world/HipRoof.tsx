// 모임지붕 (#614): 네 비탈면이 가운데 용마루로 모이는 낮은 경사 지붕. 광장의 루프탑 없는 건물(WorldDecor)과 캠퍼스 건물(CampusHall)이 씀.
// 위에서 보기·미니맵에서 비탈면 넷과 용마루가 보여 지붕으로 읽힘(색만 칠한 판 하나라 어두운 네모로 보이던 것을 고침).
// 색은 건물 지붕 색을 조금 밝게 하고 기와 줄을 그림(tiledRoofMat). 모양은 roofLogic.hipRoof
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { tiledRoofMat } from './worldMaterials'
import { hipRoof } from './roofLogic'

// w·d: 지붕 바닥 크기(처마 포함), y: 지붕이 시작하는 높이, color: 건물 지붕 색
export function HipRoof({ w, d, y, color }: { w: number; d: number; y: number; color: string }) {
  const geometry = useMemo(() => {
    const { positions, uvs, colors } = hipRoof(w, d)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)) // 비탈면마다 밝기 (roofLogic.SHADE)
    g.computeVertexNormals() // 면마다 점을 따로 둬서 비탈마다 평평한 빛 (각이 보임)
    return g
  }, [w, d])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh position-y={y} geometry={geometry} material={tiledRoofMat(color)} />
}
