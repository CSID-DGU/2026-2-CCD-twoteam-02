// 내 자리에 앉아 있는 동안의 화면: 웹캠 트래킹, 내 모습 화면, 공부 시작 창, 집중 타이머.
//
// 트래킹(얼굴·팔)을 여기서 한 번만 켜고, 내 모습 화면과 집중 타이머가 같은 결과를 같이 씁니다.
// 앉으면 공부 시작 창이 뜨고, 과목을 고르면 그때부터 타이머가 돌며 기록이 저장됩니다.
import { cameraOffNow } from './timetableLogic'
import { applyRules } from '../space/rulesLogic'
import type { BranchRules } from '../space/rulesLogic'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { useTracking } from '../tracking/useTracking'
import type { FaceState } from '../tracking/useTracking'
import { useArmDirections } from '../tracking/useArmDirections'
import { useStudyingFlag } from '../realtime/onlineContext'
import type { UserArms } from '../tracking/armLogic'
import { CameraGuideNotice } from '../tracking/CameraGuideNotice'
import { SelfView } from '../space/SelfView'
import type { PresenceStatus } from '../space/status'
import { useSubjects } from './useSubjects'
import { useLoans } from '../library/useLoans'
import { suggestReadingSubject } from '../library/libraryLogic'
import { StartStudyDialog } from './StartStudyDialog'
import type { StudyChoice } from './StartStudyDialog'
import { StudyRunner } from './StudyRunner'
import { CalibrationDialog } from './CalibrationDialog'
import type { Baseline } from '../focus/calibration'
import type { StudyCondition } from './condition'
import { useCameraConsent } from '../tracking/useCameraConsent'
import { CameraConsent, CameraLater, CameraTrouble } from '../tracking/CameraGate'
import { usePowerSave } from './powerSaveSetting'
import { usePhoneBinding } from '../phone/usePhoneBinding'
import { PhoneBindDialog } from '../phone/PhoneBindDialog'
import { loadPhoneCode, renewPhoneCode } from '../phone/phoneCode'
import type { PcMessage } from '../phone/phoneLink'

// 다른 참여자에게 보낼 내 트래킹 결과. 지점 화면이 읽어 고개·눈·팔을 보냅니다.
export type MyTracking = { face: RefObject<FaceState>; arms: RefObject<UserArms> }

type Props = {
  userId: string
  sessionId: string | null // 좌석 이용 기록. 아직 못 읽었으면 null
  condition: StudyCondition // 사용자 실험 조건
  onStatus: (status: PresenceStatus) => void // 다른 참여자에게 보낼 내 상태
  onDialogChange: (open: boolean) => void // 창이 떠 있는 동안 캐릭터 조작을 막기 위해 알립니다. 중지는 넣지 않습니다(중지 중에도 일어나기·메뉴, #649)
  onPausedChange?: (paused: boolean) => void // 공부 중지 중인지 (안내 문구·둘러보기 막기용, #236)
  onStand?: () => void // 일어나기 ("공부를 끝낼까요?" 창). 중지 막대·절전 화면의 버튼에서 부름
  // 내 트래킹 결과를 알립니다. 지점 화면이 다른 참여자에게 내 고개·눈·팔을 보내는 데 씁니다. (#129) 일어나면 null
  onTracking?: (tracking: MyTracking | null) => void
  rules?: BranchRules // 건물별 규칙: 공부 시작 창 잠금 + 실제 판정 값 (applyRules)
  breakTime?: { leftMs: number } | null // 강의실 쉬는 시간 (있으면 웹캠·판정·기록 멈춤, 캐릭터는 자유)
  // 꽃 피는 칭호: 이 공부 전 누적(초, 못 읽었으면 null — 넘김을 잡지 않음), 단계가 오르면 알림, 공부가 끝날 때 확정 공부 시간(ms)
  titleBaseSeconds?: number | null
  onLevelUp?: (level: number) => void
  onRunEnd?: (studyMs: number) => void
  // 절전 모드(#647)가 켜졌는지 알립니다. 공간 화면이 3D 그리기를 멈추고 절전 화면(PowerSaveView)을 덮습니다. 일어나면 false
  onPowerSave?: (on: boolean) => void
}

export function SeatedStudy({ userId, sessionId, condition, onStatus, onDialogChange, onPausedChange, onTracking, titleBaseSeconds, onLevelUp, onRunEnd, onPowerSave, onStand, rules, breakTime = null }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [choice, setChoice] = useState<StudyChoice | null>(null) // null 이면 아직 공부 전
  // 중지(#236): 웹캠을 끄고 타이머를 멈춘 채 아무것도 못 움직이게 합니다. 다시 시작하면 같은 과목·설정으로 이어 갑니다.
  const [paused, setPaused] = useState(false)
  // 공부 세션이 도는 동안 "공부 중"으로 표시합니다. 귓속말 방해금지가 자동으로 켜지고, 친구에게도 공부 중으로 보입니다. (#49)
  useStudyingFlag(choice !== null)
  // 폰 묶기 (#658): 묶기를 고르면 연결 코드로 QR 을 띄워 폰을 잇습니다. 코드는 계정마다 하나라(DB, phoneCode.ts)
  // 어느 컴퓨터에서든 같은 폰 주소를 씁니다. 묶기를 안 고르거나 일어나면 연결만 끊습니다.
  const [phoneCode, setPhoneCode] = useState<string | null>(null)
  const [binding, setBinding] = useState(false) // 공부 시작 전 QR 창 (폰이 놓일 때까지)
  const phoneInfo = useRef<PcMessage>({ subject: null, status: null }) // 폰 화면에 보여 줄 과목·상태
  const boundPhone = usePhoneBinding(phoneCode, phoneInfo)
  const onBreak = breakTime !== null
  useEffect(() => {
    phoneInfo.current = { ...phoneInfo.current, subject: choice?.subject.name ?? null, halt: paused ? 'paused' : onBreak ? 'break' : null }
  }, [choice, paused, onBreak])
  // 내 상태를 다른 참여자에게 알리면서 폰 화면에도 보냅니다.
  const reportStatus = useCallback(
    (status: PresenceStatus) => {
      phoneInfo.current = { ...phoneInfo.current, status }
      onStatus(status)
    },
    [onStatus],
  )
  // 공부 중 폰 연결이 끊기면 화면 가운데에 경고와 QR 을 띄웁니다. [닫기]를 누르면 다시 연결되기 전까지는 숨깁니다.
  // 끊긴 동안은 휴대폰 사용으로 봅니다(아이폰은 다른 앱으로 가면 페이지가 얼어 끊김과 구분되지 않음). 그래서 모르고 공부하지 않게 알립니다.
  const [hideReconnect, setHideReconnect] = useState(false)
  const [seenView, setSeenView] = useState(boundPhone.view)
  if (boundPhone.view !== seenView) {
    setSeenView(boundPhone.view)
    if (boundPhone.view !== 'lost') setHideReconnect(false)
  }
  const phoneLost = !!choice?.bindPhone && !binding && boundPhone.view === 'lost'
  // 끊긴 동안은 탭 제목에도 붙여, 다른 탭을 보고 있어도 알 수 있게 합니다. 다시 이어지면 원래 제목으로.
  useEffect(() => {
    if (!phoneLost) return
    const saved = document.title
    document.title = `⚠️ 폰 연결 끊김 · ${saved}`
    return () => {
      document.title = saved
    }
  }, [phoneLost])
  // 얼굴·팔을 같은 웹캠 영상으로 한 번에 추적합니다. 휴대폰 감지는 학습기기로 사용함이 아닐 때만 켭니다.
  const [calibrating, setCalibrating] = useState(false)
  const [calibrated, setCalibrated] = useState(false) // 보정을 마쳤거나 건너뛰었는지
  // 쉬는 시간에도 웹캠을 끕니다(사용자 중지와 같음). 다만 막 앉아 공부 시작 창·자세 맞추기 중이면 켜 둡니다(cameraOffNow).
  // 창·캐릭터 얼림(onDialogChange)에는 쉬는 시간을 넣지 않습니다.
  // 카메라를 켜기 전 안내(#376): 이 기기에서 처음이면 [카메라 켜기]를 누를 때까지 웹캠을 켜지 않음. [나중에]면 작은 막대만 남김
  const consent = useCameraConsent()
  const [later, setLater] = useState(false)
  const consentOk = consent.state === 'ok'
  const [dialogOpen, setDialogOpen] = useState(true) // 앉자마자 공부 시작 창을 띄웁니다.
  // 절전 모드 (#647): 켜 두었으면 공부가 도는 동안(공부 시작 창·자세 맞추기 중이 아닐 때) 3D 를 멈추고 인식을 1초에 한 번으로 줄입니다.
  // 공부 시작 창·자세 맞추기는 내 모습 화면을 보며 해야 해서 그동안은 3D 로 돌아갑니다.
  const powerSaveOn = usePowerSave()
  const running = choice !== null && sessionId !== null && calibrated && !calibrating && !dialogOpen && !binding
  const powerSave = powerSaveOn && running
  useEffect(() => {
    onPowerSave?.(powerSave)
  }, [powerSave, onPowerSave])
  useEffect(() => () => onPowerSave?.(false), [onPowerSave])
  const cameraOff = cameraOffNow({ paused, onBreak: breakTime !== null, studying: choice !== null && calibrated && !calibrating }) || !consentOk
  const { face, pose, phone, status, message, errorName, retry } = useTracking(videoRef, { phone: choice !== null && !choice.allowDevices && !choice.bindPhone, paused: cameraOff, slow: powerSave })
  const cameraFailed = consentOk && status === 'error' // 웹캠을 못 켬 → 원인별 안내와 [다시 시도]
  const arms = useArmDirections(pose) // 떨림을 걸러낸 팔 방향 (다른 참여자에게 보냄)
  const { subjects, loading, loadError, addSubject, renameSubject, setColor, setArchived, removeSubject } = useSubjects(userId)
  const { loans } = useLoans() // 빌린 책이 있으면 공부 시작 창에서 `+ 독서` 칩을 권함 (표가 없거나 읽기 실패면 빈 목록이라 칩만 빠짐)
  // 보정: 처음 공부를 시작할 때 한 번 하고, 자리에 있는 동안 기준을 유지합니다. (과목을 바꿔도 다시 재지 않음)
  const [baseline, setBaseline] = useState<Baseline | null>(null) // 건너뛰면 null (눈 감음 판정 없음)

  // 폰 묶기 QR 창에서 폰이 놓이면: 창을 닫고, 처음 공부면 자세 맞추기로 넘어갑니다.
  const phoneReady = useCallback(() => {
    setBinding(false)
    if (!calibrated) setCalibrating(true)
  }, [calibrated])

  // 공부 시작 창은 카메라를 켤 수 있을 때만 띄움. 카메라 안내 창은 캐릭터를 얼리지 않아 E 로 일어날 수 있음
  const dialogShown = dialogOpen && consentOk && !cameraFailed
  useEffect(() => {
    onDialogChange(dialogShown || calibrating || binding)
  }, [dialogShown, calibrating, binding, onDialogChange])
  useEffect(() => {
    onPausedChange?.(paused)
  }, [paused, onPausedChange])

  // 공부를 시작하기 전에는 앉아 있어도 idle(표시등 없음)입니다.
  useEffect(() => {
    if (!choice || !calibrated) reportStatus('idle')
  }, [choice, calibrated, reportStatus])
  useEffect(() => {
    onTracking?.({ face, arms })
    return () => onTracking?.(null)
  }, [face, arms, onTracking])
  // 일어나서 이 화면이 사라지면 창도 닫힌 것으로 알립니다.
  useEffect(() => () => onDialogChange(false), [onDialogChange])
  useEffect(() => () => onPausedChange?.(false), [onPausedChange])

  return (
    <>
      <SelfView
        videoRef={videoRef}
        face={face}
        pose={pose}
        status={status}
        message={message}
        paused={cameraOff}
        note={!consentOk ? '📷 카메라를 켜기 전이에요' : cameraFailed ? '📷 카메라를 켜지 못했어요' : undefined}
        hidden={powerSave}
      />
      {/* 카메라 안내 (#376): 켜기 전 안내 → [나중에]면 작은 막대, 못 켰으면 원인별 안내 */}
      {consent.state === 'needed' && (later ? <CameraLater onOpen={() => setLater(false)} /> : <CameraConsent onAgree={consent.agree} onLater={() => setLater(true)} />)}
      {cameraFailed && <CameraTrouble errorName={errorName} onRetry={retry} />}
      {/* 앉는 순간부터 카메라 구도를 확인합니다. (공부 시작 전·공부 중 모두) */}
      {!paused && consentOk && !cameraFailed && <CameraGuideNotice pose={pose} />}

      {choice && sessionId && calibrated && !binding ? (
        // key: 과목을 바꾸면 새 타이머로 다시 시작하고, 이전 타이머는 사라지면서 남은 기록을 저장합니다.
        <StudyRunner
          key={`${choice.subject.id}-${choice.allowOtherScreen}-${choice.allowDevices}-${choice.bindPhone}`}
          face={face}
          pose={pose}
          phone={choice.bindPhone ? boundPhone.found : phone}
          baseline={baseline}
          onRecalibrate={() => setCalibrating(true)}
          paused={paused}
          onPausedChange={setPaused}
          onStand={onStand}
          choice={choice}
          userId={userId}
          sessionId={sessionId}
          condition={condition}
          onStatus={reportStatus}
          titleBaseSeconds={titleBaseSeconds}
          onLevelUp={onLevelUp}
          onRunEnd={onRunEnd}
          breakTime={breakTime}
          large={powerSave}
          onChangeSubject={() => {
            setChoice(null)
            setDialogOpen(true)
          }}
        />
      ) : choice && calibrated && !binding ? (
        <div style={{ ...startButton, background: 'rgba(32,35,42,.9)', color: '#fff' }}>자리 정보를 확인하는 중…</div>
      ) : (
        !dialogOpen && consentOk && !cameraFailed && (
          <button type="button" style={startButton} onClick={() => setDialogOpen(true)}>
            📘 공부 시작하기
          </button>
        )
      )}

      {dialogShown && (
        <StartStudyDialog
          subjects={subjects}
          loading={loading}
          loadError={loadError}
          addSubject={addSubject}
          renameSubject={renameSubject}
          setColor={setColor}
          setArchived={setArchived}
          removeSubject={removeSubject}
          rules={rules}
          suggestReading={suggestReadingSubject(loans.length, subjects)}
          onStart={(c) => {
            const applied = applyRules(c, rules) // 창에서 잠갔더라도 판정에 들어가는 값은 여기서 한 번 더 맞춤
            const next = { ...applied, bindPhone: applied.allowDevices ? false : c.bindPhone } // 휴대폰 사용함이 고정이면 묶지 않음
            setChoice(next)
            setDialogOpen(false)
            if (next.bindPhone) {
              // 이미 묶어 둔 폰이 놓여 있으면(과목만 바꿈) 바로 이어 가고, 아니면 QR 창을 띄웁니다.
              // 코드는 계정마다 하나(DB). 자리에 앉아 처음 묶을 때만 불러오고, 불러오는 동안은 QR 자리에 "준비 중"이 보입니다.
              if (!phoneCode) void loadPhoneCode(userId).then(setPhoneCode)
              if (boundPhone.view !== 'placed') {
                setBinding(true)
                return
              }
            } else {
              setPhoneCode(null)
            }
            if (!calibrated) setCalibrating(true)
          }}
          onCancel={() => setDialogOpen(false)}
        />
      )}

      {binding && (
        <PhoneBindDialog
          code={phoneCode}
          view={boundPhone.view}
          mode="start"
          onReady={phoneReady}
          onNewCode={() => void renewPhoneCode(userId).then(setPhoneCode)}
          onCancel={() => {
            setBinding(false)
            setChoice(null)
            setDialogOpen(true)
          }}
        />
      )}
      {phoneLost && !hideReconnect && phoneCode && (
        <PhoneBindDialog code={phoneCode} view={boundPhone.view} mode="reconnect" onNewCode={() => void renewPhoneCode(userId).then(setPhoneCode)} onCancel={() => setHideReconnect(true)} />
      )}

      {calibrating && (
        <CalibrationDialog
          face={face}
          pose={pose}
          onDone={(b) => {
            setBaseline(b)
            setCalibrated(true)
            setCalibrating(false)
          }}
          onSkip={() => {
            setCalibrated(true)
            setCalibrating(false)
          }}
          skipLabel={calibrated && baseline !== null ? '취소 (기존 기준 유지)' : undefined}
        />
      )}
    </>
  )
}

const startButton: CSSProperties = {
  position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 10,
  padding: '6px 14px', borderRadius: 8, border: 'none', background: '#22c55e', color: '#0b1a10',
  font: '14px system-ui, sans-serif', fontWeight: 600, cursor: 'pointer',
}
