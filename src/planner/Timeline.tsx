// 플래너 [일]의 타임라인: 예전 종이 시간표처럼 1시간이 한 줄, 가로로 10분 칸 6개. 5시(위) → 다음 날 4시(아래).
// 공부 기록(study_segments)으로만 칠해집니다(plannerLogic.gridCells).
//   공부 = 과목 색, 판정이 타이머를 멈춘 시간 = 칸 아래 빨간 줄, 내가 누른 중지 = 회색 줄. 모두 칸 안의 실제 시각 자리에 그림
//   공부가 이어진 동안은 공부 아니면 빨간 줄이라 빈틈이 없고, 1분 미만 조각은 앞뒤로 더 많은 쪽을 따라감 (plannerLogic.paintSpans)
//   칠해진 칸을 누르면 그 공부 한 번을 자세히 보는 화면(RunDetail)으로 (onOpen)
import { useEffect, useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import type { BandCell, BandRun } from '../study/bandLogic'
import { LIGHT_COLOR } from '../space/status'
import { DAY_START_HOUR, gridCells, runAtCell } from './plannerLogic'
import type { GridPiece } from './plannerLogic'

const ROW_PX = 22 // 1시간 줄 높이
const LINE_MIN_PX = 3 // 멈춤·중지 줄의 최소 길이

type Props = {
  cells: BandCell[] // 그날 공부 상태 구간 (bandLogic.toCells)
  runs: BandRun[]
  dayStart: number
  colorOf: (id: number | null) => string
  onOpen: (runStartedAt: number) => void
  height: number // 보이는 높이 (나머지는 스크롤)
  empty: string // 공부 기록이 없을 때 안내 (표 위에 한 줄)
}

const joined = (before: GridPiece | undefined, p: GridPiece) => before?.to === 1 && p.from === 0 && before.kind === p.kind

export function Timeline({ cells, runs, dayStart, colorOf, onOpen, height, empty }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const grid = useMemo(() => gridCells(cells, dayStart), [cells, dayStart])
  const first = grid.findIndex((g) => g.focusMs > 0 || g.stopMs > 0 || g.pausedMs > 0)
  // 처음 열 때: 첫 공부 한 시간 전, 공부가 없으면 9시 근처가 보이게 (날이 바뀔 때만 다시 맞춤)
  useEffect(() => {
    if (!box.current) return
    const row = first >= 0 ? Math.floor(first / 6) - 1 : 9 - DAY_START_HOUR
    box.current.scrollTop = Math.max(0, row * ROW_PX)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayStart])

  return (
    <div style={{ position: 'relative' }}>
      {/* 기록이 없다는 안내는 시간표 위에 겹쳐 띄움 (줄이 생겨 카드 높이가 바뀌지 않게) */}
      {runs.length === 0 && <p style={styles.empty}>{empty}</p>}
      <div style={styles.head}>
        <span />
        {[10, 20, 30, 40, 50, 60].map((n) => (
          <span key={n} style={styles.headCell}>{n}</span>
        ))}
      </div>
      <div ref={box} style={{ ...styles.box, height }}>
        <div style={styles.grid}>
          {Array.from({ length: 24 }, (_, row) => [
            <span key={`h${row}`} style={styles.hour}>{(DAY_START_HOUR + row) % 24}</span>,
            ...Array.from({ length: 6 }, (_, c) => {
              const i = row * 6 + c
              const g = grid[i]
              const before = c > 0 ? grid[i - 1].pieces.at(-1) : undefined // 앞 칸에서 끝까지 이어진 조각
              const run = g.focusMs > 0 || g.stopMs > 0 ? runAtCell(runs, dayStart, i) : null
              const tip = [g.focusMs > 0 ? `공부 ${Math.round(g.focusMs / 60000)}분` : '', g.stopMs > 0 ? `멈춤 ${Math.max(1, Math.round(g.stopMs / 60000))}분` : '', g.pausedMs > 0 ? `중지 ${Math.max(1, Math.round(g.pausedMs / 60000))}분` : '']
                .filter(Boolean)
                .join(' · ')
              return (
                <button
                  key={i}
                  type="button"
                  disabled={!run}
                  onClick={() => run && onOpen(run.startedAt)}
                  title={tip ? `${tip}${run ? ' · 누르면 자세히' : ''}` : undefined}
                  aria-label={tip || undefined}
                  style={{ ...styles.cell, cursor: run ? 'pointer' : 'default' }}
                >
                  {g.pieces.map((p, k) =>
                    p.kind === 'focus' ? (
                      <span key={k} style={{ ...styles.fill, left: `${p.from * 100}%`, width: `${(p.to - p.from) * 100}%`, background: colorOf(p.subjectId) }} />
                    ) : (
                      // 짧아도 보이게 최소 LINE_MIN_PX. 칸 끝에서는 오른쪽으로 넘치지 않게 왼쪽으로 당김.
                      // 앞 칸에서 이어지는 줄은 칸 경계선(1px) 위까지 그어 끊겨 보이지 않게 함
                      <span
                        key={k}
                        style={{
                          ...styles.line,
                          left: joined(before, p) ? -1 : `min(${p.from * 100}%, calc(100% - ${LINE_MIN_PX}px))`,
                          width: `max(${LINE_MIN_PX}px, calc(${(p.to - p.from) * 100}% + ${joined(before, p) ? 1 : 0}px))`,
                          background: p.kind === 'stop' ? LIGHT_COLOR.red : '#6b7280',
                        }}
                      />
                    ),
                  )}
                </button>
              )
            }),
          ])}
        </div>
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  empty: { position: 'absolute', zIndex: 1, top: 24, left: 26, right: 8, margin: 0, padding: '6px 8px', borderRadius: 8, background: 'rgba(32,35,42,.92)', fontSize: 12, color: '#8d95a3', textAlign: 'center' },
  head: { display: 'grid', gridTemplateColumns: '20px repeat(6, 1fr)', paddingRight: 6, fontSize: 9, color: '#6b7280' },
  headCell: { textAlign: 'center' },
  box: { overflowY: 'auto', paddingRight: 2 },
  grid: { display: 'grid', gridTemplateColumns: '20px repeat(6, 1fr)', gridAutoRows: ROW_PX, borderTop: '1px solid #2b2f38' },
  hour: { fontSize: 10, color: '#8d95a3', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #2b2f38' },
  cell: { position: 'relative', padding: 0, border: 'none', borderLeft: '1px solid #2b2f38', borderBottom: '1px solid #2b2f38', background: 'transparent' },
  fill: { position: 'absolute', top: 3, bottom: 4, borderRadius: 2, opacity: 0.9 },
  line: { position: 'absolute', bottom: 1, height: 2 },
}
