// 폰 묶기 (#658): 폰 화면을 홈 화면에 추가하도록 안내합니다. 준비(앱 정보 태그·설치 창 받기)는 homeScreen.ts.
//
// 안드로이드 크롬: 받아 둔 설치 창을 [홈 화면에 추가] 버튼으로 띄웁니다. 설치 창이 안 오면 크롬 메뉴 순서를 글로 안내합니다.
// 아이폰: 웹에서 설치 창을 띄우는 기능이 없어 "공유 → 홈 화면에 추가" 순서를 글로 안내합니다.
// 카카오톡 같은 앱 안의 브라우저는 홈 화면에 추가할 수 없어, 주소를 복사해 사파리·크롬으로 열도록 안내합니다.
import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { HomeScreen } from './homeScreen'

export function HomeScreenHint({ home }: { home: HomeScreen }) {
  const { where, prompt, added } = home
  const [copied, setCopied] = useState(false)

  if (where === 'installed' || where === 'other') return null

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div style={styles.box}>
      <div style={styles.title}>📲 홈 화면에 추가하면 다음부터 QR 없이 열려요</div>
      {added ? (
        <div>추가했어요. 다음부터는 홈 화면의 "폰 묶기" 아이콘으로 여세요.</div>
      ) : where === 'inapp' ? (
        <>
          <div>지금은 앱 안의 브라우저라 추가할 수 없어요. 주소를 복사해 {/Android/.test(navigator.userAgent) ? '크롬' : '사파리'}에서 열어 주세요.</div>
          <button type="button" style={styles.button} onClick={() => void copy()}>
            {copied ? '복사했어요' : '주소 복사'}
          </button>
        </>
      ) : prompt ? (
        <button type="button" style={styles.button} onClick={() => void prompt.prompt()}>
          홈 화면에 추가
        </button>
      ) : where === 'ios' ? (
        <div>
          공유 버튼 <span style={styles.key}>⬆︎</span> → <span style={styles.key}>홈 화면에 추가</span>
        </div>
      ) : (
        <div>
          크롬 메뉴 <span style={styles.key}>⋮</span> → <span style={styles.key}>홈 화면에 추가</span> (또는 <span style={styles.key}>앱 설치</span>)
        </div>
      )}
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  box: {
    alignSelf: 'stretch', padding: '10px 12px', borderRadius: 10, background: '#20232a', color: '#cbd5e1', fontSize: 13,
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center',
  },
  title: { fontWeight: 600, color: '#e5e7eb' },
  key: { padding: '0 6px', borderRadius: 4, background: '#374151', color: '#fff', whiteSpace: 'nowrap' },
  button: {
    padding: '8px 18px', borderRadius: 8, border: 'none', background: '#3b82f6', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer',
  },
}
