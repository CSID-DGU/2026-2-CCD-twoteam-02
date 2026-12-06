// 공부 시작 창: 과목, 다른 탭·앱 사용, 휴대폰을 어떻게 볼지(폰 묶기·웹캠으로 감지·학습기기로 사용함)를 고릅니다. 내 자리에 앉으면 뜹니다.
// 컴퓨터(다른 탭·앱)와 휴대폰을 칸 두 개로 나누고, 고르기 전에 비교할 수 있게 설명을 늘 보여 줍니다.
// 과목 (#369): 평소에는 과목 칩과 [+ 새 과목]만 보이고, 누르면 이름 칸이 열립니다. 정리한 과목은 빠집니다.
//   "과목 관리"를 누르면 이 창 안에서 과목 관리(이름 바꾸기·정리·지우기) 화면으로 바뀝니다.
import { lockedSettings } from '../space/rulesLogic'
import type { BranchRules } from '../space/rulesLogic'
import { useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { SUBJECT_MAX, activeSubjects, nextSubjectColor } from './subjectLogic'
import type { Subject } from './subjectLogic'
import type { SubjectsApi } from './useSubjects'
import { SubjectManager } from './SubjectManager'
import { PHONE_SECONDS } from '../focus/focusLogic'
import { READING_SUBJECT } from '../library/libraryLogic'

// allowOtherScreen: ⓐ 다른 탭·앱 사용함 (다른 화면 판정 끔), allowDevices: ⓑ 학습기기로 사용함 (휴대폰 판정 끔). 따로 켤 수 있습니다. (#172)
// bindPhone: 폰 묶기 (#658). 휴대폰을 웹캠 대신 폰의 움직임 센서로 봅니다. allowDevices 와 같이 켜지지 않습니다.
export type StudyChoice = { subject: Subject; allowOtherScreen: boolean; allowDevices: boolean; bindPhone: boolean }

// 휴대폰을 어떻게 볼지. 셋 중 하나만 고릅니다.
//   bind: 폰 묶기 (폰을 놓아 두면 공부, 들면 휴대폰 사용), webcam: 웹캠으로 감지 (지금 방식), allow: 학습기기로 사용함
type PhoneMode = 'bind' | 'webcam' | 'allow'
const PHONE_MODE_KEY = 'dooteum.phoneMode' // 마지막으로 고른 방식 (이 브라우저에 기억)
function savedPhoneMode(): PhoneMode {
  const saved = localStorage.getItem(PHONE_MODE_KEY)
  return saved === 'bind' || saved === 'allow' ? saved : 'webcam'
}

type Props = Pick<SubjectsApi, 'subjects' | 'loading' | 'loadError' | 'addSubject' | 'renameSubject' | 'setColor' | 'setArchived' | 'removeSubject'> & {
  onStart: (choice: StudyChoice) => void
  onCancel: () => void
  rules?: BranchRules // 건물별 규칙 (캠빛 대학교 도서관·정보관). 고정된 칸은 바꿀 수 없음
  suggestReading?: boolean // 도서관에서 빌린 책이 있고 `독서` 과목이 없으면 `+ 독서` 칩을 보여 줌
}

export function StartStudyDialog({ subjects, loading, loadError, addSubject, renameSubject, setColor, setArchived, removeSubject, onStart, onCancel, rules, suggestReading }: Props) {
  const fixed = lockedSettings(rules) // 고정된 칸 (null 이면 고를 수 있음)
  const [pickedId, setPickedId] = useState<number | null>(null)
  const [adding, setAdding] = useState(false) // [+ 새 과목]을 눌러 이름 칸을 연 상태
  const [managing, setManaging] = useState(false) // 과목 관리 화면
  const [newName, setNewName] = useState('')
  const [allowOtherScreen, setAllowOtherScreen] = useState(fixed.allowOtherScreen ?? false) // 기본은 둘 다 사용 안 함 (고정이면 그 값)
  // 건물 규칙으로 휴대폰 사용함이 고정이면 그것만, 사용 안 함이 고정이면 묶기·웹캠 중에서 고릅니다.
  const [phoneMode, setPhoneMode] = useState<PhoneMode>(() => {
    if (fixed.allowDevices === true) return 'allow'
    const saved = savedPhoneMode()
    return fixed.allowDevices === false && saved === 'allow' ? 'webcam' : saved
  })
  const pickPhoneMode = (mode: PhoneMode) => {
    setPhoneMode(mode)
    localStorage.setItem(PHONE_MODE_KEY, mode)
  }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // 과목을 만들고 고릅니다. 성공하면 true (실패하면 안내문을 error 에 둠)
  // 색은 쓰는 과목과 겹치지 않는 색으로 자동으로 붙입니다. 마음에 안 들면 과목 관리에서 바꿉니다
  async function addAndPick(name: string): Promise<boolean> {
    if (busy) return false
    setBusy(true)
    setError('')
    const result = await addSubject(name, nextSubjectColor(subjects))
    setBusy(false)
    if (typeof result === 'string') {
      setError(result)
      return false
    }
    setPickedId(result.id)
    return true
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    if (await addAndPick(newName)) {
      setNewName('')
      setAdding(false)
    }
  }

  const active = activeSubjects(subjects)
  // 고른 과목은 번호로 들고 있다가 목록에서 찾습니다. 관리에서 이름을 바꾸면 바뀐 이름으로, 정리·지우면 고른 것이 풀립니다.
  const picked: Subject | null = active.find((s) => s.id === pickedId) ?? null
  const showAdd = adding || (!loading && !loadError && active.length === 0) // 과목이 하나도 없으면 처음부터 열어 둠

  if (managing) {
    return (
      <div style={styles.backdrop}>
        <div style={styles.panel}>
          <div style={styles.title}>과목 관리</div>
          <SubjectManager
            subjects={subjects}
            loading={loading}
            loadError={loadError}
            renameSubject={renameSubject}
            setColor={setColor}
            setArchived={setArchived}
            removeSubject={removeSubject}
          />
          <div style={styles.actions}>
            <button type="button" style={styles.secondary} onClick={() => setManaging(false)}>
              ← 돌아가기
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div style={styles.backdrop}>
      <div style={styles.panel}>
        <div style={styles.title}>공부 시작</div>

        <div style={styles.labelRow}>
          <span style={styles.label}>과목</span>
          {subjects.length > 0 && (
            <button type="button" style={styles.link} onClick={() => setManaging(true)}>
              과목 관리
            </button>
          )}
        </div>
        {loading ? (
          <div style={styles.hint}>과목을 불러오는 중…</div>
        ) : loadError ? (
          <div style={styles.error}>{loadError}</div>
        ) : (
          <div style={styles.chips}>
            {active.length === 0 && <div style={styles.hint}>{subjects.length === 0 ? '아직 과목이 없어요. 새 과목을 추가해 주세요.' : '쓰는 과목이 없어요. 새로 추가하거나 과목 관리에서 꺼내 주세요.'}</div>}
            {active.map((s) => (
              <button
                key={s.id}
                type="button"
                style={{ ...styles.chip, ...(picked?.id === s.id ? styles.chipOn : null) }}
                onClick={() => setPickedId(s.id)}
              >
                {s.name}
              </button>
            ))}
            {suggestReading && (
              <button type="button" style={{ ...styles.chip, ...styles.addChip }} disabled={busy} onClick={() => void addAndPick(READING_SUBJECT)}>
                + {READING_SUBJECT}
              </button>
            )}
            {!showAdd && (
              <button type="button" style={{ ...styles.chip, ...styles.addChip }} onClick={() => setAdding(true)}>
                + 새 과목
              </button>
            )}
          </div>
        )}

        {showAdd && (
          <form style={styles.addRow} onSubmit={handleAdd}>
            <input
              style={styles.input}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
              placeholder="새 과목 이름"
              maxLength={SUBJECT_MAX}
              autoFocus={adding}
            />
            <button type="submit" style={styles.secondary} disabled={busy || !newName.trim()}>
              추가
            </button>
            {adding && active.length > 0 && (
              <button type="button" style={styles.secondary} onClick={() => setAdding(false)}>
                취소
              </button>
            )}
          </form>
        )}
        {error && <div style={styles.error}>{error}</div>}

        {rules?.label && <div style={styles.rule}>🏛 {rules.label}</div>}

        <div style={styles.section}>
          <div style={styles.label}>
            💻 컴퓨터{fixed.allowOtherScreen !== null && <span style={styles.hint}> (이 건물은 고정)</span>}
          </div>
          <label style={{ ...styles.option, ...(fixed.allowOtherScreen !== null ? styles.fixed : null) }}>
            <input type="checkbox" checked={allowOtherScreen} disabled={fixed.allowOtherScreen !== null} onChange={(e) => setAllowOtherScreen(e.target.checked)} /> 다른 탭·앱 사용함
            <div style={styles.optionHint}>켜면 다른 탭·앱을 써도 공부로 인정해요. 끄면 다른 화면으로 가는 즉시 시간이 멈춰요.</div>
          </label>
        </div>

        <div style={styles.section}>
          <div style={styles.label}>
            📱 휴대폰{fixed.allowDevices !== null && <span style={styles.hint}> (이 건물은 고정)</span>}
          </div>
          {PHONE_MODES.filter((m) => fixed.allowDevices === null || (fixed.allowDevices ? m.mode === 'allow' : m.mode !== 'allow')).map((m) => (
            <label key={m.mode} style={{ ...styles.option, ...(phoneMode === m.mode ? styles.optionOn : null) }}>
              <input type="radio" name="phoneMode" checked={phoneMode === m.mode} onChange={() => pickPhoneMode(m.mode)} /> {m.label}
              <div style={styles.optionHint}>{m.hint}</div>
            </label>
          ))}
        </div>

        <div style={styles.actions}>
          <button type="button" style={styles.secondary} onClick={onCancel}>
            나중에
          </button>
          <button
            type="button"
            style={{ ...styles.primary, opacity: picked ? 1 : 0.5 }}
            disabled={!picked}
            onClick={() => picked && onStart({ subject: picked, allowOtherScreen, allowDevices: phoneMode === 'allow', bindPhone: phoneMode === 'bind' })}
          >
            {picked ? `${picked.name} 공부 시작` : '과목을 골라 주세요'}
          </button>
        </div>
      </div>
    </div>
  )
}

// 휴대폰 방식 고르기 칸 (설명은 셋 다 늘 보이므로 짧게). 어느 것을 골라도 자리 이탈·졸음 판정은 그대로입니다.
const PHONE_MODES: { mode: PhoneMode; label: string; hint: string }[] = [
  {
    mode: 'bind',
    label: '폰 묶기',
    hint: 'QR 로 폰을 연결해 책상에 놓아 둬요. 들거나 다른 앱으로 가면 휴대폰 사용으로 봐요. 웹캠으로 휴대폰을 찾지 않아 컴퓨터 부담이 줄어요.',
  },
  {
    mode: 'webcam',
    label: '웹캠으로 감지',
    // 휴대폰이 3초 넘게 화면에 보이면 빨간불이 되므로 미리 알립니다. (focusLogic PHONE_SECONDS)
    hint: `휴대폰이 카메라에 ${PHONE_SECONDS}초 넘게 보이면 공부 시간이 멈춰요. 카메라에 안 보이게 치워 두세요.`,
  },
  {
    mode: 'allow',
    label: '학습기기로 사용함',
    hint: '휴대폰·패드로 공부할 때 골라요. 카메라에 보여도 공부로 인정해요.',
  },
]

const styles: Record<string, CSSProperties> = {
  backdrop: {
    position: 'fixed', inset: 0, zIndex: 20, display: 'grid', placeItems: 'center',
    background: 'rgba(0,0,0,.45)',
  },
  panel: {
    width: 400, padding: 20, borderRadius: 12, background: '#20232a', color: '#fff',
    font: '14px/1.6 system-ui, sans-serif', display: 'flex', flexDirection: 'column', gap: 8,
  },
  title: { fontSize: 18, fontWeight: 600, marginBottom: 4 },
  label: { fontWeight: 600 },
  labelRow: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' },
  link: { padding: 0, border: 'none', background: 'none', color: '#aab0bb', textDecoration: 'underline', cursor: 'pointer', font: 'inherit', fontSize: 12 },
  addChip: { borderStyle: 'dashed', color: '#aab0bb' },
  hint: { color: '#aab0bb', fontSize: 12 },
  error: { color: '#f87171', fontSize: 13 },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  chip: {
    padding: '4px 10px', borderRadius: 999, border: '1px solid #4b5563', background: 'transparent',
    color: '#fff', cursor: 'pointer', font: 'inherit',
  },
  chipOn: { background: '#22c55e', borderColor: '#22c55e', color: '#0b1a10' },
  addRow: { display: 'flex', gap: 6 },
  input: {
    flex: 1, padding: '6px 8px', borderRadius: 6, border: '1px solid #4b5563', background: '#111318',
    color: '#fff', font: 'inherit',
  },
  // 컴퓨터·휴대폰 칸
  section: { display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4, padding: '10px 12px', borderRadius: 10, border: '1px solid #374151' },
  option: { display: 'block', cursor: 'pointer', padding: '6px 8px', borderRadius: 8, border: '1px solid transparent' },
  optionHint: { color: '#aab0bb', fontSize: 12, paddingLeft: 22 }, // 설명은 이름 글자에 맞춰 들여씀
  optionOn: { border: '1px solid #22c55e', background: 'rgba(34,197,94,.08)' }, // 고른 휴대폰 방식 (border 를 통째로 써야 선택이 풀릴 때 흰 테두리가 안 남음)
  fixed: { cursor: 'default', opacity: 0.75 }, // 건물 규칙으로 고정된 칸
  rule: { padding: '8px 10px', borderRadius: 8, background: 'rgba(212,178,90,.15)', color: '#e9d39a', fontSize: 13 }, // 건물 안내
  actions: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  primary: {
    padding: '6px 14px', borderRadius: 6, border: 'none', background: '#22c55e', color: '#0b1a10',
    fontWeight: 600, cursor: 'pointer', font: 'inherit',
  },
  secondary: {
    padding: '6px 12px', borderRadius: 6, border: '1px solid #4b5563', background: 'transparent',
    color: '#fff', cursor: 'pointer', font: 'inherit',
  },
}
