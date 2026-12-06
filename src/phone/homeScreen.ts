// 폰 묶기 (#658): 폰 화면을 홈 화면 앱으로 추가할 수 있게 준비합니다. 안내 화면은 HomeScreenHint.tsx.
//
// 홈 화면 아이콘은 지금 주소(/phone/코드)를 엽니다. PC 가 같은 코드를 기억하므로(phoneCode.ts) 다음부터는 QR 없이 아이콘만 누르면 이어집니다.
// 앱 정보 파일(public/phone.webmanifest)에 start_url 을 일부러 적지 않았습니다. 적지 않으면 "지금 연 주소"가 시작 주소가 되어 코드가 그대로 남습니다.
// 앱 정보·아이콘 태그는 폰 화면에서만 붙여, 사이트의 다른 화면은 홈 화면 앱이 되지 않게 합니다.
// 폰이 놓여 화면이 어두워져도 풀리지 않도록 폰 화면(PhonePage) 전체에서 한 번 부릅니다.
import { useEffect, useState } from 'react'

// 크롬이 보내 주는 설치 창 (표준 타입에 아직 없음)
export type InstallPrompt = Event & { prompt: () => Promise<void> }

export type Where = 'installed' | 'inapp' | 'ios' | 'android' | 'other'

// 지금 어디서 열었는지 (홈 화면 앱 / 앱 안 브라우저 / 아이폰 / 안드로이드)
function whereOpened(): Where {
  const ua = navigator.userAgent
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (standalone) return 'installed'
  if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|; wv\)/i.test(ua)) return 'inapp'
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'other'
}

// 이 화면에서만 붙이는 태그
const HEAD_TAGS: [string, Record<string, string>][] = [
  ['link', { rel: 'manifest', href: '/phone.webmanifest' }],
  ['link', { rel: 'apple-touch-icon', href: '/phone-icon-180.png' }],
  ['meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }],
  ['meta', { name: 'mobile-web-app-capable', content: 'yes' }],
  ['meta', { name: 'apple-mobile-web-app-title', content: '폰 묶기' }],
  ['meta', { name: 'theme-color', content: '#16181d' }],
]

// show: 안내를 보일지 (폰이 놓여 화면이 어두울 때는 숨김). 숨겨도 태그와 설치 창은 계속 붙잡아 둡니다.
export type HomeScreen = { where: Where; prompt: InstallPrompt | null; added: boolean }

// 안드로이드 크롬이 보내 주는 설치 창(beforeinstallprompt)을 받아 두고, 설치가 끝났는지 알려 줍니다.
export function useHomeScreen(): HomeScreen {
  const [where] = useState(whereOpened)
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    const els = HEAD_TAGS.map(([tag, attrs]) => {
      const el = document.createElement(tag)
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
      document.head.appendChild(el)
      return el
    })
    return () => els.forEach((el) => el.remove())
  }, [])

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault() // 크롬이 아래에 띄우는 작은 설치 띠 대신 우리 버튼으로 띄움
      setPrompt(e as InstallPrompt)
    }
    const onInstalled = () => {
      setAdded(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  return { where, prompt, added }
}
