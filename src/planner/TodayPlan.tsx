// 플래너 [일]의 "오늘 계획" 카드: 목표, 기상·취침, 할 일(과목 딱지·체크, 최대 MAX_ROWS 줄, 길면 목록 안에서 스크롤), 기분·메모.
// D-day 는 날마다 쓰는 게 아니라서 [D-day] 탭에서 따로 관리합니다(DdayView).
// 할 일의 과목은 내 과목에서 고르고(색이 타임라인과 같음), 그날 그 과목을 실제로 공부한 시간을 옆에 붙여 계획과 기록을 잇습니다.
// 쓰면 바로 보이고 0.8초 뒤 한 번에 저장(usePlannerPage).
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { MAX_ROWS, MOODS, canCheck } from './plannerLogic'
import { TimePicker } from './TimePicker'
import type { PlannerData, PlannerRow } from './plannerLogic'
import type { SaveState } from './usePlanner'
import { formatHM } from '../study/recordsLogic'
import { activeSubjects } from '../study/subjectLogic'
import type { Subject } from '../study/subjectLogic'

const MOOD_FACES = ['😠', '😟', '😐', '🙂', '😊', '😄'] // 0 화남 … 5 아주 좋음 (MOODS 개)
const SAVE_TEXT: Record<SaveState, string> = { idle: '', saving: '저장 중…', saved: '저장됨', error: '저장 실패' }

type Props = {
  data: PlannerData | null // 읽는 중이면 null
  update: (f: (d: PlannerData) => PlannerData) => void
  save: SaveState
  subjects: Subject[]
  nameOf: (id: number | null) => string
  colorOf: (id: number | null) => string
  studied: Map<number | null, number> | null // 그날 과목별 공부 시간(초)
  onManageSubjects: () => void // 과목 추가·색·이름 바꾸기 (SubjectsPanel)
  height: number // 카드 높이 (정해 둠. 할 일 목록이 남는 높이를 채우고 넘치면 스크롤)
}

export function TodayPlan({ data, update, save, subjects, nameOf, colorOf, studied, onManageSubjects, height }: Props) {
  // 과목 목록을 펼친 줄과 그 딱지 아래 자리. 할 일 목록이 스크롤되는 상자라 목록 밖(fixed)에 띄워 잘리지 않게 함
  const [picking, setPicking] = useState<{ row: number; x: number; y: number } | null>(null)
  // "+ 할 일 추가"를 누르면 새 줄이 보이게 목록 맨 아래로 내리고 그 줄에 바로 쓰게 함
  const list = useRef<HTMLDivElement>(null)
  const [justAdded, setJustAdded] = useState(false)
  const count = data?.rows.length ?? 0
  useEffect(() => {
    if (!justAdded || !list.current) return
    setJustAdded(false)
    list.current.scrollTop = list.current.scrollHeight
    const inputs = list.current.querySelectorAll<HTMLInputElement>('input[data-topic]')
    inputs[inputs.length - 1]?.focus()
  }, [justAdded, count])
  if (!data) return <section style={{ ...styles.card, height }}><p style={styles.muted}>불러오는 중…</p></section>

  const set = (patch: Partial<PlannerData>) => update((d) => ({ ...d, ...patch }))
  // 할 일이 없으면 빈 줄 하나를 보여 줌 (쓰기 시작하면 저장됨)
  const rows: PlannerRow[] = data.rows.length > 0 ? data.rows : [{ sub: '', topic: '', done: false, subjectId: null }]
  const setRow = (i: number, patch: Partial<PlannerRow>) =>
    update((d) => {
      const base = d.rows.length > 0 ? d.rows : rows
      return { ...d, rows: base.map((r, j) => (j === i ? { ...r, ...patch } : r)) }
    })
  // 할 일 한 줄 지우기 (잘못 만든 줄). 아래 줄들이 한 칸씩 올라옴
  const removeRow = (i: number) => {
    setPicking(null)
    update((d) => ({ ...d, rows: d.rows.filter((_, j) => j !== i) }))
  }
  const addRow = () => {
    update((d) => ({ ...d, rows: [...(d.rows.length > 0 ? d.rows : rows), { sub: '', topic: '', done: false, subjectId: null }].slice(0, MAX_ROWS) }))
    setJustAdded(true)
  }

  return (
    <section style={{ ...styles.card, height }}>
      <div style={styles.headRow}>
        <span style={styles.k}>목표</span>
        <span style={styles.save}>{SAVE_TEXT[save]}</span>
      </div>
      <input value={data.goal} maxLength={200} placeholder="오늘의 목표" onChange={(e) => set({ goal: e.target.value })} style={styles.goal} />

      <div style={styles.meta}>
        <TimePicker label="기상" icon="☀️" defaultHour={7} value={data.wake} onChange={(v) => set({ wake: v })} />
        <TimePicker label="취침" icon="🌙" defaultHour={23} value={data.sleep} onChange={(v) => set({ sleep: v })} />
      </div>

      <div style={{ ...styles.headRow, marginTop: 6 }}>
        <span style={styles.k}>할 일</span>
        {/* 몇 개 했는지: 할 일을 쓴 줄(체크할 수 있는 줄)만 셈 */}
        {data.rows.some(canCheck) && (
          <span style={styles.k}>
            {data.rows.filter((r) => r.done && canCheck(r)).length} / {data.rows.filter(canCheck).length} 완료
          </span>
        )}
      </div>
      {/* 과목 목록이 펼쳐져 있으면 바깥을 눌러 닫음 */}
      {picking !== null && <div style={styles.shade} onClick={() => setPicking(null)} />}
      <div ref={list} style={styles.list} onScroll={() => setPicking(null)}>
      {rows.map((r, i) => {
        const time = r.subjectId !== null ? studied?.get(r.subjectId) ?? 0 : 0
        return (
          <div key={i} style={styles.todo}>
            {/* 할 일을 안 쓴 줄은 체크할 수 없음 (예전에 체크해 둔 빈 줄은 풀 수만 있음) */}
            <button
              type="button"
              aria-label={r.done ? '다 함 취소' : '다 했어요'}
              aria-pressed={r.done}
              disabled={!r.done && !canCheck(r)}
              title={!r.done && !canCheck(r) ? '할 일을 먼저 써 주세요' : undefined}
              onClick={() => setRow(i, { done: !r.done })}
              style={{ ...styles.check, ...(r.done ? styles.checkOn : null), ...(!r.done && !canCheck(r) ? styles.checkOff : null) }}
            >
              {r.done ? '✓' : ''}
            </button>
            <button
              type="button"
              onClick={(e) => {
                const b = e.currentTarget.getBoundingClientRect()
                setPicking(picking?.row === i ? null : { row: i, x: b.left, y: b.bottom + 4 })
              }}
              aria-label={`${i + 1}번째 할 일 과목 고르기`}
              aria-expanded={picking?.row === i}
              style={{ ...styles.chip, ...(r.subjectId !== null ? { background: colorOf(r.subjectId), color: '#16181d' } : r.sub ? styles.chipOld : styles.chipEmpty) }}
            >
              {r.subjectId !== null ? nameOf(r.subjectId) : r.sub || '과목'}
            </button>
            <input data-topic value={r.topic} maxLength={200} placeholder="할 일" onChange={(e) => setRow(i, { topic: e.target.value, ...(e.target.value.trim() === '' ? { done: false } : null) })} style={{ ...styles.topic, ...(r.done ? styles.topicDone : null) }} />
            {/* 계획과 기록 잇기: 이 과목을 그날 실제로 공부한 시간 */}
            {time > 0 && <span style={styles.time} title="이 과목을 이날 공부한 시간">{formatHM(time)}</span>}
            {data.rows.length > 0 && (
              <button type="button" style={styles.remove} onClick={() => removeRow(i)} aria-label={`${i + 1}번째 할 일 지우기`} title="이 할 일 지우기">
                ✕
              </button>
            )}
          </div>
        )
      })}
      </div>
      {picking !== null && rows[picking.row] && (
        <div style={{ ...styles.pick, left: picking.x, top: picking.y }} role="listbox" aria-label="과목">
          {activeSubjects(subjects).map((sj) => (
            <button
              key={sj.id}
              type="button"
              role="option"
              aria-selected={rows[picking.row].subjectId === sj.id}
              style={styles.pickItem}
              onClick={() => {
                setPicking(null)
                setRow(picking.row, { subjectId: sj.id, sub: '' }) // 과목을 고르면 예전 글자(sub)는 비움
              }}
            >
              <i style={{ ...styles.dot, background: colorOf(sj.id) }} />
              {sj.name}
            </button>
          ))}
          {(rows[picking.row].subjectId !== null || rows[picking.row].sub !== '') && (
            <button
              type="button"
              style={{ ...styles.pickItem, color: '#aab0bb' }}
              onClick={() => {
                setPicking(null)
                setRow(picking.row, { subjectId: null, sub: '' })
              }}
            >
              과목 비우기
            </button>
          )}
          {activeSubjects(subjects).length === 0 && <div style={styles.pickNote}>아직 과목이 없어요.</div>}
          <button
            type="button"
            style={{ ...styles.pickItem, ...styles.manage }}
            onClick={() => {
              setPicking(null)
              onManageSubjects()
            }}
          >
            ⚙ 과목 관리 (추가·색·이름)
          </button>
        </div>
      )}
      {rows.length < MAX_ROWS && (
        <button type="button" style={styles.add} onClick={addRow}>
          + 할 일 추가
        </button>
      )}

      <div style={{ ...styles.k, marginTop: 8 }}>기분</div>
      <div style={styles.moods}>
        {MOOD_FACES.slice(0, MOODS).map((f, k) => (
          <button key={k} type="button" aria-label={`기분 ${k + 1}`} aria-pressed={data.mood === k} onClick={() => set({ mood: data.mood === k ? null : k })} style={{ ...styles.mood, ...(data.mood === k ? styles.moodOn : null) }}>
            {f}
          </button>
        ))}
      </div>
      <div style={{ ...styles.k, marginTop: 8 }}>메모</div>
      <textarea value={data.memo} maxLength={1000} rows={2} placeholder="메모" onChange={(e) => set({ memo: e.target.value })} style={styles.memo} />
    </section>
  )
}

const field: CSSProperties = { background: '#16181d', border: '1px solid #2f333c', borderRadius: 8, color: '#e8ebf0', font: 'inherit', outline: 'none' }
const styles: Record<string, CSSProperties> = {
  card: { position: 'relative', background: '#20232a', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, boxSizing: 'border-box' },
  headRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  k: { fontSize: 11, color: '#8d95a3' },
  save: { fontSize: 11, color: '#6b7280' },
  goal: { ...field, fontSize: 15, padding: '6px 8px', width: '100%', boxSizing: 'border-box' },
  meta: { display: 'flex', flexWrap: 'wrap', gap: '6px 12px', marginTop: 4 },
  metaItem: { display: 'flex', alignItems: 'center', gap: 6 },
  list: { flex: 1, minHeight: 60, overflowY: 'auto', marginRight: -6, paddingRight: 6 }, // 남는 높이를 채우고, 할 일이 많으면 목록 안에서 스크롤
  todo: { display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', borderTop: '1px solid #2b2f38' },
  check: { flex: 'none', width: 18, height: 18, borderRadius: 5, border: '1.5px solid #4b5563', background: 'transparent', color: '#16181d', fontSize: 12, lineHeight: 1, padding: 0, cursor: 'pointer' },
  checkOn: { background: '#7ccf8f', borderColor: '#7ccf8f' },
  checkOff: { opacity: 0.35, cursor: 'default' },
  chip: { flex: 'none', maxWidth: 84, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, border: 'none', cursor: 'pointer', font: 'inherit' },
  chipEmpty: { background: 'transparent', color: '#6b7280', border: '1px dashed #4b5563' },
  chipOld: { background: '#3a3f4b', color: '#cfd3da' }, // 예전 장에 글자로 쓴 과목
  topic: { flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: '#e8ebf0', font: 'inherit', fontSize: 13, padding: '2px 0' },
  topicDone: { color: '#6b7280', textDecoration: 'line-through' },
  time: { flex: 'none', fontSize: 11, color: '#7ccf8f', fontVariantNumeric: 'tabular-nums' },
  remove: { flex: 'none', width: 20, height: 20, padding: 0, border: 'none', borderRadius: 5, background: 'transparent', color: '#6b7280', cursor: 'pointer', fontSize: 11 },
  add: { alignSelf: 'flex-start', marginTop: 2, padding: '4px 0', border: 'none', background: 'transparent', color: '#8d95a3', cursor: 'pointer', font: 'inherit', fontSize: 13 },
  shade: { position: 'fixed', inset: 0, zIndex: 4 },
  pick: { position: 'fixed', zIndex: 5, minWidth: 150, maxHeight: 240, overflowY: 'auto', padding: 4, background: '#2a2e36', borderRadius: 8, boxShadow: '0 8px 20px rgba(0,0,0,.45)' },
  pickItem: { display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 8px', border: 'none', borderRadius: 6, background: 'transparent', color: '#e8ebf0', cursor: 'pointer', font: 'inherit', fontSize: 13, textAlign: 'left' },
  pickNote: { fontSize: 11, color: '#8d95a3', padding: '4px 8px 2px' },
  manage: { marginTop: 4, borderTop: '1px solid #3a3f4b', borderRadius: 0, color: '#aab0bb', fontSize: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, flex: 'none', display: 'inline-block' },
  moods: { display: 'flex', gap: 4 },
  mood: { width: 30, height: 30, borderRadius: 8, border: 'none', background: 'transparent', fontSize: 17, cursor: 'pointer', opacity: 0.45, padding: 0 },
  moodOn: { background: '#3a3f4b', opacity: 1 },
  memo: { ...field, flex: 'none', fontSize: 13, padding: '6px 8px', resize: 'none', width: '100%', boxSizing: 'border-box' }, // 크기 고정 (카드 높이가 바뀌지 않게)
  muted: { color: '#8d95a3', margin: 0 },
}
