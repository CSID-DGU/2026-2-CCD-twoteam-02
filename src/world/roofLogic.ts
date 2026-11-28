// 루프탑이 없는 네모 건물의 지붕 (#614). React·three 와 무관한 순수 로직입니다. (Node 로 검사)
//
// 지붕을 색만 칠한 판 하나로 그려서, 위에서 보기·미니맵에서 무늬 없는 어두운 네모(밤에는 까만 네모)로 보였습니다.
// 낮은 모임지붕(네 면이 가운데 용마루로 모이는 지붕)을 얹어, 위에서 봐도 비탈면 넷과 용마루가 보여 지붕으로 읽히게 합니다.

export const ROOF_PITCH = (18 * Math.PI) / 180 // 비탈 기울기 (낮게 해 길에서 건물이 너무 커 보이지 않게)
export const ROOF_SIGN_LIFT = 0.35 // 지붕 위 간판(캠리 스퀘어)을 비탈에 가리지 않게 올리는 높이(m)

// 모임지붕 모양: 바닥 w×d (가운데가 원점, y=0 에서 시작), 꼭대기 높이 h.
// 긴 쪽(가로 w ≥ 세로 d 면 x 축)을 따라 용마루가 생기고, 앞뒤는 사다리꼴, 양옆은 세모입니다.
// 돌려주는 positions 는 삼각형마다 세 점(면마다 따로). uvs 는 위에서 본 자리(m)를, 기와 줄이 그 면의 처마와 나란하도록 면마다 돌려 씀.
// colors 는 면마다 밝기(SHADE): 해 방향과 상관없이 비탈면끼리 밝기가 달라 위에서 봐도 지붕 모양(용마루·모서리)이 읽힘
export const SHADE = { front: 1, right: 0.82, left: 0.74, back: 0.64 }
export function hipRoof(w: number, d: number, pitch = ROOF_PITCH): { positions: number[]; uvs: number[]; colors: number[]; height: number } {
  const swap = d > w // 세로가 더 길면 x·z 를 바꿔 계산
  const L = Math.max(w, d) // 용마루 방향 길이
  const S = Math.min(w, d)
  const h = (S / 2) * Math.tan(pitch)
  const r = (L - S) / 2 // 용마루 반 길이
  type P = [number, number, number]
  // [삼각형, 면 이름]. 면 이름은 바꾸기(swap) 전 기준이라 아래에서 돌림
  const tris: [P[], 'front' | 'back' | 'right' | 'left'][] = [
    // 앞 비탈(+z): 사다리꼴 = 세모 둘
    [[[-L / 2, 0, S / 2], [L / 2, 0, S / 2], [r, h, 0]], 'front'],
    [[[-L / 2, 0, S / 2], [r, h, 0], [-r, h, 0]], 'front'],
    // 뒤 비탈(-z)
    [[[L / 2, 0, -S / 2], [-L / 2, 0, -S / 2], [-r, h, 0]], 'back'],
    [[[L / 2, 0, -S / 2], [-r, h, 0], [r, h, 0]], 'back'],
    // 오른쪽(+x) 세모, 왼쪽(-x) 세모
    [[[L / 2, 0, S / 2], [L / 2, 0, -S / 2], [r, h, 0]], 'right'],
    [[[-L / 2, 0, -S / 2], [-L / 2, 0, S / 2], [-r, h, 0]], 'left'],
  ]
  // x·z 를 바꿔 계산했으면 면 이름도 돌림 (앞 +z ↔ 오른쪽 +x)
  const turn = { front: 'right', right: 'front', back: 'left', left: 'back' } as const
  const positions: number[] = []
  const uvs: number[] = []
  const colors: number[] = []
  for (const [t, face] of tris) {
    const side = face === 'right' || face === 'left' // 계산 기준 양옆 세모: 기와 줄을 이 면 처마(x 가 일정한 선)와 나란하게
    const shade = SHADE[swap ? turn[face] : face]
    for (const [x, y, z] of t) {
      const [px, pz] = swap ? [z, x] : [x, z] // 바꿔 계산했으면 되돌림 (면이 뒤집히는 것은 아래에서 맞춤)
      positions.push(px, y, pz)
      uvs.push(...(side ? [z, x] : [x, z])) // 줄은 v 가 일정한 선이라, 양옆 세모는 x 를 v 로
      colors.push(shade, shade, shade)
    }
  }
  // x·z 를 바꾸면 면이 뒤집히므로 삼각형마다 두 점의 순서를 바꿔 바깥(위)을 보게 함
  if (swap)
    for (let i = 0; i < positions.length; i += 9) {
      for (let k = 0; k < 3; k++) [positions[i + 3 + k], positions[i + 6 + k]] = [positions[i + 6 + k], positions[i + 3 + k]]
      const u = (i / 9) * 6
      ;[uvs[u + 2], uvs[u + 4]] = [uvs[u + 4], uvs[u + 2]]
      ;[uvs[u + 3], uvs[u + 5]] = [uvs[u + 5], uvs[u + 3]]
    }
  return { positions, uvs, colors, height: h }
}
