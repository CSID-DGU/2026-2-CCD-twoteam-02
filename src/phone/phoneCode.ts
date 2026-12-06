// 폰 묶기 (#658) 연결 코드: 계정마다 하나로 고정해 어느 컴퓨터에서 공부하든 같은 QR(같은 폰 주소)을 씁니다.
// 폰에서 그 주소를 홈 화면에 추가하거나 열어 두면, 다음부터는 QR 을 찍지 않아도 PC 가 폰 묶기를 고를 때 다시 연결됩니다.
// 폰을 바꾸거나 주소가 남에게 알려졌으면 QR 창의 [새 QR 만들기]로 바꿉니다.
//
// 코드는 DB(phone_links, 0086, 본인만 읽고 바꿈)에 두고, 이 브라우저에도 같이 기억합니다.
// DB 를 읽거나 쓰지 못하면(인터넷 끊김, 0086 적용 전) 브라우저에 기억한 코드로 그대로 묶습니다.
// 0086 전에 브라우저에만 기억해 둔 코드가 있으면 처음 한 번 그 코드를 DB 에 올려, 이미 홈 화면에 둔 폰 화면이 그대로 이어집니다.
import { supabase } from '../lib/supabase'
import { isCode, makeCode } from './phoneLogic'

const keyOf = (userId: string) => `dooteum.phoneCode:${userId}`
const fresh = () => makeCode((bytes) => crypto.getRandomValues(bytes))

// DB 에 있는 내 코드 (없거나 읽지 못하면 null, 읽지 못했으면 failed)
async function readCode(userId: string): Promise<{ code: string | null; failed: boolean }> {
  const { data, error } = await supabase.from('phone_links').select('code').eq('user_id', userId).maybeSingle()
  if (error) return { code: null, failed: true }
  return { code: isCode(data?.code) ? data.code : null, failed: false }
}

// 내 연결 코드. DB 에 없으면 (브라우저에 기억한 코드 또는 새 코드를) 올리고 씁니다.
export async function loadPhoneCode(userId: string): Promise<string> {
  const saved = localStorage.getItem(keyOf(userId))
  const local = isCode(saved) ? saved : null
  const first = await readCode(userId)
  let code = first.code
  if (!code && !first.failed) {
    // 두 탭이 동시에 올려도 먼저 들어간 하나만 남깁니다(겹치면 무시하고 다시 읽음).
    await supabase.from('phone_links').upsert({ user_id: userId, code: local ?? fresh() }, { onConflict: 'user_id', ignoreDuplicates: true })
    code = (await readCode(userId)).code
  }
  code = code ?? local ?? fresh()
  localStorage.setItem(keyOf(userId), code)
  return code
}

// 새 코드로 바꿉니다. 예전 주소로 열어 둔 폰(홈 화면 아이콘 포함)은 더 이상 이어지지 않습니다.
export async function renewPhoneCode(userId: string): Promise<string> {
  const code = fresh()
  await supabase.from('phone_links').upsert({ user_id: userId, code, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  localStorage.setItem(keyOf(userId), code)
  return code
}
