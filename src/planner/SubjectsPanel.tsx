// 플래너 안의 과목 관리: 새 과목 추가 + 과목 관리(이름·색·정리·지우기, study/SubjectManager 그대로).
// 할 일의 과목 고르기 목록 맨 아래 "과목 관리"로 열고 ←로 돌아갑니다. 색을 바꾸면 할 일 딱지·타임라인·도넛에 바로 반영됩니다.
import { useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { SubjectManager } from '../study/SubjectManager'
import type { SubjectsApi } from '../study/useSubjects'
import { nextSubjectColor } from '../study/subjectLogic'

export function SubjectsPanel({ api, onBack }: { api: SubjectsApi; onBack: () => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const add = async (e: FormEvent) => {
    e.preventDefault()
    // 새 과목은 다른 과목과 겹치지 않는 색이 자동으로 붙음 (아래 목록에서 바로 바꿀 수 있음)
    const r = await api.addSubject(name, nextSubjectColor(api.subjects))
    if (typeof r === 'string') setError(r)
    else {
      setName('')
      setError('')
    }
  }
  return (
    <section style={styles.card}>
      <div style={styles.head}>
        <button type="button" style={styles.back} onClick={onBack} aria-label="플래너로 돌아가기">
          ←
        </button>
        <b>과목 관리</b>
      </div>
      <form onSubmit={add} style={styles.addRow}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="새 과목 이름" style={styles.input} />
        <button type="submit" style={styles.addBtn} disabled={name.trim() === ''}>
          추가
        </button>
      </form>
      {error && <p style={styles.error}>{error}</p>}
      <SubjectManager
        subjects={api.subjects}
        loading={api.loading}
        loadError={api.loadError}
        renameSubject={api.renameSubject}
        setColor={api.setColor}
        setArchived={api.setArchived}
        removeSubject={api.removeSubject}
      />
    </section>
  )
}

const styles: Record<string, CSSProperties> = {
  card: { background: '#20232a', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 },
  head: { display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 },
  back: { width: 32, height: 32, borderRadius: 8, border: '1px solid #4b5563', background: 'transparent', color: '#fff', cursor: 'pointer', font: 'inherit', fontSize: 16 },
  addRow: { display: 'flex', gap: 6 },
  input: { flex: 1, minWidth: 0, background: '#16181d', border: '1px solid #2f333c', borderRadius: 8, color: '#e8ebf0', font: 'inherit', fontSize: 13, padding: '6px 8px', outline: 'none' },
  addBtn: { padding: '6px 14px', borderRadius: 8, border: 'none', background: '#3a3f4b', color: '#fff', cursor: 'pointer', font: 'inherit', fontSize: 13 },
  error: { margin: 0, fontSize: 12, color: '#f87171' },
}
