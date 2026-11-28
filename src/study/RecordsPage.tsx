// 내 기록 주소(/records)로 직접 들어왔을 때의 페이지. 내 기록은 스터디 플래너와 한 공책이라(일·월·년),
// 화면에 띄우는 내 기록 창(planner/PlannerWindow)을 떠 있지 않게 페이지 가운데에 놓습니다. 로비·지점에서는 R·메뉴로 엽니다.
import type { CSSProperties } from 'react'
import { BackLink } from '../menu/BackLink'
import { PlannerWindow } from '../planner/PlannerWindow'

export default function RecordsPage() {
  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <header style={styles.header}>
          <h1 style={styles.title}>내 기록</h1>
          <BackLink style={styles.link} />
        </header>
        <PlannerWindow floating={false} />
      </div>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  page: { minHeight: '100vh', background: '#16181d', color: '#fff', font: '14px/1.6 system-ui, sans-serif' },
  container: { maxWidth: 720, margin: '0 auto', padding: '24px 16px', display: 'flex', flexDirection: 'column', gap: 12 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  title: { margin: 0, fontSize: 22, color: '#fff' },
  link: { color: '#fff', padding: '6px 12px', borderRadius: 8, border: 'none', background: 'rgba(255,255,255,.08)', cursor: 'pointer', font: 'inherit' },
}
