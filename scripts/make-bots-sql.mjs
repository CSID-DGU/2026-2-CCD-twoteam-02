// 같이 공부하는 봇(#50, #620)을 더 만들 때 쓰는 SQL 을 만들어 줍니다. 마이그레이션에 붙여 넣어 씁니다.
//
//   node scripts/make-bots-sql.mjs 이름1 이름2 ...
//
// 봇마다 새 계정 번호(uuid)와 캐릭터 꾸미기(부품은 src/avatar/parts.json 에서 무작위, 색은 기존 봇이 쓰던 색에서 무작위)를 정해
// 세 덩어리를 출력합니다: auth.users 에 넣을 줄, profiles.avatar 를 채울 줄, bot_accounts 에 넣을 줄.
// 실행할 때마다 다른 값이 나오므로, 한 번 만든 출력을 마이그레이션에 그대로 남깁니다.
// 이름은 닉네임 규칙(2~12자, 금칙어 없음, src/auth/nicknameRules.ts)에 맞는지 먼저 확인합니다.
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const names = process.argv.slice(2)
if (names.length === 0) {
  console.error('쓰는 법: node scripts/make-bots-sql.mjs 이름1 이름2 ...')
  process.exit(1)
}

const parts = JSON.parse(readFileSync(new URL('../src/avatar/parts.json', import.meta.url), 'utf8'))
const ids = (kind, skip = []) => parts[kind].map((p) => p.id).filter((id) => !skip.includes(id))
const pick = (list) => list[Math.floor(Math.random() * list.length)]

// 기존 봇(0075~0077)이 쓰던 색
const SKIN = ['#f6d1a5', '#e8b98a', '#cc8860', '#a8694a']
const HAIR_COLOR = ['#2b2220', '#1f1a17', '#3b2a20', '#4a3426', '#5a3a24', '#6b4a2f', '#7a5a3a']
const CLOTH = ['#f1efe8', '#d8d4cc', '#c8c3ba', '#c9c2b4', '#8b3a3a', '#3f5f4f', '#7a8c6e', '#2f3e56', '#5b6f9a', '#4a5a6a', '#6a4c7a', '#c7a46a', '#b88a5a', '#2e2e33']
const SHOES_COLOR = ['#f4f4f4', '#2a2a2a', '#6a4a35']

// 닉네임 규칙 (nicknameRules.ts 와 같은 목록)
const BANNED = ['시발', '씨발', '씨바', '시팔', '씨팔', 'ㅅㅂ', 'ㅆㅂ', '병신', '븅신', 'ㅂㅅ', '좆', '존나', 'ㅈㄴ', '개새', '새끼', 'ㅅㄲ', '미친', '지랄', 'ㅈㄹ', '염병', '닥쳐', '꺼져', '니미', '느금', '니애미', '애미', '애비', '섹스', '보지', '자지', '걸레', '창녀', '한남', '김치녀', '틀딱', 'fuck', 'shit', 'bitch', 'sex', 'porn', '관리자', '운영자', '운영진', 'admin', '두뜀']
for (const n of names) {
  const len = [...n].length
  const flat = n.replace(/\s+/g, '').toLowerCase()
  if (len < 2 || len > 12 || BANNED.some((w) => flat.includes(w))) {
    console.error(`닉네임 규칙에 안 맞음: ${n}`)
    process.exit(1)
  }
}

const sqlText = (s) => s.replace(/'/g, "''")
const bots = names.map((nickname) => ({
  id: randomUUID(),
  nickname,
  avatar: {
    skin: pick(SKIN),
    eyes: pick(ids('eyes', ['blank', 'crying'])),
    closedEyes: pick(ids('closedEyes')),
    eyeColor: '#2a2420',
    brows: pick(ids('brows', ['none'])),
    mouth: pick(ids('mouth', ['frown', 'tongue-out'])),
    mouthOpen: pick(ids('mouthOpen', ['drool', 'clench'])),
    hair: pick(ids('hair', ['none'])),
    hairColor: pick(HAIR_COLOR),
    top: pick(ids('top')),
    topColor: pick(CLOTH),
    bottom: pick(ids('bottom')),
    bottomColor: pick(CLOTH),
    shoes: pick(ids('shoes', ['none'])),
    shoesColor: pick(SHOES_COLOR),
    eyeX: 0, eyeY: 0, eyeSize: 0, browY: 0, browSize: 0, mouthY: 0, mouthSize: 0,
  },
}))

console.log('-- auth.users')
console.log(
  bots
    .map((b) => `  ('00000000-0000-0000-0000-000000000000', '${b.id}', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '${sqlText(JSON.stringify({ nickname: b.nickname }))}', now(), now(), '', '', '', '', false)`)
    .join(',\n'),
)
console.log('\n-- profiles.avatar')
console.log(bots.map((b) => `    ('${b.id}'::uuid, '${sqlText(JSON.stringify(b.avatar))}'::jsonb)`).join(',\n'))
console.log('\n-- bot_accounts')
console.log(bots.map((b) => `  ('${b.id}'::uuid)`).join(',\n'))
