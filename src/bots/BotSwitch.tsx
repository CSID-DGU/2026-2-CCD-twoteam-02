// 설정 → 관리자 탭의 "같이 공부하는 봇" 켜고 끄기와 채널별 최소 봇 수 (#50, #646). 관리자 탭은 팀원에게만 보입니다(SettingsView).
// 실제로 바꿀 수 있는지는 DB 가 정합니다(set_bots_enabled·set_bot_channel_min 이 is_team 확인, 0075·0083).
// 채널마다 봇 수 = min(최소 봇 수 + 2 × 그 채널 사람, 20). 바꾸면 DB 가 바로 한 번 움직여, 봇이 들어오거나 자리를 놓습니다.
import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { supabase } from '../lib/supabase'
import { BOT_CHANNELS } from './botLogic'
import { reloadBotPresence } from './botStore'

const MAX_MIN_BOTS = 20 // DB 검사(0083 bot_channel_settings)와 같은 상한
const CHANNEL_NOS = Array.from({ length: BOT_CHANNELS }, (_, i) => i + 1)

export function BotSwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null) // null: 읽는 중
  const [mins, setMins] = useState<Record<number, number> | null>(null) // 채널 → 최소 봇 수. null: 아직 모름(0083 전이면 계속 null)
  const [channel, setChannel] = useState(1)
  const [draft, setDraft] = useState('') // 입력 중인 최소 봇 수
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    supabase
      .from('bot_settings')
      .select('enabled')
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return
        if (error) return setError(`봇 설정을 읽지 못했어요: ${error.message}`)
        setEnabled(data?.enabled === true)
      })
    supabase
      .from('bot_channel_settings')
      .select('channel, min_bots')
      .then(({ data, error }) => {
        if (!alive || error || !data) return // 0083 전이면 표가 없어 채널 칸을 숨깁니다
        const next: Record<number, number> = {}
        for (const r of data) next[r.channel] = r.min_bots
        setMins(next)
        setDraft(String(next[1] ?? ''))
      })
    return () => {
      alive = false
    }
  }, [])

  const changeEnabled = async (next: boolean) => {
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('set_bots_enabled', { p_enabled: next })
    setBusy(false)
    if (error) return setError(`바꾸지 못했어요: ${error.message}`)
    setEnabled(data === true)
    reloadBotPresence()
  }

  const pickChannel = (no: number) => {
    setChannel(no)
    setDraft(String(mins?.[no] ?? ''))
    setError('')
  }

  const saveMin = async () => {
    const next = Number(draft)
    if (draft.trim() === '' || !Number.isInteger(next) || next < 0 || next > MAX_MIN_BOTS) {
      setError(`최소 봇 수는 0~${MAX_MIN_BOTS} 사이 정수로 적어 주세요.`)
      return
    }
    setBusy(true)
    setError('')
    const { data, error } = await supabase.rpc('set_bot_channel_min', { p_channel: channel, p_min: next })
    setBusy(false)
    if (error) return setError(`최소 봇 수를 바꾸지 못했어요: ${error.message}`)
    setMins((m) => ({ ...m, [channel]: typeof data === 'number' ? data : next }))
    reloadBotPresence()
  }

  return (
    <div style={styles.stack}>
      <label style={styles.row}>
        <span style={styles.label}>같이 공부하는 봇</span>
        <input type="checkbox" checked={enabled === true} disabled={enabled === null || busy} onChange={(e) => void changeEnabled(e.target.checked)} style={styles.check} />
      </label>
      {mins !== null && (
        <>
          <div style={styles.row}>
            <select value={channel} disabled={busy} onChange={(e) => pickChannel(Number(e.target.value))} style={styles.select} aria-label="채널">
              {CHANNEL_NOS.map((no) => (
                <option key={no} value={no}>{no}채널</option>
              ))}
            </select>
            <span style={styles.label}>최소 봇 수</span>
            <input
              type="number"
              min={0}
              max={MAX_MIN_BOTS}
              value={draft}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void saveMin()}
              style={styles.number}
              aria-label="최소 봇 수"
            />
            <button type="button" disabled={busy} onClick={() => void saveMin()} style={styles.save}>저장</button>
          </div>
          <span style={styles.summary}>{CHANNEL_NOS.map((no) => `${no}채널 ${mins[no] ?? '-'}`).join(' · ')}</span>
        </>
      )}
      <span style={styles.help}>
        {error ||
          '채널마다 최소 봇 수만큼 봇이 앉아 공부하고, 그 채널 사람 1명마다 봇 2명씩 늘어요. 채널마다 20명까지예요. 봇마다 잠자는 시간에는 나가 있어요. 끄면 바로 자리를 놓고 나가요.'}
      </span>
    </div>
  )
}

const styles: Record<string, CSSProperties> = {
  stack: { display: 'flex', flexDirection: 'column', gap: 6 },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, cursor: 'pointer' },
  label: { fontWeight: 700 },
  check: { width: 18, height: 18, cursor: 'pointer' },
  number: { width: 64, padding: '4px 6px', borderRadius: 6, border: '1px solid #3a3f4b', background: '#16181d', color: '#fff', font: 'inherit', textAlign: 'right' },
  select: { padding: '4px 6px', borderRadius: 6, border: '1px solid #3a3f4b', background: '#16181d', color: '#fff', font: 'inherit' },
  save: { padding: '4px 10px', borderRadius: 6, border: '1px solid #3a3f4b', background: '#2a2f3a', color: '#fff', font: 'inherit', cursor: 'pointer' },
  summary: { color: '#d6dae2', fontSize: 13, fontVariantNumeric: 'tabular-nums' },
  help: { color: '#aab0bb', fontSize: 13 },
}
