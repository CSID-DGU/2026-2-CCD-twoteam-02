import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { OnlineProvider } from './realtime/OnlineProvider'
import { TabGate } from './realtime/TabGate'
import { ChatProvider } from './chat/ChatProvider'
import HeadTrackingTest from './HeadTrackingTest'
import { BranchScene } from './space/BranchScene'
import { MeetingScene } from './meeting/MeetingScene' // 회의 화면 (#45)
import LoginPage from './auth/LoginPage'
import SignupPage from './auth/SignupPage'
import RequireAuth from './auth/RequireAuth'
import { useHeartbeat } from './auth/useHeartbeat'
import ForgotPasswordPage from './auth/ForgotPasswordPage'
import ResetPasswordPage from './auth/ResetPasswordPage'
import EmailChangedPage from './auth/EmailChangedPage'
import GuestLinkedPage from './auth/GuestLinkedPage'
import WorldScene from './world/WorldScene'
import { BEACH_WORLD, CAMPUS_WORLD, PLAZA_WORLD } from './world/worldConfig'
import RecordsPage from './study/RecordsPage'
import FriendsPage from './friends/FriendsPage'
import ProfilePage from './profile/ProfilePage'
import { rememberCondition } from './study/condition'
import { cornerButton } from './menu/cornerStyle' // 우측 상단 버튼 공통 모양
import { BagLayer } from './planner/BagLayer' // 가방: 스터디 플래너·메모장
import { useSession } from './auth/useSession'
import { PhonePage } from './phone/PhonePage' // 폰 묶기 폰 화면 (#658)


// 로그인한 사람만 통과시키고, 아니면 /login 으로 보냅니다.
function Protected({ children }: { children: ReactNode }) {
  return <RequireAuth fallback={<Navigate to="/login" replace />}>{children}</RequireAuth>
}

// 우측 상단 이동 버튼. top 으로 세로 위치를 정합니다.
function CornerLink({ to, label, top, state }: { to: string; label: string; top: number; state?: unknown }) {
  return <Link to={to} state={state} style={{ ...cornerButton, top }}>{label}</Link>
}

function AppRoutes() {
  const navigate = useNavigate()
  const { hash, search } = useLocation()

  // 어느 화면에 있든 "아직 접속해 있다"를 알립니다. 지점을 떠나도 자리를 잃지 않게. (#170)
  useHeartbeat()

  // 실험 진행자가 준 링크(?condition=hidden|visible)로 들어오면 그 조건을 이 브라우저에 기억합니다.
  useEffect(() => {
    rememberCondition(search)
  }, [search])

  // 예전 주소(#space)로 들어오면 /space 로 넘깁니다. 북마크가 깨지지 않게 하려는 것입니다.
  if (hash === '#space') return <Navigate to="/space" replace />

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <LoginPage
            onSuccess={() => navigate('/')}
            onGoSignup={() => navigate('/signup')}
            onGoForgot={() => navigate('/forgot-password')}
          />
        }
      />
      <Route
        path="/signup"
        element={<SignupPage onSuccess={() => navigate('/login')} onGoLogin={() => navigate('/login')} />}
      />
      {/* 비밀번호를 잊은 사람은 로그인을 못 하므로 아래 두 주소는 울타리 밖에 둡니다. */}
      <Route path="/forgot-password" element={<ForgotPasswordPage onGoLogin={() => navigate('/login')} />} />
      <Route
        path="/reset-password"
        element={
          <ResetPasswordPage
            onDone={() => navigate('/login')}
            onGoForgot={() => navigate('/forgot-password')}
          />
        }
      />
      {/* 이메일 변경 확인 메일의 링크가 돌아오는 곳. 로그인 상태가 애매할 수 있어 울타리 밖에 둡니다. */}
      <Route path="/email-changed" element={<EmailChangedPage onGoLogin={() => navigate('/login')} />} />
      {/* 게스트 가입 확인 메일의 링크 (#375): 이메일이 붙은 뒤 비밀번호를 정함 */}
      <Route path="/guest-linked" element={<GuestLinkedPage onDone={() => navigate('/')} />} />
      {/* 첫 화면은 광장입니다(#315). 지점 건물 입구로 들어가면 그 지점 공간으로 갑니다. */}
      <Route
        path="/"
        element={
          <Protected>
            <div style={{ width: '100vw', height: '100vh' }}>
              <WorldScene key="plaza" world={PLAZA_WORLD} onEnter={(branch, heading) => navigate(`/space?branch=${branch.slug}`, { state: { heading } })} />
            </div>
            {/* 오른쪽 위 메뉴(내 기록·친구·내 프로필·로그아웃)는 WorldScene 이 그립니다. (#70, #208) */}
          </Protected>
        }
      />
      {/* 캠빛 대학교 캠퍼스: 광장 남서쪽 정문으로 옵니다. 광장과 같은 화면(WorldScene)에 캠퍼스 배치를 넘깁니다.
          key: 광장 ↔ 캠퍼스로 주소가 바뀌면 화면을 새로 그려 도착 자리·실시간 방을 다시 잡습니다. */}
      <Route
        path="/campus"
        element={
          <Protected>
            <div style={{ width: '100vw', height: '100vh' }}>
              <WorldScene key="campus" world={CAMPUS_WORLD} onEnter={(branch, heading) => navigate(`/space?branch=${branch.slug}`, { state: { heading } })} />
            </div>
          </Protected>
        }
      />
      {/* 캠빛 해변: 광장 동쪽 문으로 옵니다. 건물은 없고 비치체어에서 공부합니다. */}
      <Route
        path="/beach"
        element={
          <Protected>
            <div style={{ width: '100vw', height: '100vh' }}>
              <WorldScene key="beach" world={BEACH_WORLD} onEnter={(branch, heading) => navigate(`/space?branch=${branch.slug}`, { state: { heading } })} />
            </div>
          </Protected>
        }
      />
      <Route
        path="/space"
        element={
          <Protected>
            <div style={{ width: '100vw', height: '100vh' }}><BranchScene /></div>
            {/* 오른쪽 위 메뉴(내 기록·친구·내 프로필·로비로·트래킹 검증·로그아웃)는 BranchScene 이 그립니다. (#70, #208) */}
          </Protected>
        }
      />
      <Route
        path="/meeting/:id"
        element={
          <Protected>
            <div style={{ width: '100vw', height: '100vh' }}><MeetingScene /></div>
          </Protected>
        }
      />
      <Route
        path="/tracking"
        element={
          <Protected>
            <HeadTrackingTest />
            <CornerLink to="/space" label="지점 공간으로" top={16} />
          </Protected>
        }
      />
      <Route
        path="/records"
        element={
          <Protected>
            <RecordsPage />
          </Protected>
        }
      />
      <Route
        path="/friends"
        element={
          <Protected>
            <FriendsPage />
          </Protected>
        }
      />
      {/* /profile 은 내 프로필, /profile/:id 는 그 사람의 프로필 */}
      <Route path="/profile" element={<Protected><ProfilePage /></Protected>} />
      <Route path="/profile/:id" element={<Protected><ProfilePage /></Protected>} />
      {/* 없는 주소는 첫 화면으로 */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

// 가방은 로그인했을 때만 (로그인·회원가입 화면에는 없음). 계정이 바뀌면 새로 읽음
function SignedInBag() {
  const { session } = useSession()
  return session ? <BagLayer key={session.user.id} /> : null
}

function App() {
  // 폰 묶기의 폰 화면(/phone/코드)은 로그인 없이 QR 로 여는 화면이라, 접속 상태·채팅·탭 양보와 상관없이 따로 그립니다. (#658)
  if (window.location.pathname === '/phone' || window.location.pathname.startsWith('/phone/')) return <PhonePage />
  // BrowserRouter: 주소창의 경로(/space 등)를 읽어 맞는 화면을 고르고, 새로고침 없이 화면을 바꿉니다.
  return (
    <BrowserRouter>
      {/* 사이트 전체 접속 상태 (친구 활동 중, 접속자 수, #176). 로그인하면 한 번만 연결합니다. */}
      <OnlineProvider>
        {/* 친구 귓속말 (#49). 접속 상태를 써서 그 안쪽에 둡니다. 로그는 여기 메모리에만 있습니다. */}
        <ChatProvider>
          {/* 같은 계정은 한 번에 한 탭만 광장·지점에 (#347). 다른 탭에 양보했으면 화면 대신 "여기서 계속하기" */}
          <TabGate>
            <AppRoutes />
            <SignedInBag />
          </TabGate>
        </ChatProvider>
      </OnlineProvider>
    </BrowserRouter>
  )
}

export default App
