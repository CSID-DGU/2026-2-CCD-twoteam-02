// 과목 관리 (#369): 이름 바꾸기, 색 바꾸기, 정리·꺼내기, 지우기.
// 공부 시작 창의 "과목 관리"와 설정의 [과목] 탭이 같이 씁니다.
//   쓰는 과목    공부 시작 창에 보이는 과목
//   정리한 과목  공부 시작 창에서 빠진 과목. 내 기록에는 이름 그대로 남고, [꺼내기]로 되돌림
//   과목 줄을 누르면 그 과목만 펼쳐져, 그 안에서 이름·색(고르면 기록·플래너에 바로 반영)·정리·지우기를 합니다
//   지우기      공부 시간은 남고 이름만 없어짐 (내 기록에서는 "(지운 과목)"). 누르면 한 번 더 확인
import { useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { useSession } from '../auth/useSession'
import { useSubjects } from './useSubjects'
import type { SubjectsApi } from './useSubjects'
import { SUBJECT_MAX, activeSubjects, archivedSubjects, checkSubjectName, subjectColorOf, usedSubjectColors } from './subjectLogic'
import { SubjectColorDots } from './SubjectColorDots'
import type { Subject } from './subjectLogic'

type Props = Pick<SubjectsApi, 'subjects' | 'loading' | 'loadError' | 'renameSubject' | 'setColor' | 'setArchived' | 'removeSubject'>

export function SubjectManager({ subjects, loading, loadError, renameSubject, setColor, setArchived, removeSubject }: Props) {
  // 줄마다 버튼을 늘어놓지 않고, 누른 과목 하나만 펼쳐 그 안에서 이름·색·정리·지우기를 합니다.
  const [open, setOpen] = useState<number | null>(null) // 펼친 과목
  const [draft, setDraft] = useState('') // 펼친 과목의 이름 칸
  const [confirming, setConfirming] = useState(false) // 펼친 과목 지우기 확인 중
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // 바꾸는 일 하나를 실행하고, 실패하면 안내문을 보여 줍니다.
  async function run(task: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    setError('')
    const message = await task()
    setBusy(false)
    setError(message)
    return message
  }

  function toggle(s: Subject) {
    setConfirming(false)
    setError('')
    if (open === s.id) return setOpen(null)
    setOpen(s.id)
    setDraft(s.name)
  }

  async function saveName(e: FormEvent, s: Subject) {
    e.preventDefault()
    if (draft.trim() === s.name) return
    const invalid = checkSubjectName(draft, subjects.filter((o) => o.id !== s.id))
    if (invalid) return setError(invalid)
    await run(() => renameSubject(s.id, draft))
  }

  async function remove(s: Subject) {
    const message = await run(() => removeSubject(s.id))
    if (message === '') {
      setConfirming(false)
      setOpen(null)
    }
  }

  if (loading) return <div style={styles.hint}>과목을 불러오는 중…</div>
  if (loadError) return <div style={styles.error}>{loadError}</div>
  if (subjects.length === 0) return <div style={styles.hint}>아직 과목이 없어요.</div>

  const row = (s: Subject) => {
    const archived = s.archivedAt !== null
    const color = subjectColorOf(subjects, s.id)
    const here = open === s.id
    return (
      <div key={s.id} style={{ ...styles.block, ...(here ? styles.blockOpen : null) }}>
        <button type="button" style={styles.head} onClick={() => toggle(s)} aria-expanded={here}>
          <i style={{ ...styles.dot, background: color, ...(archived ? { opacity: 0.5 } : null) }} />
          <span style={{ ...styles.name, ...(archived ? styles.dim : null) }}>{s.name}</span>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" style={{ flex: 'none', color: '#8d95a3', transform: here ? 'rotate(180deg)' : undefined, transition: 'transform .15s' }}>
            <path d="M3 5.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {here && (
          <div style={styles.body}>
            <form style={styles.nameRow} onSubmit={(e) => void saveName(e, s)}>
              <input style={styles.input} value={draft} maxLength={SUBJECT_MAX} aria-label="과목 이름" onChange={(e) => setDraft(e.target.value)} />
              {draft.trim() !== s.name && (
                <button type="submit" style={styles.primary} disabled={busy || !draft.trim()}>
                  저장
                </button>
              )}
            </form>
            {!archived && (
              <SubjectColorDots value={color} used={usedSubjectColors(subjects, s.id)} disabled={busy} onPick={(c) => void run(() => setColor(s.id, c))} />
            )}
            {confirming ? (
              <div style={styles.confirm}>
                <div>
                  <b>{s.name}</b> 과목을 지울까요? 공부 시간은 남고 이름만 지워져요. 기록에는 "(지운 과목)"으로 보여요.
                </div>
                <div style={styles.actions}>
                  <button type="button" style={styles.small} onClick={() => setConfirming(false)}>
                    취소
                  </button>
                  <button type="button" style={styles.danger} disabled={busy} onClick={() => void remove(s)}>
                    지우기
                  </button>
                </div>
              </div>
            ) : (
              <div style={styles.actions}>
                <button type="button" style={styles.small} disabled={busy} onClick={() => void run(() => setArchived(s.id, !archived))}>
                  {archived ? '꺼내기' : '정리'}
                </button>
                <button type="button" style={styles.ghostDanger} disabled={busy} onClick={() => setConfirming(true)}>
                  지우기
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  const active = activeSubjects(subjects)
  const archived = archivedSubjects(subjects)
  return (
    <div style={styles.wrap}>
      {active.length === 0 ? <div style={styles.hint}>모두 정리했어요.</div> : active.map(row)}
      {archived.length > 0 && (
        <>
          <div style={styles.label}>정리한 과목 · 공부 시작에는 안 보이고 기록에는 남아요</div>
          {archived.map(row)}
        </>
      )}
      {error && <div style={styles.error}>{error}</div>}
    </div>
  )
}

// 설정의 [과목] 탭
export function SubjectSettings() {
  const { session } = useSession()
  const api = useSubjects(session?.user.id)
  return <SubjectManager {...api} />
}

const button: CSSProperties = { padding: '4px 10px', borderRadius: 6, font: 'inherit', fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }
const styles: Record<string, CSSProperties> = {
  wrap: { display: 'flex', flexDirection: 'column', gap: 4 },
  label: { marginTop: 10, color: '#8d95a3', fontSize: 12 },
  hint: { color: '#aab0bb', fontSize: 12 },
  error: { color: '#f87171', fontSize: 13 },
  block: { borderRadius: 10, overflow: 'hidden' },
  blockOpen: { background: 'rgba(255,255,255,.04)' },
  head: { display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 10px', border: 'none', borderRadius: 10, background: 'transparent', color: '#e8ebf0', cursor: 'pointer', font: 'inherit', textAlign: 'left' },
  dot: { width: 14, height: 14, borderRadius: 7, flex: 'none', display: 'inline-block' },
  name: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  dim: { color: '#9aa1ab' },
  body: { display: 'flex', flexDirection: 'column', gap: 10, padding: '2px 10px 10px 34px' },
  nameRow: { display: 'flex', gap: 6 },
  input: { flex: 1, minWidth: 0, padding: '5px 8px', borderRadius: 6, border: '1px solid #4b5563', background: '#111318', color: '#fff', font: 'inherit' },
  small: { ...button, border: '1px solid #4b5563', background: 'transparent', color: '#fff' },
  ghostDanger: { ...button, border: '1px solid rgba(239,68,68,.5)', background: 'transparent', color: '#f87171' },
  primary: { ...button, border: 'none', background: '#22c55e', color: '#0b1a10', fontWeight: 600 },
  danger: { ...button, border: 'none', background: '#ef4444', color: '#fff', fontWeight: 600 },
  confirm: { display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 10px', borderRadius: 8, background: 'rgba(239,68,68,.12)', fontSize: 13 },
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 6 },
}
