// 폰 묶기 (#658) 연결 코드 기억: 한 번 묶으면 이 브라우저가 계정마다 코드를 기억해 다음에도 같은 QR(같은 폰 주소)을 씁니다.
// 폰에서 그 주소를 홈 화면에 추가하거나 열어 두면, 다음부터는 QR 을 찍지 않아도 PC 가 폰 묶기를 고를 때 다시 연결됩니다.
// 폰을 바꾸거나 다시 묶고 싶으면 QR 창의 [새 QR 만들기]로 바꿉니다.
import { isCode, makeCode } from './phoneLogic'

const keyOf = (userId: string) => `dooteum.phoneCode:${userId}`
const fresh = () => makeCode((bytes) => crypto.getRandomValues(bytes))

// 기억해 둔 코드. 없으면 새로 만들어 기억합니다.
export function rememberedPhoneCode(userId: string): string {
  const saved = localStorage.getItem(keyOf(userId))
  if (isCode(saved)) return saved
  return renewPhoneCode(userId)
}

// 새 코드로 바꿔 기억합니다. 예전 주소로 열어 둔 폰은 더 이상 이어지지 않습니다.
export function renewPhoneCode(userId: string): string {
  const code = fresh()
  localStorage.setItem(keyOf(userId), code)
  return code
}
