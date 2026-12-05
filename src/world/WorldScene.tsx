// 광장 월드 (#315). 첫 화면입니다. 가운데 분수를 지점 건물 4채가 둘러싸고, 걸어가 건물 입구 앞에서 E를 누르면 그 지점으로 들어간다.
// (예전 로비 방 LobbyScene 을 옮겨 고친 파일. 다른 참여자·채팅·감정표현·메뉴·창은 로비 때와 같다)
//
// 배치는 world.json, 건물 자리·입구·장애물·방향 계산은 worldLogic.ts, 그리는 부품은 WorldDecor.tsx 에 있다.
// 지점 공간 파트의 Player 를 그대로 쓴다. 건물 입구 앞 자리를 Player 의 "앉는 자리"(spots)로 넘기면
// 가까이 갔을 때 onNear, E 를 누르면 onSeat 이 그 건물 번호로 불린다.
// (Player 는 "앉으면" 캐릭터를 숨기지만, 입구에 들어가면 곧바로 장면이 바뀌므로 보이지 않는다)
//
// 어느 건물이 실제로 열리는지는 DB의 branches 를 보고 정한다. 목록에 없는 건물은 준비 중이다.
// 여러 층 건물(올리브 테라스 위 이끼 정원·물결 라운지)은 입구로 1층에만 들어간다. 위층은 안의 엘리베이터로 간다.
//
// 방향: 실내는 입구가 늘 남쪽 벽이라, 들어갈 때 보던 방향에서 건물 입구 각도를 빼서 넘기고(toBranchHeading)
// 나올 때는 더한다(arrivalOf). 그래서 어느 건물에 들어가도 실내에서 안쪽을 보고 선다. (#150)
//
// 시점은 지점과 같다: 처음엔 1인칭으로 걸어 다니고, V 로 위에서 보기와 바꾼다. (#71)
// 광장은 넓어서 위에서 보기·미니맵이 전체 대신 내 둘레를 따라다니며 보여 준다.
// 하늘과 빛은 WorldSky 가 현실 시각(서울)을 따라 바꾼다(#316, 확인용 주소 ?time=21:30 · ?speed=600).
// 날씨는 실제 서울 날씨(Open-Meteo 시간별 예보, #317, 확인용 주소 ?weather=rain · snow · cloudy · clear).
//
// 같은 화면으로 세 바깥 공간(월드)을 그립니다: 광장(/), 캠빛 대학교 캠퍼스(/campus), 캠빛 해변(/beach). 무엇을 그릴지는 world(worldConfig.ts)가 정합니다.
// 월드 사이는 정문(gates)으로 오갑니다. 정문 앞에서 E 를 누르면 다른 월드로 넘어가 그쪽 정문 앞에 문을 등지고 섭니다.
//
// 벤치에서 공부하기: 광장은 DB 에서 카페 종류 지점 'plaza' 이고(0038) 벤치마다 두 자리가 그 좌석이다.
// 캠퍼스는 가운데 등불 나무 광장의 빈백이 공부 자리이고 DB 지점 'campus'(0043)의 좌석이다(벤치와 같은 방식, world.study).
// 빈 자리에서 E 를 누르면 카페처럼 DB 에 자리를 잡고(useCafeSeat) 앉아, 지점과 똑같이 좌석 공부(SeatCamera·SeatedStudy)를 한다.
// 일어나거나 광장을 떠나면 자리를 놓는다. 다른 사람에게는 앉은 모습과 공부 상태 표시등이 보인다.
// 캠퍼스의 벤치는 DB 자리가 없어 앉지 않는다(보기만).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useLocation, useNavigate } from 'react-router'
import { Player } from '../space/Player'
import { WalkCamera } from '../space/WalkCamera'
import { SeatCamera } from '../space/SeatCamera'
import { SeatViewButton } from '../space/SeatViewButton'
import { SeatedCharacter } from '../space/SeatedCharacter'
import { useSeatView } from '../space/useSeatView'
import { useBranchInfo } from '../space/useBranchInfo'
import { useMySeat } from '../space/useMySeat'
import SeatTimeCorner from '../kiosk/SeatTimeCorner' // 남은 시간·자리 잃음 안내 (#38, #341)
import { useCafeSeat } from '../space/useCafeSeat'
import { CafeConflictDialog } from '../space/CafeConflictDialog'
import type { PresenceStatus } from '../space/status'
import { SeatedStudy } from '../study/SeatedStudy'
import type { MyTracking } from '../study/SeatedStudy'
import { headAngles, nextEyesClosed } from '../tracking/faceSync'
import { characterArms } from '../tracking/armLogic'
import type { Direction } from '../tracking/armLogic'
import { LevelUpCard } from '../level/LevelUpCard'
import { TopDownCamera } from '../space/TopDownCamera'
import { Minimap } from '../space/Minimap'
import { useShowMinimap } from '../menu/minimapSetting'
import { FpsProbe, PerfReadout } from '../space/PerfReadout'
import { OpsFpsProbe } from '../ops/OpsFpsProbe'
import { useShowPerf } from '../menu/perfSetting'
import type { Perf } from '../space/PerfReadout'
import { useSession } from '../auth/useSession'
import { InfoPanel } from '../menu/InfoPanel'
import { SceneMenu } from '../menu/SceneMenu'
import { QuickSeatControl } from '../quickseat/QuickSeat'
import { useQuickSeatArrival } from '../quickseat/useQuickSeat'
import { PLAZA_CAMPFIRE_KEY } from '../quickseat/places'
import { EXPIRED_NOTE } from '../quickseat/quickSeatLogic'
import type { PanelView } from '../menu/panelTypes'
import { panelKey } from '../menu/panelTypes'
import { useMenuShortcuts } from '../menu/useMenuShortcuts'
import { getKeymap, keyLabel, useKeymap } from '../menu/keymap'
import { isShortcut } from '../menu/shortcuts'
import { supabase } from '../lib/supabase'
import { useMyAvatar } from '../profile/useMyAvatar'
import { FirstCharacterDialog } from '../profile/FirstCharacterDialog'
import { passageOf } from '../space/passage'
import { useWalkView } from '../space/useWalkView'
import { useParticipants } from '../realtime/useParticipants'
import { mergeLiveStates } from '../realtime/liveStates'
import { useBotPeers } from '../bots/useBotPeers'
import { useChannel } from '../realtime/useChannel'
import { useChannelUi } from '../realtime/useChannelUi'
import { OtherParticipants } from '../realtime/OtherParticipants'
import type { FlickPort, PlayPort, PresenceState } from '../realtime/participants'
import { SEND_INTERVAL_MS } from '../realtime/participants'
import { workerInterval } from '../lib/workerInterval'
import { PowerSaveView } from '../study/PowerSaveView'
import { relayUrl } from '../realtime/relayLink'
import { useFlick, useFlickShake } from '../friends/useFlick'
import { getFlickReceiving } from '../menu/flickSetting'
import { currentCondition } from '../study/condition'
import { useOnlinePlace } from '../realtime/onlineContext'
import { ChatOverlay } from '../chat/ChatOverlay'
import { EmoteControls } from '../space/EmoteControls'
import { newEmoteState } from '../space/emotes'
import { BENCH_SEAT_BASE, BOARD_NO, REST_NO_BASE, WORLD_FROM, arrivalOf, benchSeatNumber, gateCrossed, gateViewSpan, spotKindOf, toBranchHeading } from './worldLogic'
import { PLAZA_WORLD, computedOf, worldOf } from './worldConfig'
import type { WorldConfig } from './worldConfig'
import { topic, toward } from '../lib/josa'
import { Building, Fence, Ground, Lamps } from './WorldDecor'
import { Fountain } from './Fountain'
import { Garden, GardenBenches, LushTrees } from './Garden'
import { CampusGateView } from './CampusGateView'
import { CampusStadium } from './CampusStadium'
import { CampusTrees } from './CampusTrees'
import { NightFill, StringLights } from './StreetLights'
import { ShopInteriors } from './ShopInteriors'
import { SoccerPitch, Walks } from './CampusField'
import { SoccerBall } from './SoccerBall'
import { drumView } from './shopGlass'
import { Beanbags, CampusBuildingTrim, GateBackdrop, Mats, UniversityGate } from './CampusDecor'
import { CampusCourt } from './CampusCourt'
import { MainGate } from './CampusHall'
import { CampusProps, GardenOrbs } from './CampusProps'
import { orbSpots } from './walkLogic'
import { LanternCourtyard } from './LanternTree'
import { Campfire } from './Campfire'
import { MARSHMALLOW, eatLine, stallOrderSpot } from './campfireLogic'
import { DrinkInView } from '../space/HeldDrink'
import { drinkLine, heldItem, heldToast, setHeldItem, useEatKey } from '../space/heldItem'
import type { MenuItem } from '../space/baristaLogic'
import { WorldSky } from './WorldSky'
import { CitySkyline } from './CitySkyline'
import { BeachGate, BeachGateView, BeachScenery } from './BeachScenery'
import { Signposts } from './Signposts'
import { BeachSeats } from './BeachSeats'
import { BeachLights } from './BeachLights'
import { BeachShells } from './BeachShells'
import { BeachBridge } from './BeachBridge'
import { SandSteps } from './SandSteps'
import { waveLevel } from './beachLogic'
import { AmbienceControl } from '../space/AmbienceControl'
import { useNearSounds } from './useNearSounds'
import { FortunePanel } from './FortunePanel'
import { signOfBirthday } from './starLogic'
import { useMyBirthday } from '../profile/useMyBirthday'
import { useWorldWeather } from './useWorldWeather'
import { useFollowArrival } from '../friends/useFollow'
import type { Teleport } from '../friends/useFollow'
import { useChat } from '../chat/chatContext'
import { useStandConfirm } from '../study/useStandConfirm'
import { SkyTimePanel } from './SkyTimePanel'
import { useAim } from '../space/useAim'
import { aimWins } from '../space/aimLogic'
import type { AimTarget } from '../space/aimLogic'
import { RankingBoard } from './RankingBoard'
import { SandBar, SandCamera, SandMarks, SandPad } from './SandWriting'
import { startBoard, useSandMarks } from './useSandMarks'
import type { SandBoard } from './useSandMarks'
import { canWrite } from './sandLogic'
import { RankingPanel } from '../ranking/RankingPanel'
import { PortraitStudio } from '../ranking/PortraitStudio'
import { useRanking } from '../ranking/useRanking'
import { BOARD_TOP, REFRESH_MS } from '../ranking/rankingLogic'
import { usePortraits } from '../ranking/usePortraits'
import { useMyTitle } from '../level/useMyTitle'
import { sharedLevel } from '../level/levelLogic'
import { STUDY_ON_PC, useIsTouch } from '../space/useIsTouch'
import { TouchControls } from '../space/TouchControls'

const NO_KIOSK = { x: 1000, z: 1000 } // 광장에는 키오스크가 없다. 아래 Player 주석 참고
const TOP_VIEW_SPAN = 30 // 위에서 보기: 내 둘레 이 거리(m)
const MINIMAP_SPAN = 40 // 미니맵: 내 둘레 이 거리(m)

const initialPerf: Perf = { fps: null, minFps: null, transitionMs: null }

type Branch = { id: number; slug: string; name: string }

// 열린 지점 목록 (DB branches.is_open)
const fetchOpenBranches = () => supabase.from('branches').select('id, slug, name').eq('is_open', true)

type Props = {
  onEnter: (branch: Branch, heading: number) => void // heading: 실내에서 볼 방향 (건물 입구 각도를 뺀 값, #150)
  world?: WorldConfig // 어느 바깥 공간인지 (없으면 광장)
}

export default function WorldScene({ onEnter, world = PLAZA_WORLD }: Props) {
  // 이 월드의 배치와 미리 계산한 값 (월드마다 한 번만 계산해 둠, worldConfig.computedOf)
  const PLAZA = world.layout
  const { placed: PLACED, gates: GATES, rests: REST_SPOTS, studySpots: BENCH_SPOTS, campfireSpots: CAMPFIRE_SPOTS, obstacles: OBSTACLES, cameraBlockers: CAMERA_BLOCKERS, entries: ENTRIES, litLamps: LIT_LAMPS } = computedOf(world)
  const navigate = useNavigate()
  const [near, setNear] = useState<number | null>(null)
  const [branches, setBranches] = useState<Branch[] | null>(null)
  const [message, setMessage] = useState('')
  // 앉아 있는 쉬는 자리 번호 (캠퍼스 쿼드의 돗자리·빈백). 기록 없이 쉬기만 합니다. 서 있으면 null
  const [seat, setSeat] = useState<number | null>(null)
  // 공부 자리 (광장 벤치·캠퍼스 등불나무 테이블): 자리 번호는 BENCH_SEAT_BASE 초과(spotKindOf 'bench')
  const benchSeated = seat !== null && spotKindOf(seat) === 'bench'
  const { info: plazaInfo } = useBranchInfo(world.study.slug) // 0038(광장)·0043(캠퍼스) 실행 전이면 null (앉을 수 없음)
  const plazaId = plazaInfo?.kind === 'cafe' ? plazaInfo.id : null
  const channel = useChannel(world.channel) // 이 공간의 어느 채널에 들어갈지. 채널은 카페까지 이어지는 세계 (#442, #481)
  const { mySeat, sessionId, setMySeat } = useMySeat(plazaId ?? -1, channel.no)
  const cafe = useCafeSeat(plazaId, benchSeated, setMySeat, 'thisBranch', channel.no) // 이 월드의 공부 자리만 정리 (다른 기기의 카페 자리는 그대로)
  const [studyStatus, setStudyStatus] = useState<PresenceStatus>('idle') // 벤치에 앉아 있을 때의 집중 상태
  const [studyDialogOpen, setStudyDialogOpen] = useState(false) // 공부 시작 창이 떠 있는지 (중지 중 포함)
  const [studyPaused, setStudyPaused] = useState(false) // 공부 중지 중 (#236)
  const [powerSave, setPowerSaveActive] = useState(false) // 절전 모드 중 (#647). 3D 를 멈추고 절전 화면을 덮음
  const myTracking = useRef<MyTracking | null>(null) // 앉아 있는 동안 내 트래킹 (고개·눈·팔을 다른 참여자에게)
  const myEyesClosed = useRef(false)
  const handleTracking = useCallback((tracking: MyTracking | null) => {
    myTracking.current = tracking
  }, [])
  // 처음엔 1인칭. V 로 바꾸면 지점에 다녀와도 유지합니다. (useWalkView)
  const [view, setView] = useWalkView()
  const touch = useIsTouch() // 폰 화면 조작 (#377)
  // 지점에서 나왔으면 그 건물 입구 앞에 건물을 등지고 섭니다(#150). 주소로 바로 들어오면 분수 남쪽 시작 위치.
  const location = useLocation()
  const [arrival] = useState(() => {
    const { from, heading } = passageOf(location.state)
    return arrivalOf(PLAZA, PLACED, from, heading)
  })
  const pos = useRef({ x: arrival.spawn.x, z: arrival.spawn.z }) // 1인칭 카메라·위에서 보기·미니맵이 따라갈 내 위치
  const heading = useRef(arrival.heading) // 1인칭에서 바라보는 방향
  const bodyHeading = useRef(arrival.heading) // 몸이 바라보는 방향 (위에서 보기에서도 맞음). 입구에 들어갈 때 넘깁니다.
  const [locked, setLocked] = useState(false) // 1인칭에서 마우스가 잠겨 있는지 (마우스로 바라보는 중, #73)
  // 광장 위에 띄운 창(내 기록·친구·프로필). 페이지를 옮기지 않아 닫으면 서 있던 위치가 그대로입니다. (#70)
  const [panel, setPanel] = useState<PanelView | null>(null)
  const showMinimap = useShowMinimap() // 설정 → 화면·마우스 (기본 꺼짐)
  // 오늘의 별자리 운세 창 (#321): 밤하늘에서 조준점으로 고르고 E 를 누른 별자리 id
  const [fortune, setFortune] = useState<string | null>(null)
  // 공부 시간 순위 창 (#59): 게시판 앞에서 E
  const [rankingOpen, setRankingOpen] = useState(false)
  // 축구공·모래 글씨 통로 (#473). 중계 서버를 쓰면 위치 방으로 주고받고, 아니면(실험 배포) 각자 Supabase 방
  const playPort = useRef<PlayPort>({ send: null, listeners: new Set() })
  const playRef = relayUrl() ? playPort : undefined
  const sand = useSandMarks(!!PLAZA.beach, channel.no, playRef) // 해변 모래 글씨·그림 (같은 채널 사람에게 보임, #481)
  const [sandBoard, setSandBoard] = useState<SandBoard | null>(null) // 지금 쓰는 판 (쓰는 동안 움직이지 않음)
  const nearSounds = useNearSounds(pos, PLAZA.campfire, PLAZA.fountain) // 캠프파이어·분수 소리 켜기·음량 (들리는 곳에서만 막대)
  const [skyTimeOpen, setSkyTimeOpen] = useState(false) // 팀 전용 하늘 조절판(시간·날씨). 창이 아니라 캐릭터는 그대로 움직임
  // 바로 앉기 (#116): 메뉴의 "바로 앉기"가 부를 함수(QuickSeatControl 이 채움)와 공간 고르는 창이 떠 있는지
  const quickStart = useRef<(() => void) | null>(null)
  const [quickOpen, setQuickOpen] = useState(false)
  const { model: myModel, chosen: avatarChosen, save: saveAvatar } = useMyAvatar() // 내 프로필에서 고른 캐릭터 (#131). 읽기 전에는 null
  const firstCharacter = avatarChosen === false // 캐릭터를 한 번도 고르지 않음 → 처음 고르는 창 (#146)
  const overlay = sandBoard !== null || fortune !== null || rankingOpen || cafe.conflict !== null || studyDialogOpen || firstCharacter || quickOpen // 광장 위에 창이 떠 있음 (메뉴 창 panel 과 따로)
  // 들고 있는 것 (카페 음료·빵, 캠프파이어 마시멜로). 지점 화면과 같은 기억(heldItem)이라 카페에서 받은 것도 들고 나옴
  const [holding, setHoldingState] = useState(heldItem)
  const setHolding = (item: MenuItem | null) => {
    setHeldItem(item)
    setHoldingState(item)
  }
  // 마시멜로 가판대 (캠프파이어 옆): 키오스크 자리를 빌려 앞에서 E 로 받음 (카페 주문과 같은 방식). 판매원 말풍선·동작
  const stall = PLAZA.campfire?.stall
  const [nearStall, setNearStall] = useState(false)
  const [vendor, setVendor] = useState<{ say: string | null; seq: number }>({ say: null, seq: 0 })
  const [toastName, setToastName] = useState('') // 들고 있는 마시멜로 굽기 이름 (안내 글자)
  const [greetedStall, setGreetedStall] = useState(false)
  if (stall && nearStall !== greetedStall) {
    setGreetedStall(nearStall)
    setVendor((v) => ({ say: nearStall ? '마시멜로 구워 드실래요? 🔥' : null, seq: nearStall ? v.seq + 1 : v.seq }))
  }
  const buyMarshmallow = () => {
    setHolding(MARSHMALLOW)
    setVendor((v) => ({ say: '여기요! 불 가까이서 천천히 구워 드세요 🍡', seq: v.seq + 1 }))
  }
  const eatTimer = useRef<number | null>(null)
  const eat = (item: MenuItem) => {
    const line = item.food === 'marshmallow' ? eatLine(heldToast()) : drinkLine(item)
    setHeldItem(null)
    setHoldingState(null)
    setMessage(line)
    if (eatTimer.current !== null) window.clearTimeout(eatTimer.current)
    eatTimer.current = window.setTimeout(() => setMessage(''), 3000)
  }
  useEffect(() => () => {
    if (eatTimer.current !== null) window.clearTimeout(eatTimer.current)
  }, [])
  useEatKey(holding, panel !== null || overlay, eat)
  // 조준점이 가리키는 사람·별자리 (#354): 1인칭으로 서 있고 창이 없을 때만. 앉아 있으면 E 는 일어나기뿐
  const aim = useAim()
  const { set: setAim } = aim
  const aimOn = view === 'first' && seat === null && panel === null && !overlay
  const aimPerson = useCallback((t: AimTarget | null) => setAim('person', t), [setAim])
  const aimSign = useCallback((t: AimTarget | null) => setAim('sign', t), [setAim])
  const openAim = (t: AimTarget) => (t.kind === 'person' ? setPanel({ kind: 'profile', userId: t.id }) : setFortune(t.id))
  const [perf, setPerf] = useState<Perf>(initialPerf) // 측정용 FPS
  const showPerf = useShowPerf() // 설정 → 화면·마우스 (기본 꺼짐)
  const { session } = useSession()
  // 내 칭호 (꽃 피는 칭호). 공개 범위가 '모두'일 때만 다른 참여자에게 단계를 보냅니다(sharedLevel).
  const myTitle = useMyTitle(session?.user.id)
  // 벤치에서 공부하는 동안 오른 단계와 끝난 공부 시간 (지점 화면과 같은 방식)
  const [liveLevel, setLiveLevel] = useState(0)
  const [titleDoneMs, setTitleDoneMs] = useState(0)
  const [levelUp, setLevelUp] = useState<number | null>(null) // 축하 카드에 띄울 단계
  const myLv = sharedLevel(myTitle.visibility, Math.max(myTitle.level, liveLevel))
  const titleBaseSeconds = myTitle.savedSeconds === null ? null : myTitle.savedSeconds + titleDoneMs / 1000
  const handleLevelUp = useCallback((level: number) => {
    setLiveLevel((v) => Math.max(v, level))
    setLevelUp(level)
  }, [setLiveLevel, setLevelUp])
  const handleRunEnd = useCallback((ms: number) => setTitleDoneMs((v) => v + ms), [setTitleDoneMs])
  // 내 생일 → 내 별자리 (#321). 밤하늘에서 금색으로 보여 줍니다. 생일이 없으면 null
  const { birthday } = useMyBirthday(session?.user.id)
  const mySign = birthday ? signOfBirthday(birthday.month, birthday.day) : null
  const weather = useWorldWeather() // 실제 서울 날씨 (#317). ref 라 받아도 다시 그리지 않음
  // 광장에 있는 다른 참여자 (실시간, #166). 내 위치·방향은 매 프레임 바뀌므로 ref 에 담아 두면 훅이 주기적으로 보냅니다.
  // 실시간 방 이름은 예전 로비와 같은 LOBBY_CHANNEL 그대로입니다(experiment 와 어긋나지 않게).
  const me = useRef<PresenceState | null>(null)
  // 감정표현 (#162): Player 가 동작하고, 1인칭 카메라는 그동안 앞으로 빠져 나를 비춥니다.
  const emote = useRef(newEmoteState())
  const suspendLook = useRef(false) // 감정표현 바퀴를 고르는 동안 마우스로 시점이 돌지 않게
  const sitSpots = [...REST_SPOTS, ...BENCH_SPOTS] // 앉은 친구의 자리 위치 (React 컴파일러가 바뀔 때만 새로 만듦)
  const flickPort = useRef<FlickPort>({ receive: () => {}, send: null }) // 딱밤 신호 통로 (#304)
  const [condition] = useState(() => currentCondition(location.search))
  const real = useParticipants(channel.room, me, false, undefined, undefined, undefined, flickPort, channel.fullRef, playRef)
  // 같이 공부하는 봇 (#50): DB 가 자리를 잡은 봇을 실제 참여자 목록에 이어 붙입니다. 봇은 1채널에만 앉습니다.
  // 그래서 빈자리·접속 인원·프로필 창·조준·딱밤이 사람과 똑같이 봇에도 적용됩니다.
  const bots = useBotPeers({
    enabled: condition === 'visible',
    slug: world.study.slug,
    channel: channel.no,
    spotOf: (seatNumber) => BENCH_SPOTS.find((s) => s.no === BENCH_SEAT_BASE + seatNumber),
  })
  const others = useMemo(() => (bots.others.length === 0 ? real.others : [...real.others, ...bots.others]), [real.others, bots.others])
  const live = useMemo(() => mergeLiveStates(real.live, bots.live), [real.live, bots.live])
  // 다른 사람들의 지금 위치 (감정표현 카메라가 사람 뒤로 가서 내가 가려지지 않게). 위치는 live 에서 그때그때 읽음
  const otherSpots = useCallback(() => others.flatMap((o) => live.get(o.userId) ?? []), [others, live])
  // 벤치에서 공부하는 집중 상태가 바뀌면 화면 그리기를 기다리지 않고 바로 보낼 상태에 넣습니다(지점 화면과 같음).
  // 같은 창의 다른 탭으로 가면 크롬이 화면 그리기를 멈춰, 떠나기 직전 초록불이 계속 나가던 문제를 막습니다.
  useEffect(() => {
    if (me.current) me.current = { ...me.current, status: benchSeated ? studyStatus : 'idle' }
  }, [benchSeated, studyStatus])
  // 딱밤 (#304): 벤치에서 빨간불인 친구 바로 옆에서 조준하고 Q. 조준이 켜져 있을 때만(서 있고 1인칭, 창 없음)
  const flick = useFlick({ myId: session?.user.id, others, live, spots: sitSpots, me, port: flickPort, aim: aimOn ? aim.target : null, emoteRef: emote, disabled: !aimOn })
  const shakeBox = useFlickShake(flick.hit?.at ?? null)

  // 친구 따라가기·부르기: 요청이 있으면 친구 옆으로 옮김 (src/friends/useFollow)
  const teleport = useRef<Teleport | null>(null)
  const chat = useChat()
  const stand = useStandConfirm() // 벤치 등에서 공부 중 E로 일어나면 "공부를 끝낼까요?" (#558)
  // 채널 표시·입장 대기·친구 채널 창과 따라가기 설정 (#442, #481. 카페 화면과 같이 씀)
  const channelUi = useChannelUi({ channel, place: world.place, seated: seat !== null, myId: session?.user.id ?? null, showBadge: condition === 'visible' })
  useFollowArrival({
    ...channelUi.arrival,
    others,
    live,
    spots: sitSpots,
    obstacles: OBSTACLES,
    bounds: PLAZA.size,
    teleportRef: teleport,
    onArrive: (friendId, reason, found, nickname) => {
      if (!found) {
        chat?.note('친구 위치를 찾지 못해 입구로 왔어요.')
        return
      }
      chat?.note(`${nickname ?? '친구'} 님 옆으로 왔어요.`)
      chat?.tellArrived(friendId, reason)
    },
  })
  // 캐릭터 숨김 모드(실험 B 조건)면 광장에서도 다른 참여자를 그리지 않습니다. (condition 은 위 채널 화면에서 먼저 정함)
  // 사이트 전체 접속 상태에 "광장에 있음"(내부 이름은 lobby 그대로)으로 표시하고, 전체 접속자 수를 읽습니다. (#176)
  useOnlinePlace(world.place)
  const onlineCount = channelUi.count // 내 채널 인원 (#643). 채널 배지와 같은 값
  // 오른쪽 위 버튼 단축키 R·F·P (#205)
  useMenuShortcuts({ myId: session?.user.id ?? null, panel, setPanel, disabled: overlay })
  const panelRef = useRef<unknown>(panel) // V 키 처리(한 번만 등록)에서 최신 값을 읽기 위해. 운세·순위 창이 떠 있어도 막음
  useEffect(() => {
    panelRef.current = panel ?? (overlay || null)
  }, [panel, overlay])
  // 게시판 판의 오늘 1~3위 (#59). 들어올 때 읽고 5분마다 다시 읽습니다. 로그인 전에는 읽지 않음
  const { ranking: todayRanking } = useRanking('today', { refreshMs: REFRESH_MS, enabled: !!session })
  const boardPhotos = usePortraits((todayRanking?.top ?? []).slice(0, BOARD_TOP).map((r) => r.id)) // 게시판 1~3등 캐릭터 얼굴

  // V 키로 시점을 바꿉니다. 글자를 입력하는 중이면 무시합니다.
  // 앉아 있으면 좌석 카메라(SeatCamera)가 같은 키로 좌석 시점을 바꾸므로 여기서는 건드리지 않습니다(#436).
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== getKeymap().view || e.repeat || panelRef.current || seat !== null) return // 1인칭 ↔ 위에서 보기 (키는 설정에서 바꿈, #250)
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      setView((v) => (v === 'top' ? 'first' : 'top'))
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [setView, seat])

  // 바로 앉기 키 (#116, 기본 Z). 메뉴의 "바로 앉기"와 같은 조건(컴퓨터, 서 있음, 다른 창 없음)에서만
  useEffect(() => {
    if (touch || seat !== null) return
    const down = (e: KeyboardEvent) => {
      if (e.code !== getKeymap().quickSeat || !isShortcut(e) || panelRef.current) return
      if (document.pointerLockElement) document.exitPointerLock() // 최애 공간이 없으면 고르는 창이 뜨므로 커서를 보이게
      quickStart.current?.()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [touch, seat])

  const loadBranches = useCallback(async () => {
    const { data, error } = await fetchOpenBranches()
    if (error) {
      setMessage(`지점 목록을 불러오지 못했습니다: ${error.message}`)
      return [] as Branch[]
    }
    const list = (data ?? []) as Branch[]
    setBranches(list)
    return list
  }, [setMessage, setBranches])
  // 들어오자마자 한 번 읽어 둡니다. 광장은 넓어서, 안 연 건물 문이 E 를 누르기 전까지 초록으로 보이면
  // 멀리서 걸어간 뒤에야 "준비 중"을 알게 됩니다. 못 읽었으면 조용히 두고, E 를 누를 때 tryEnter 가 다시 읽어 안내합니다.
  useEffect(() => {
    let cancelled = false
    void fetchOpenBranches().then(({ data, error }) => {
      if (!cancelled && !error) setBranches((data ?? []) as Branch[])
    })
    return () => {
      cancelled = true
    }
  }, [])

  // 들어갈 수 있는 건물인지 확인하고 들어간다. 목록을 아직 안 읽었으면 이때 읽는다.
  // 여러 층 건물도 입구로는 1층(건물 slug)에만 들어갑니다. 위층은 안의 엘리베이터로.
  async function tryEnter(no: number | null) {
    if (no === null) return
    // E 를 누른 순간 보던 방향. 입구 앞에서 몸이 돌거나 지점 목록을 읽는 동안 바뀌기 전에 붙잡아 둔다. (#150)
    const enteringHeading = bodyHeading.current
    const b = PLACED.find((p) => p.no === no)
    if (!b) return
    const list = branches ?? (await loadBranches())
    const found = list.find((x) => x.slug === b.slug)
    if (!found) {
      setMessage(`${topic(b.name)} 아직 준비 중입니다.`)
      return
    }
    setMessage('')
    onEnter(found, toBranchHeading(enteringHeading, b.spec.facing))
  }

  const handleFps = (fps: number, warm: boolean) => {
    setPerf((p) => ({ ...p, fps, minFps: warm ? Math.min(p.minFps ?? fps, fps) : p.minFps }))
  }

  // 열린 건물인지. 목록을 아직 못 읽었으면 열린 것으로 보고, E 를 누를 때 tryEnter 가 다시 확인합니다.
  const isOpen = (slug: string) => branches === null || branches.some((x) => x.slug === slug)
  // 안 연 건물 입구에서는 Player 가 입구 자리에 앉히지(숨기지) 않게 하고 "준비 중"만 띄웁니다.
  // (앉히면 캐릭터가 사라지고 E 를 다시 누를 때까지 움직일 수 없음)
  // 게시판 앞 자리도 "앉을 수 없는 자리"로 두어, E 를 누르면 blockedEnter 에서 순위 창을 엽니다(캐릭터가 앉거나 숨지 않음).
  // 벤치 자리도 앉기 전에 DB 에 자리를 잡아야 하므로 false 로 두고, E 를 누르면 blockedEnter 에서 잡습니다(카페와 같음).
  const canEnter = (no: number) => {
    if (spotKindOf(no) === 'board' || spotKindOf(no) === 'bench') return false
    if (spotKindOf(no) !== 'building') return true // 정문·쉬는 자리
    const b = PLACED.find((p) => p.no === no)
    return !b || isOpen(b.slug)
  }
  // 정문: 다른 월드로 넘어갑니다. 그쪽에서 이 월드로 오는 정문 앞에 문을 등지고 섭니다(arrivalOf 의 'world:…').
  // E 를 누르거나, 문 사이로 걸어 들어가면(onMove 의 gateCrossed) 넘어갑니다. 한 번만 넘어가게 붙잡아 둡니다.
  const passing = useRef(false)
  const goGate = (no: number) => {
    const g = GATES.find((x) => x.no === no)
    if (!g || passing.current) return
    passing.current = true
    navigate(worldOf(g.spec.to).path, { state: { from: WORLD_FROM + world.id, heading: bodyHeading.current } })
  }
  // 자리에서 E: 건물이면 그 지점으로, 정문이면 다른 월드로, 쉬는 자리면 앉음(일어나면 null)
  const handleSeat = (no: number | null) => {
    if (no === null) {
      if (benchSeated) cafe.leave() // 벤치에서 일어나면 자리를 놓습니다
      setSeat(null)
      setStudyStatus('idle')
      return
    }
    const kind = spotKindOf(no)
    if (kind === 'gate') goGate(no)
    else if (kind === 'rest' || kind === 'bench') setSeat(no)
    else void tryEnter(no)
  }
  // 쉬는 자리 이름 (안내 글자)
  const restKind = (no: number) => PLAZA.rests?.[no - REST_NO_BASE]?.kind
  const seatSpot = REST_SPOTS.find((r) => r.no === seat) ?? BENCH_SPOTS.find((s) => s.no === seat)
  const seatView = useSeatView() // 앉았을 때 시점 (#436). 3인칭이면 내 캐릭터를 앉은 모습으로 그림. 광장은 벽이 없어 카메라를 당기지 않음
  // 다른 참여자가 앉아 있는 벤치 자리에는 앉을 수 없습니다.
  const taken = new Set(others.map((p) => p.seat).filter((no): no is number => no !== null))
  const freeSpots = [...ENTRIES, ...BENCH_SPOTS.filter((s) => !taken.has(s.no))]
  // 바로 앉기 (#116): 요청을 들고 왔으면 빈자리 하나에 바로 앉습니다 (폰은 구경만이라 제외).
  // 캠리단길은 벤치(world.id)와 캠프파이어 통나무(PLAZA_CAMPFIRE_KEY)를 따로 고릅니다
  const campfireNos = new Set(CAMPFIRE_SPOTS.map((s) => s.no))
  useQuickSeatArrival({
    spots: {
      [world.id]: BENCH_SPOTS.filter((s) => !taken.has(s.no) && !campfireNos.has(s.no)),
      ...(CAMPFIRE_SPOTS.length > 0 ? { [PLAZA_CAMPFIRE_KEY]: CAMPFIRE_SPOTS.filter((s) => !taken.has(s.no)) } : {}),
    },
    ready: plazaId !== null && channel.room !== null && !touch,
    seatNoOf: benchSeatNumber,
    claim: cafe.claim,
    teleportRef: teleport,
    onResult: (ok) => {
      if (!ok) setMessage(`${world.study.label} 자리가 모두 찼어요. 다른 곳을 골라 주세요.`)
    },
    onExpired: () => setMessage(EXPIRED_NOTE),
  })
  const acts = (no: number) => canEnter(no) || no === BOARD_NO || (spotKindOf(no) === 'bench' && !touch && plazaId !== null)
  const blockedEnter = (no: number) => {
    if (spotKindOf(no) === 'bench') {
      if (touch) setMessage(STUDY_ON_PC) // 폰은 구경만 (#377). 벤치는 공부 자리
      else if (plazaId === null) setMessage(`${world.study.label} 자리를 아직 쓸 수 없어요. 잠시 뒤 다시 해 주세요.`) // 광장(0038)·캠퍼스(0043) 지점을 못 읽음
      else void cafe.claim(benchSeatNumber(no), no)
      return
    }
    if (no === BOARD_NO) {
      if (panel === null && !overlay) setRankingOpen(true)
      return
    }
    const b = PLACED.find((p) => p.no === no)
    if (b) setMessage(`${topic(b.name)} 아직 준비 중입니다.`)
  }

  const nearBuilding = PLACED.find((b) => b.no === near)
  const nearGate = GATES.find((g) => g.no === near)
  // 해변에서 모래에 쓰기 시작. 서서 1인칭일 때 모래 위에서만
  useEffect(() => {
    if (!PLAZA.beach) return
    const down = (e: KeyboardEvent) => {
      if (e.code !== getKeymap().sand || e.repeat || panelRef.current || seat !== null || view !== 'first' || !PLAZA.beach) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (!canWrite(pos.current, heading.current, PLAZA.beach, PLAZA.size)) {
        setMessage('모래 위에서 바다·산책로가 아닌 쪽을 보고 쓸 수 있어요')
        return
      }
      if (document.pointerLockElement) document.exitPointerLock()
      setMessage('')
      setSandBoard(startBoard(pos.current, heading.current))
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [PLAZA, seat, view])

  // 안내 문구에 보일 키 글자 (설정에서 바꾼 키를 따라감, #250)
  const keymap = useKeymap()
  const K = { view: keyLabel(keymap.view), interact: keyLabel(keymap.interact), emoteWheel: keyLabel(keymap.emoteWheel), recenter: keyLabel(keymap.recenter), flick: keyLabel(keymap.flick) }
  // 들고 있으면 안내 끝에 먹기 키 (마시멜로는 굽기 정도도)
  const eatHint = holding ? ` · ${keyLabel(keymap.eat)} ${holding.food === 'marshmallow' ? `먹기 (${toastName || '생 마시멜로'})` : holding.food ? '먹기' : '마시기'}` : ''
  const viewHint = touch
    ? view === 'top' ? '👁 1인칭으로' : '오른쪽을 끌어 둘러보기 · 👁 위에서 보기'
    : view === 'top' ? `${K.view} 1인칭으로` : locked ? `Esc 커서 보이기 · ${K.view} 위에서 보기` : `클릭해서 둘러보기 · ${K.view} 위에서 보기`
  const wasd = touch ? '' : 'WASD·' // 앉아 있을 때 안내: 폰은 화면 끌기만
  // 이 자리 앞에서 E 가 할 일이 있는지: 입장·정문·쉬는 자리, 게시판 열기, 벤치 자리 잡기(PC). 문 닫은 건물은 안내만이라 아님
  // 할 일이 있으면 조준한 사람·별자리보다 먼저 (#408, Player 와 같은 규칙)
  const placeReady = near !== null && acts(near)
  const goal = PLAZA.beach ? `비치체어로 가세요 · ${keyLabel(keymap.sand)} 모래에 쓰기` : '건물 입구로 가세요'
  const hint = panel || cafe.conflict
    ? ''
    : studyPaused
      ? `⏸ 중지 중 · 다시 시작을 누르면 이어서 공부해요 · ${K.interact} 일어나기`
    : cafe.message
      ? cafe.message
    : aimOn && aim.target && aimWins(placeReady, true)
      ? aim.target.kind === 'person'
        ? flick.target
          ? `${aim.target.name} · ${K.flick} 딱밤 · ${K.interact} 프로필 보기`
          : `${aim.target.name} · ${K.interact} 프로필 보기`
        : `${aim.target.name} · ${K.interact} 오늘의 운세`
    : nearStall && stall
      ? `마시멜로 가판대 · ${K.interact} 받기 (무료)`
    : benchSeated
      ? `${world.study.label} · ${wasd}끌어서 둘러보기 · ${K.recenter} 정면 보기 · ${K.interact} 일어나기${eatHint}`
    : near !== null && spotKindOf(near) === 'bench'
      ? `${world.study.label} · ${K.interact} 앉아서 공부하기`
    : near === BOARD_NO
      ? `순위 게시판 · ${K.interact} 보기`
    : seat !== null
      ? `${restKind(seat) === 'mat' ? '돗자리' : '빈백'} · 쉬는 중 · 끌어서 둘러보기 · ${K.interact} 일어나기`
    : near !== null && spotKindOf(near) === 'rest'
      ? restKind(near) === 'mat'
        ? `돗자리 · ${K.interact} 앉기`
        : `빈백 · ${K.interact} 눕기`
    : nearGate
      ? `${toward(worldOf(nearGate.spec.to).title)} 가는 문 · ${K.interact} 지나가기` // 현판 글자가 아니라 행선지로
    : nearBuilding
      ? nearBuilding.floors.length > 1
        ? `${nearBuilding.name} · ${K.interact} 입장 (위층은 안에서 엘리베이터)`
        : `${nearBuilding.name} · ${K.interact} 입장`
      : touch
        ? `조이스틱으로 움직여 ${goal}\n끝까지 밀면 달리기 · ${viewHint}` // 할 일 한 줄, 조작 키는 다음 줄
        : `WASD로 움직여 ${goal}${eatHint}\nShift 달리기 · ${K.recenter} 점프 · ${K.emoteWheel} 감정표현 · ${viewHint}`

  // Player 가 매 프레임 알려 주는 위치로 내 상태를 갱신합니다. 절전 모드에서는 보내는 간격마다 직접 부릅니다(아래).
  const handleMove = (x: number, z: number, h: number) => {
    pos.current.x = x
    pos.current.z = z
    bodyHeading.current = h
    // 문 사이로 걸어 들어가면 다른 월드로 (앉아 있거나 창이 떠 있으면 아님)
    if (seat === null && panel === null) {
      const crossed = GATES.find((g) => gateCrossed(g, x, z))
      if (crossed) goGate(crossed.no)
    }
    // 쉬는 자리·벤치에 앉았으면 그 번호를 보내 다른 사람 화면에도 앉은 모습으로.
    // 벤치에서 공부 중이면 집중 상태와 고개·눈(얼굴을 찾았을 때)·팔도 싣습니다(지점 화면과 같음). 그 밖에는 공부 전(idle).
    // 서서 감정표현 중이면 같이 실어 보냅니다. (#162) 점프 번호도.
    if (!session) return
    const tracking = benchSeated ? myTracking.current : null
    const face = tracking?.face.current ?? null
    const angles = face ? headAngles(face, false) : null
    myEyesClosed.current = face ? nextEyesClosed(myEyesClosed.current, face) : false
    // 절전 모드에서는 팔을 보내지 않습니다(1초에 한 번 인식이라 끊겨 보임). 다른 사람 화면에서는 팔을 내린 기본 자세 (#647)
    const arms = tracking && !powerSave ? characterArms(tracking.arms.current, false) : null
    const vec = (d: Direction | null): [number, number, number] | null => (d ? [d.x, d.y, d.z] : null)
    const e = emote.current
    me.current = {
      userId: session.user.id,
      x,
      z,
      h,
      seat,
      status: benchSeated ? studyStatus : 'idle',
      ...(angles ? { head: [angles.yaw, angles.pitch, angles.roll], eyes: myEyesClosed.current } : {}),
      ...(arms ? { arms: [vec(arms.armLeft), vec(arms.armRight)] } : {}),
      ...(e.playing ? { emote: e.playing, emoteSeq: e.seq } : {}),
      ...(e.jump ? { jump: e.jump } : {}), // 점프 번호 (바뀌면 보는 사람 화면에서도 뜀)
      ...(myLv ? { lv: myLv } : {}),
      ...(getFlickReceiving() ? {} : { nf: true as const }), // 딱밤 받기를 껐음 (#304)
    }
  }
  // 절전 모드 (#647): 3D 를 그리지 않습니다. "공부를 끝낼까요?" 창이 떠 있는 동안과 [끝내기]를 누르고 일어날 때까지는 다시 그려, 캐릭터(Player)가 일어날 수 있게 합니다.
  // 그리지 않는 동안은 Player 가 위치를 알려 주지 않으므로, 보낼 내 상태(고개·눈·표시등)를 보내는 간격마다 직접 만듭니다.
  const still = powerSave && !stand.asking && !stand.leaving
  const moveNow = useRef(handleMove)
  useEffect(() => {
    moveNow.current = handleMove
  })
  useEffect(() => {
    if (!still) return
    return workerInterval(SEND_INTERVAL_MS, () => moveNow.current(pos.current.x, pos.current.z, bodyHeading.current))
  }, [still])
  // 일어나기 ("공부를 끝낼까요?" 창): 절전 화면의 공부 끝내기, 중지 막대의 일어나기 (#649)
  const askStand = useCallback(() => stand.confirmStand.current?.(), [stand.confirmStand])

  return (
    <>
      {/* 딱밤을 맞으면 3D 화면을 잠깐 흔듦 (#304) */}
      <div ref={shakeBox} style={{ width: '100%', height: '100%' }}>
      {/* 폰은 화면 해상도를 낮춰 가볍게, 화면 끌기가 확대·스크롤로 새지 않게 (#377) */}
      <Canvas dpr={touch ? [1, TOUCH_DPR] : undefined} style={{ touchAction: 'none' }} frameloop={still ? 'never' : 'always'}>
        {sandBoard ? (
          <SandCamera board={sandBoard} />
        ) : seatSpot ? (
          // 돗자리·빈백·벤치에 앉았으면 그 자리 시점 (빈백은 기대 누워 조금 위를 봄, spot 의 y·lie). 벤치는 지점 좌석과 같은 좌우 60도씩
          <SeatCamera key={seatSpot.no} spot={seatSpot} onArrive={() => {}} paused={panel !== null || overlay || studyPaused /* 중지 중에는 둘러보지 않음 (#236) */} />
        ) : view === 'first' ? (
          <>
            <WalkCamera posRef={pos} headingRef={heading} paused={panel !== null || overlay} onLockChange={setLocked} emoteRef={emote} suspendLookRef={suspendLook} blockers={CAMERA_BLOCKERS} people={otherSpots} />
            {/* 걸을 때만 뜨는 미니맵 (#290). 설정에서 켠 사람만(기본 꺼짐). 광장은 넓어서 내 둘레만 */}
            {showMinimap && <Minimap area={PLAZA.size} posRef={pos} headingRef={heading} follow={MINIMAP_SPAN} />}
          </>
        ) : (
          <TopDownCamera area={PLAZA.size} followRef={pos} span={TOP_VIEW_SPAN} />
        )}
        {/* 절전 모드에서는 FPS 를 재지 않습니다 (그리지 않는 동안이 낮은 FPS 로 기록되지 않게) */}
        {showPerf && !powerSave && <FpsProbe onSample={handleFps} />}
        {!powerSave && <OpsFpsProbe place={world.id} />}
        {/* 하늘·해·달·별과 빛 (#316), 조준점으로 별자리를 고르고 E 로 운세 창 (#321), 구름·비·눈 (#317) */}
        <WorldSky lamps={LIT_LAMPS} mySign={mySign} aimSign={aimOn} onAimSign={aimSign} weatherRef={weather} followRef={pos} />
        {/* 밤에 지평선을 두르는 먼 도시 (팀 조절판에서 숨길 수 있음) */}
        {!PLAZA.beach && <CitySkyline />}

        {/* 해변은 땅·울타리·나무를 자기 것으로 그림 (BeachScenery) */}
        {PLAZA.beach ? (
          <>
            <BeachScenery plaza={PLAZA} />
            <BeachSeats beach={PLAZA.beach} />
            <BeachBridge />
            <BeachShells beach={PLAZA.beach} size={PLAZA.size} />
            <SandMarks marks={sand.marks} />
            {sandBoard && <SandPad board={sandBoard} write={sand.write} />}
            <SandSteps posRef={pos} size={PLAZA.size} muted={(chat?.muted ?? false) || seat !== null} />
            {PLAZA.beach.torches && <BeachLights torches={PLAZA.beach.torches} />}
          </>
        ) : (
          <>
            <Ground plaza={PLAZA} buildings={PLACED} />
            <Garden plaza={PLAZA} buildings={PLACED} />
            <Fence plaza={PLAZA} />
          </>
        )}
        {/* 분수: 가까이 가면 물소리 (채팅 "소리 끔"이면 조용) */}
        {PLAZA.fountain && <Fountain fountain={PLAZA.fountain} posRef={pos} muted={chat?.muted ?? false} volume={nearSounds.fountainVolume} />}
        {/* 나무·벤치: 캠리단길·캠퍼스 모두 풍성한 활엽수와 정원 벤치 (질감 있게) */}
        {!PLAZA.beach && (PLAZA.ground === 'lawn' ? <CampusTrees trees={PLAZA.trees} /> : <LushTrees trees={PLAZA.trees} />)}
        <GardenBenches benches={PLAZA.benches} />
        <Lamps lamps={PLAZA.lamps} />
        {/* 캠퍼스: 굽은 산책로, 축구장과 같이 차는 축구공 */}
        {PLAZA.walks && <Walks walks={PLAZA.walks} />}
        {PLAZA.court && <CampusCourt court={PLAZA.court} />}
        {PLAZA.mainGate && <MainGate gate={PLAZA.mainGate} />}
        {PLAZA.props && <CampusProps props={PLAZA.props} />}
        {PLAZA.walks && <GardenOrbs orbs={orbSpots(PLAZA)} />}
        {PLAZA.pitch && <SoccerPitch pitch={PLAZA.pitch} />}
        {PLAZA.pitch && PLAZA.stadium && <CampusStadium pitch={PLAZA.pitch} stadium={PLAZA.stadium} />}
        {PLAZA.pitch && <SoccerBall pitch={PLAZA.pitch} size={PLAZA.size} obstacles={OBSTACLES} posRef={pos} channelNo={channel.no} playPort={playRef} />}
        {/* 캠리단길 밤: 가로등 사이 전구 줄, 거리 전체 따뜻한 채움광 */}
        {PLAZA.ground !== 'lawn' && <StringLights plaza={PLAZA} />}
        {PLAZA.ground !== 'lawn' && <NightFill />}
        {/* 원통 도서관 유리로 보이는 실제 실내와 안의 사람 (가까이·화면에 보일 때만 그림). 광장 가게 창은 안이 안 보이는 반사 유리 */}
        <ShopInteriors world={world} placed={PLACED} showPeople={condition === 'visible'} />
        {/* 순위 게시판 (#59): 판에 오늘 1~3위, 앞에서 E 로 순위 창 */}
        {PLAZA.board && <RankingBoard board={PLAZA.board} ranking={todayRanking} photos={boardPhotos} />}
        {PLACED.map((b) => (
          // 목록을 아직 안 읽었으면 열린 것으로 그립니다(지금 로비와 같음).
          <Building key={b.slug} b={b} open={isOpen(b.slug)} near={near === b.no} glass={b.spec.shape === 'drum' ? drumView(b.slug).mat : undefined} />
        ))}
        {/* 캠퍼스 건물: 흰 코니스·담쟁이 (원통 도서관은 자기 코니스가 있어 제외, 시계탑도 같이 없어짐) */}
        {world.id === 'campus' && PLACED.filter((b) => !b.spec.shape).map((b) => <CampusBuildingTrim key={`trim-${b.slug}`} b={b} />)}
        {/* 월드 사이 정문 (광장 남서쪽 ↔ 캠퍼스 남쪽), 쿼드의 돗자리·빈백 */}
        {GATES.map((g) => (
          <group key={g.no}>
            {PLAZA.beach || g.spec.to === 'beach' ? <BeachGate gate={g} near={near === g.no} size={g.spec.to === 'beach' ? PLAZA.size : undefined} /> : <UniversityGate gate={g} near={near === g.no} />}
            {/* 문 너머 바닥은 옆 문 풍경과 겹치지 않는 데까지만 (겹치면 같은 높이라 깜빡임) */}
            {PLAZA.beach || g.spec.to === 'beach' ? (
              <BeachGateView gate={g} inland={!!PLAZA.beach} limit={gateViewSpan(GATES, g)} />
            ) : g.spec.to === 'campus' ? (
              <CampusGateView gate={g} limit={gateViewSpan(GATES, g)} />
            ) : (
              <GateBackdrop gate={g} limit={gateViewSpan(GATES, g)} />
            )}
          </group>
        ))}
        {/* 길 안내 표지판: 처음 온 사람에게 다른 월드 문·큰 곳 방향 (지도를 몰라도) */}
        {PLAZA.signposts && <Signposts posts={PLAZA.signposts} gates={PLAZA.gates ?? []} />}
        {PLAZA.rests && <Mats rests={PLAZA.rests} />}
        {/* 캠퍼스 가운데 등불 나무 광장: 둥근 원목 화단 속 큰 나무 + 등불, 둘레 빈백에서 공부 */}
        {PLAZA.courtyard && <LanternCourtyard courtyard={PLAZA.courtyard} />}
        {/* 캠리단길 광장 서쪽 캠프파이어: 통나무 의자에서 공부, 가까이 가면 장작 소리 (채팅 "소리 끔"이면 조용. 방해금지는 공부하면 자동으로 켜져서 따르지 않음 — 불멍하며 공부) */}
        {PLAZA.campfire && <Campfire fire={PLAZA.campfire} posRef={pos} muted={chat?.muted ?? false} volume={nearSounds.campfireVolume} vendorSay={vendor.say} vendorSeq={vendor.seq} onToast={setToastName} />}
        {/* 들고 있는 것: 1인칭으로 걷거나 앉으면 내 몸이 숨겨지므로 화면 오른쪽 아래에 */}
        {holding && (seatSpot || view === 'first') && <DrinkInView item={holding} emoteRef={emote} />}
        {PLAZA.rests && <Beanbags rests={PLAZA.rests} />}

        {/* 광장의 다른 참여자. 프로필 창 (#166): 1인칭은 조준점 + E, 위에서 보면 클릭. 앉아 있으면 열지 않음. 쉬는 자리·벤치에 앉은 사람은 앉은 모습으로.
            표시등은 벤치에서 공부 중인 사람만 보입니다 (걷거나 쉬는 사람은 idle 이라 표시등이 없음). */}
        {condition === 'visible' && (
          <OtherParticipants
            others={others}
            live={live}
            spots={sitSpots}
            onSelect={view === 'top' && seat === null ? (userId) => setPanel({ kind: 'profile', userId }) : undefined}
            aimOn={aimOn}
            onAim={aimPerson}
            pops={flick.pops}
          />
        )}

        {/* 3인칭 좌석 시점(#436): 앉아 있는 동안 Player 는 숨으므로, 남에게 보이는 것과 같은 앉은 모습으로 나를 그립니다. */}
        {myModel && seatSpot && seatView !== 'first' && <SeatedCharacter spot={seatSpot} model={myModel} live={me} />}
        {/* 내 캐릭터를 읽은 뒤에 그립니다. (기본 캐릭터가 잠깐 보였다가 바뀌지 않게) */}
        {myModel && (
          <Player
            model={myModel}
            obstacles={OBSTACLES}
            spawn={arrival.spawn}
            spawnHeading={arrival.heading}
            emoteRef={emote}
            spots={freeSpots}
            // 광장에는 키오스크가 없다. Player 가 키오스크 좌표를 반드시 받으므로,
            // 걸어서 닿을 수 없는 자리를 줘서 감지가 일어나지 않게 한다. (광장은 56×56 크기다)
            kiosk={stall ? stallOrderSpot(stall) : NO_KIOSK}
            frozen={panel !== null || overlay || stand.asking}
            onNearKiosk={setNearStall}
            onKiosk={() => {
              if (stall) buyMarshmallow()
            }}
            holding={holding}
            onNear={(no) => {
              setNear(no)
              if (no === null) setMessage('') // 입구에서 벗어나면 "준비 중" 안내를 내림
            }}
            onSeat={handleSeat}
            canSit={canEnter}
            acts={acts}
            onSitBlocked={blockedEnter}
            sitRef={cafe.sitRequest}
            aimRef={aim.current}
            onAim={openAim}
            teleportRef={teleport}
            confirmStand={stand.confirmStand}
            standRef={stand.standRef}
            onMove={handleMove}
            headingRef={view === 'first' ? heading : undefined}
          />
        )}
      </Canvas>
      </div>
      {seatSpot && !touch && !sandBoard && <SeatViewButton />}
      {flick.hit && <div style={{ ...flickToast, ...(benchSeated ? flickBelowOnline : null) }}>👉 {flick.hit.name}님이 딱밤으로 깨웠어요</div>}

      {(message || hint) && <div style={{ ...hintBox, ...(touch ? hintAboveControls : null) }}>{message || hint}</div>}
      {/* 바로 앉기 (#116): 바깥 공간(캠리단길·대학교·해변)에 서 있으면 큰 버튼을 늘 보여 주고(접을 수 있음), 메뉴에서도 엽니다. 폰은 공부를 못 하므로 없음 */}
      {session && !touch && (
        <QuickSeatControl
          myId={session.user.id}
          startRef={quickStart}
          banner={seat === null && panel === null && !overlay}
          onDialogChange={setQuickOpen}
        />
      )}
      {/* 전체 접속자 수 (나 포함). 숨김 모드(실험 B)에서는 인원도 보여 주지 않습니다. (#176)
          앉아 있으면 같은 자리(위 가운데)에 공부 막대가 뜨므로 그 아래로 내립니다 */}
      {condition === 'visible' && onlineCount > 0 && <div style={{ ...onlineBox, ...(benchSeated ? onlineBelowBar : null) }}>🟢 지금 {onlineCount}명 접속 중</div>}
      {/* 앉아 있는 동안은 채널을 바꾸지 못하게 숨깁니다. 자리는 채널별로 잡혀 있습니다 */}
      {channelUi.overlay}
      {sandBoard && <SandBar board={sandBoard} write={sand.write} onClose={() => setSandBoard(null)} />}
      <ChatOverlay /> {/* 친구 귓속말 로그창 (#49) */}
      {stand.dialog}
      <EmoteControls emoteRef={emote} suspendLookRef={suspendLook} disabled={panel !== null || overlay || seat !== null} /> {/* 감정표현: 1~8, X 바퀴 (#162) */}
      {/* 조준점: 마우스가 잠겨 커서가 없을 때 화면 가운데. 사람·별자리를 가리키고 E 를 누르면 프로필·운세 (#166, #321) */}
      {(locked || (touch && view === 'first')) && seat === null && <div style={crosshair} />}
      {/* 폰 조작: 조이스틱·끌어서 둘러보기·[E]·점프·시점 (#377). 창이 떠 있으면 숨김 */}
      {touch && panel === null && !overlay && (
        <TouchControls
          look={view === 'first' && seat === null}
          move={seat === null}
          interactLabel={K.interact}
          onToggleView={() => setView((v) => (v === 'top' ? 'first' : 'top'))}
        />
      )}
      {/* 벤치에 앉아 있는 동안: 지점 카페와 같은 남은 시간 영수증, 자리를 잃으면(다른 기기에서 반납·5분 넘게 신호 없음 등) 안내 (#341).
          잃으면 내 자리를 비워 공부 타이머가 끝난 이용 기록에 더 저장하지 않습니다(지점과 같음). */}
      {benchSeated && session && (
        <SeatTimeCorner onLost={() => setMySeat(null)} placeKey={mySeat} lostText={`${world.study.label} 자리가 반납되었습니다. 일어났다가 다시 앉아 주세요.`} />
      )}
      {/* 벤치에서 공부: 지점 좌석과 같은 웹캠 트래킹·공부 시작 창·집중 타이머 */}
      {benchSeated && session && (
        <SeatedStudy
          userId={session.user.id}
          sessionId={sessionId}
          condition={condition}
          onStatus={setStudyStatus}
          onDialogChange={setStudyDialogOpen}
          onPausedChange={setStudyPaused}
          onTracking={handleTracking}
          titleBaseSeconds={titleBaseSeconds}
          onLevelUp={handleLevelUp}
          onRunEnd={handleRunEnd}
          onPowerSave={setPowerSaveActive}
          onStand={askStand}
        />
      )}
      {/* 절전 모드 화면 (#647): 같이 공부하는 인원(나 포함, 표시등이 켜진 사람). 숨김 모드(실험 B)에서는 인원을 보이지 않음 */}
      {powerSave && <PowerSaveView place={world.title} studying={condition === 'visible' ? 1 + others.filter((o) => o.status !== 'idle').length : null} onEnd={askStand} />}
      {/* 칭호가 오르면 잠깐 뜨는 축하 카드 (공부를 끊지 않음) */}
      {levelUp !== null && <LevelUpCard key={levelUp} level={levelUp} onDone={() => setLevelUp(null)} />}
      {/* 다른 자리(예: 별다방 7번)를 쓰는 중이면: 반납하고 이 벤치에 앉기 */}
      {cafe.conflict && <CafeConflictDialog message={cafe.conflict.message} onClose={cafe.closeConflict} onReleaseAndSit={() => void cafe.releaseAndSit()} />}
      {session && (
        <SceneMenu
          myId={session.user.id}
          onOpen={setPanel}
          onSkyTime={() => setSkyTimeOpen((v) => !v)}
          onQuickSeat={touch || seat !== null ? undefined : () => quickStart.current?.()}
          top={!touch && showPerf ? <PerfReadout perf={perf} /> : undefined}
        />
      )}
      {skyTimeOpen && <SkyTimePanel onClose={() => setSkyTimeOpen(false)} />}
      {/* key: 단축키로 다른 창으로 바꾸면 새 창으로 엽니다 */}
      {/* 순위 게시판·순위 창에 쓰는 캐릭터 얼굴 사진을 찍는 화면 (찍을 것이 있을 때만 만들어짐) */}
      <PortraitStudio />
      {rankingOpen && (
        <RankingPanel
          myId={session?.user.id ?? null}
          onClose={() => setRankingOpen(false)}
          onOpenProfile={(userId) => {
            setRankingOpen(false)
            setPanel({ kind: 'profile', userId })
          }}
        />
      )}
      {fortune && <FortunePanel picked={fortune} myId={session?.user.id ?? null} onClose={() => setFortune(null)} />}
      {/* 처음 들어온 사람: 캐릭터 고르기 (#146). 저장하면 닫히고 다시 뜨지 않음 */}
      {firstCharacter && <FirstCharacterDialog save={saveAvatar} />}
      {panel && session && <InfoPanel key={panelKey(panel)} initial={panel} myId={session.user.id} here={{ place: world.place, pos, heading: bodyHeading }} onClose={() => setPanel(null)} />}
      {/* 소리 조절: 아래(top 136)의 영수증과 겹치지 않게 그 위에 한 줄로 */}
      <div style={ambienceCorner}>
        {/* 해변 파도 소리: 물에 가까울수록 크게. 앉아서 공부할 때도 납니다 */}
        {PLAZA.beach && <AmbienceControl kind="waves" levelOf={() => waveLevel(pos.current.z, PLAZA.beach!.shoreZ)} />}
        {/* 캠프파이어·분수: 소리가 들리는 곳에 있을 때만 */}
        {nearSounds.controls}
      </div>
    </>
  )
}

const onlineBox: React.CSSProperties = {
  position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 10,
  padding: '6px 12px', borderRadius: 999, background: 'rgba(32,35,42,.85)', color: '#fff',
  font: '13px system-ui, sans-serif', fontVariantNumeric: 'tabular-nums',
}

// 왼쪽 위 가방(top 16) 아래, 영수증(top 136) 위. 지점의 접속 인원 자리와 같은 높이
const ambienceCorner: React.CSSProperties = { position: 'fixed', top: 76, left: 16, display: 'flex', alignItems: 'center', gap: 8 }

const crosshair: React.CSSProperties = {
  position: 'fixed', left: '50%', top: '50%', width: 6, height: 6, marginLeft: -3, marginTop: -3,
  borderRadius: '50%', background: '#fff', boxShadow: '0 0 0 1.5px rgba(0,0,0,.6)', pointerEvents: 'none',
}

// 폰: 조이스틱·버튼 위로 (#377)
// 딱밤을 맞았을 때 화면 위쪽 가운데에 잠깐 뜨는 문구 (#304)
const flickToast: React.CSSProperties = {
  position: 'fixed', top: 64, left: '50%', transform: 'translateX(-50%)', zIndex: 15, padding: '8px 16px', borderRadius: 999,
  background: 'rgba(245,158,11,.95)', color: '#1b1e24', font: '600 15px system-ui, sans-serif', pointerEvents: 'none',
}
// 앉아 있을 때: 공부 막대(top 16, 높이 약 36) 아래에 접속 인원(약 28), 그 아래에 딱밤 문구
const onlineBelowBar: React.CSSProperties = { top: 60 }
const flickBelowOnline: React.CSSProperties = { top: 96 }

const hintAboveControls: React.CSSProperties = { bottom: 'calc(env(safe-area-inset-bottom) + 156px)', maxWidth: 'calc(100vw - 32px)', textAlign: 'center' }
const TOUCH_DPR = 1.5 // 폰 3D 화면 해상도 상한 (폰은 기기 해상도가 3배라 그대로 그리면 무거움)

const hintBox: React.CSSProperties = {
  position: 'fixed',
  left: '50%',
  bottom: 24,
  transform: 'translateX(-50%)',
  padding: '8px 16px',
  borderRadius: 8,
  background: 'rgba(32,35,42,.85)',
  color: '#fff',
  font: '14px system-ui, sans-serif',
  textAlign: 'center',
  whiteSpace: 'pre-line', // 안내의 \n 에서 줄을 바꿈 (할 일 / 조작 키)
}
