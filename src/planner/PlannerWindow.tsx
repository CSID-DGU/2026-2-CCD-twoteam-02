// 내 기록 (예전 스터디 플래너와 한 화면). R 키·메뉴의 "내 기록"이 엽니다(notebookStore). 창은 가방 층(BagLayer)이 띄움.
//   위: 칭호 알약(누르면 꽃 피는 길 전체), [일][월][년] 탭
//   [일] 날짜 띠·오늘 계획·타임라인·요약 (DayView)   [월]·[년] 예전 내 기록 화면 (study/PeriodViews)   [D-day] 시험 날 관리 (DdayView)
// 떠 있는 창이라 띄워 둔 채 걷고 공부할 수 있음. 손잡이를 끌어 옮김(자리는 이 브라우저에 기억). 크기는 고정.
// /records 주소에서는 떠 있지 않고 페이지 가운데에 놓임(floating=false).
import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { FloatingWindow } from './FloatingWindow'
import { plannerDayOf } from './plannerLogic'
import { MAX_AHEAD_DAYS } from './notebookLogic'
import { shiftDay } from './plannerLogic'
import { openDay, setNotebookTab, useNotebook } from './notebookStore'
import type { NotebookTab } from './notebookStore'
import { DayView } from './DayView'
import { DdayView } from './DdayView'
import { MonthView, YearView } from '../study/PeriodViews'
import { useSession } from '../auth/useSession'
import { useSubjects } from '../study/useSubjects'
import { subjectColorOf, subjectName } from '../study/subjectLogic'
import { recordDayOf } from '../study/recordsLogic'
import { FlowerPath } from '../level/FlowerPath'
import { useMyTitle } from '../level/useMyTitle'
import { TITLES, progressOf, titleOf } from '../level/levelLogic'

const WIDTH = 560 // 창 너비 (고정. 탭을 바꿔도, 열 때마다 같은 크기)
const NARROW = 470 // 이보다 좁으면(폰) 오늘 계획 위·타임라인 아래로

const TABS: { key: NotebookTab; label: string }[] = [
  { key: 'day', label: '일' },
  { key: 'month', label: '월' },
  { key: 'year', label: '년' },
  { key: 'dday', label: 'D-day' },
]

// 칭호 알약: 지금 단계 이모지·이름, 다음 단계까지 막대·%. 누르면 꽃 피는 길(전체 단계·남은 시간)을 펼침
function LevelPill({ seconds, open, onToggle }: { seconds: number; open: boolean; onToggle: () => void }) {
  const p = progressOf(seconds)
  const now = titleOf(p.level)
  const percent = p.next ? Math.floor(p.ratio * 100) : 100
  const color = p.next?.color ?? TITLES[TITLES.length - 1].color
  return (
    <button type="button" style={styles.pill} onClick={onToggle} aria-expanded={open} title="꽃 피는 길">
      <span style={styles.pillEmoji}>{now?.emoji ?? '🌰'}</span>
      <span>{now?.name ?? '시작'}</span>
      <span style={styles.pillBar}>
        <i style={{ display: 'block', height: '100%', width: `${percent}%`, background: color }} />
      </span>
      <span style={{ color: '#aab0bb' }}>{percent}%</span>
    </button>
  )
}

// onClose 가 없으면(페이지) 닫기 버튼을 두지 않음
export function PlannerWindow({ onClose, floating = true }: { onClose?: () => void; floating?: boolean }) {
  const { tab, jump } = useNotebook()
  const [today, setToday] = useState(() => plannerDayOf(Date.now()))
  const [day, setDay] = useState(today)
  // 새벽 5시가 지나면 '오늘'이 바뀜 (보던 날은 그대로)
  useEffect(() => {
    const t = window.setInterval(() => setToday(plannerDayOf(Date.now())), 60_000)
    return () => window.clearInterval(t)
  }, [])
  // [월]에서 날짜를 누르면 그날 [일]로 (notebookStore.openDay)
  const [seenJump, setSeenJump] = useState(jump?.seq ?? 0)
  if (jump && jump.seq !== seenJump) {
    setSeenJump(jump.seq)
    setDay(jump.day)
  }
  const [viewport, setViewport] = useState(() => window.innerWidth)
  useEffect(() => {
    const on = () => setViewport(window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const shown = Math.min(WIDTH, viewport - 16) // 폰처럼 좁은 화면에서는 화면 폭에 맞춤

  // 과목 색·이름: 내 과목 순서로 (할 일 딱지·타임라인·도넛이 같은 색). 정리한 과목도 같이 옴
  const { session } = useSession()
  const api = useSubjects(session?.user.id)
  const { subjects, loading } = api
  const colorOf = (id: number | null) => subjectColorOf(subjects, id)
  const nameOf = (id: number | null) => subjectName(subjects, id, loading)
  const { seconds: titleSeconds } = useMyTitle(session?.user.id)
  const [pathOpen, setPathOpen] = useState(false)

  const todayDate = recordDayOf(new Date())
  const last = shiftDay(today, MAX_AHEAD_DAYS)
  const common = { today: todayDate, subjects, nameOf, colorOf }

  const handle = (
    <div style={styles.bar}>
      <span style={{ fontWeight: 700 }}>내 기록</span>
      <span style={{ flex: 1 }} />
      {onClose && <button type="button" style={styles.btn} onClick={onClose} aria-label="닫기">✕</button>}
    </div>
  )

  const body: ReactNode = (
    <div style={{ ...styles.body, ...(floating ? styles.bodyFloating : null) }}>
      <div style={styles.top}>
        {titleSeconds !== null && <LevelPill seconds={titleSeconds} open={pathOpen} onToggle={() => setPathOpen((v) => !v)} />}
        <div style={styles.seg} role="tablist">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} style={{ ...styles.segBtn, ...(tab === t.key ? styles.segOn : null) }} onClick={() => setNotebookTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {pathOpen && titleSeconds !== null && <FlowerPath seconds={titleSeconds} />}
      {tab === 'day' ? (
        <DayView day={day} today={today} onDay={setDay} narrow={shown < NARROW} api={api} nameOf={nameOf} colorOf={colorOf} />
      ) : tab === 'month' ? (
        <MonthView {...common} canPick={(d) => d <= last} onPick={openDay} />
      ) : tab === 'year' ? (
        <YearView {...common} />
      ) : (
        <DdayView today={today} />
      )}
    </div>
  )

  if (!floating) {
    return (
      <div style={{ ...styles.frame, width: '100%', maxWidth: 640, margin: '0 auto' }}>
        {body}
      </div>
    )
  }
  return (
    <FloatingWindow id="planner" initial={{ x: 0.02, y: 0.08 }} width={shown} handle={handle} style={styles.frame}>
      {body}
    </FloatingWindow>
  )
}

const styles: Record<string, CSSProperties> = {
  frame: { background: '#16181d', color: '#e8ebf0', borderRadius: 16, boxShadow: '0 14px 30px rgba(0,0,0,.45)', font: '14px/1.5 system-ui, sans-serif', textAlign: 'left', overflow: 'hidden' }, // 앱 전체의 가운데 정렬(#root)을 받지 않게
  bar: { display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', background: '#1d2027', color: '#e8ebf0', fontSize: 13 },
  btn: { width: 26, height: 24, border: 'none', borderRadius: 6, background: 'rgba(255,255,255,.08)', color: '#e8ebf0', cursor: 'pointer', fontSize: 13, padding: 0 },
  body: { display: 'flex', flexDirection: 'column', gap: 10, padding: 12 },
  // 탭을 바꿔도 창 크기가 그대로이게 높이를 정해 둠 (넘치면 안에서 스크롤)
  // 790: [일]의 오늘 계획·타임라인·요약·과목별 시간(접힘)이 잘리지 않고 다 들어가는 높이. 화면이 작으면 화면에 맞추고 안에서 스크롤
  bodyFloating: { height: 'min(790px, calc(100vh - 90px))', boxSizing: 'border-box', overflowY: 'auto' },
  top: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  pill: { display: 'flex', alignItems: 'center', gap: 8, background: '#20232a', border: 'none', borderRadius: 999, padding: '5px 12px 5px 6px', color: '#e8ebf0', cursor: 'pointer', font: 'inherit', fontSize: 12 },
  pillEmoji: { width: 24, height: 24, borderRadius: 12, background: '#2c3a2e', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  pillBar: { width: 70, height: 5, borderRadius: 3, background: '#2f333c', overflow: 'hidden' },
  seg: { marginLeft: 'auto', display: 'flex', background: '#20232a', padding: 3, borderRadius: 9 },
  segBtn: { padding: '4px 14px', border: 'none', borderRadius: 7, background: 'transparent', color: '#9aa3b2', cursor: 'pointer', font: 'inherit', fontSize: 13 },
  segOn: { background: '#3a3f4b', color: '#fff' },
}
