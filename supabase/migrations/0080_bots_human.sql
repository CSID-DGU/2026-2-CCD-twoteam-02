-- 두뜀 0080: 봇을 더 사람처럼 (#620)
--
-- 문제
--   1) 하루 공부량 상한(최근 24시간 4~8시간, 0077) 때문에 목표 인원을 높이면(예: 38명) 봇이 한꺼번에 들어와 몇 시간 만에
--      모두 상한을 다 쓰고, 그 뒤로는 아무도 못 들어왔다. 24시간 뒤 한꺼번에 돌아와 몰렸다 비었다를 되풀이했다.
--   2) 공부는 늘 45~55분, 휴식은 늘 2~10분, 과목은 모두 '공부', 이름은 모두 한글 단어형이라 오래 보면 봇인 티가 났다.
--
-- 방법
--   1) 하루 공부량 상한을 없애고 봇마다 잠자는 시간(6~9시간)을 둔다. 60%는 밤(22~03시 사이 시작), 40%는 아무 때나 시작해
--      어느 시간이든 깨어 있는 봇이 있다 → 24시간 누군가 앉아 있다.
--   2) 공부 한 번 길이: 봇마다 평소 길이(30~120분)를 정하고, 매번 그 0.4~2배로 흔든다 (12분~4시간).
--      휴식: 대부분 3~12분, 가끔 12~30분, 더 가끔 30~90분(밥). 하루 공부량은 따로 정하지 않아도 사람마다 크게 달라진다.
--   3) 과목: 봇마다 1~3개(토익·코딩·수학 등). 공부를 시작할 때마다 그중 하나. 기존 '공부' 과목은 첫 과목 이름으로 바꿔 지난 기록이 이어진다.
--   4) 이름: 기존 봇 32개의 이름을 실명 느낌·유머 등으로 바꾸고(#태그는 그대로), 봇 40개를 더해 100개로.
--      새 봇 SQL 은 scripts/make-bots-sql.mjs 로 만들었다 (다음에 늘릴 때도 같은 스크립트).
--   (가끔 노란불은 화면 쪽 src/bots/botLogic.ts)
--
-- 적용할 DB: 서비스 Supabase (develop 머지 전). 실험 DB 에는 적용하지 않는다.
begin;

-- ---------------------------------------------------------------
-- 1. 봇마다 습관 칸
-- ---------------------------------------------------------------
alter table public.bot_accounts
  add column study_mean  int, -- 공부 한 번의 평소 길이(분). 매번 이 0.4~2배
  add column sleep_start int, -- 잠드는 시각(서울, 0시부터 몇 분째)
  add column sleep_len   int; -- 자는 시간(분)
comment on column public.bot_accounts.study_mean is '공부 한 번의 평소 길이(분, 30~120). 매번 0.4~2배로 흔든다 (0080)';
comment on column public.bot_accounts.sleep_start is '잠드는 시각, 서울 0시부터 분 (0080)';
comment on column public.bot_accounts.sleep_len is '자는 시간(분, 360~540). 이 동안은 공부를 시작하지 않는다 (0080)';

-- ---------------------------------------------------------------
-- 2. 봇 40개 더 (로그인 불가: 이메일·비밀번호 없음). 프로필은 가입 트리거가 만든다. scripts/make-bots-sql.mjs 로 만듦
-- ---------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change, is_anonymous)
values
  ('00000000-0000-0000-0000-000000000000', '3e37b837-a36e-4f14-8076-941aa47fc09e', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"김도현"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '5b722a71-4c10-4fd3-949f-0cf78358f200', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"오승아"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'eaffc000-4a3e-497f-9b50-d38bbbf4e021', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"이수빈"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '672cf235-c651-4c66-98c3-3c4f7fd6c314', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"장우진"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'd54c6c4f-c91d-46d4-ba14-60f2076d3382', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"박채원"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '3a3fc8d1-7d32-48a3-acc5-40f7c648ff18', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"문예린"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '44d85531-f55f-40aa-99e5-625ad0bfc7ad', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"신지민"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '2253b57b-8239-4423-8055-0d3a5ad1ca5c', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"류하준"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '59b7cd30-231f-4eb7-ab9c-755b8162355f', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"소연"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '0c10ec0d-0944-4440-a1ac-a1f9e4be344f', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"준이"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '1d63e723-15a4-45b6-ad91-0fdae9f55881', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"다온"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'a04b6bdb-b67c-415c-a377-dcf8bb966b47', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"민지"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '15c1b1b3-bb29-4b4e-8d98-2bc68d3c485f', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"공부중"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'f7266cdf-5875-4266-b41b-bc6f2d525064', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"퇴근후공부"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'a556787f-a677-40ac-ac22-0eee7bc8d221', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"개발자준비생"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'bd74afcc-99b7-4921-b218-9f01437b3c0c', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"시험기간"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '484d0cf7-f696-4aa0-b0f8-30cedac3bc60', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"오늘도출석"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'f817e5c6-87c1-465e-8e58-5f8fc19be730', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"걷는중"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '060c63f6-cefc-470f-ac53-cd7ad16e8d1b', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"녹차라떼"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '6c191b79-4c74-419a-b5df-e4f7b353d1f1', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"공대생"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'ee4ff005-b2c1-4d3d-bf1f-fd5ca004ff4f', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"의대생아님"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '5a094430-98a9-440e-b9ef-a6f93afe8f57', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"정처기도전"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '0e45b4ec-84b0-4ba3-bd6e-dae38fd01e79', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"🍀네잎"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'df4948d7-324c-4570-934a-ae0cd407ffc5', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"컴활1급"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '917979a7-3659-45df-920e-0dc1cc77d298', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"수능D-300"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'a48dce37-711f-47b8-a255-42a66533f21e', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"한국사1급"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'eeb00f2b-c3db-4133-9108-9374ef2e899c', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"집중력3초"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '5c969576-fa03-42a0-86ba-2ad28a7ea42d', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"낮잠전문가"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'e5e63cca-70ee-4e50-baca-732b6f5626ba', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"공부는장비빨"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'ca41ef86-aa72-4cc3-ab74-f01a1439618d', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"학점복구중"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '870c159e-e4e3-41b8-92f6-8d71e98ca812', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"F폭격기"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'b7e7fd2c-ebf6-4107-a64d-386370479527', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"졸업요정"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '5f9b4746-1660-4bda-a5c2-b4d2529da368', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"펜돌리기달인"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '49d7742c-ec14-441f-9446-29e61fe519b4', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"독서실귀신"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'bd037039-238c-4a79-b6cf-68c6a7b78d3a', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"벼락치기왕"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', 'f8ba9b6a-f03a-4b4c-a5f2-7a26255a81fc', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"노력형천재"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '9a3861c0-3f66-4ffc-ad0c-56c58981a0ca', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"와이파이끊김"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '35424e48-1073-4b65-9186-2fac535144b6', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"뻐드렁니요정"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '5a9ded9b-06ba-4960-b73b-e9c440abeae3', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"삼수는없다"}', now(), now(), '', '', '', '', false),
  ('00000000-0000-0000-0000-000000000000', '0385443c-dcf6-43d0-b03a-0076ccda590d', 'authenticated', 'authenticated', '', '{"provider":"bot","providers":[]}', '{"nickname":"출석만장인"}', now(), now(), '', '', '', '', false)
on conflict (id) do nothing;

update public.profiles p
set avatar = v.avatar, visibility = 'public'
from (values
    ('3e37b837-a36e-4f14-8076-941aa47fc09e'::uuid, '{"skin":"#e8b98a","eyes":"new-6","closedEyes":"new-3","eyeColor":"#2a2420","brows":"wave","mouth":"smile","mouthOpen":"tongue-open","hair":"slicked-back-textured","hairColor":"#1f1a17","top":"check-overalls","topColor":"#6a4c7a","bottom":"light-denim-shorts","bottomColor":"#d8d4cc","shoes":"sneakers","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('5b722a71-4c10-4fd3-949f-0cf78358f200'::uuid, '{"skin":"#e8b98a","eyes":"new-8","closedEyes":"new-5","eyeColor":"#2a2420","brows":"thin-arch","mouth":"wavy","mouthOpen":"gasp","hair":"twin-braids-textured","hairColor":"#1f1a17","top":"me-crop-cardigan","topColor":"#2f3e56","bottom":"dark-denim-shorts","bottomColor":"#f1efe8","shoes":"sneakers","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('eaffc000-4a3e-497f-9b50-d38bbbf4e021'::uuid, '{"skin":"#e8b98a","eyes":"new-2","closedEyes":"new-1","eyeColor":"#2a2420","brows":"arched","mouth":"smile","mouthOpen":"laugh","hair":"twin-braids-textured","hairColor":"#6b4a2f","top":"stripe-sweater","topColor":"#d8d4cc","bottom":"light-jeans","bottomColor":"#5b6f9a","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('672cf235-c651-4c66-98c3-3c4f7fd6c314'::uuid, '{"skin":"#a8694a","eyes":"new-5","closedEyes":"new-4","eyeColor":"#2a2420","brows":"arched","mouth":"smile","mouthOpen":"laugh","hair":"ponytail-textured","hairColor":"#5a3a24","top":"two-tone-top","topColor":"#2f3e56","bottom":"check-shorts","bottomColor":"#4a5a6a","shoes":"sneakers","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('d54c6c4f-c91d-46d4-ba14-60f2076d3382'::uuid, '{"skin":"#cc8860","eyes":"dot","closedEyes":"new-5","eyeColor":"#2a2420","brows":"arched","mouth":"soft-smile","mouthOpen":"laugh","hair":"slicked-back-textured","hairColor":"#7a5a3a","top":"check-overalls","topColor":"#8b3a3a","bottom":"dark-denim-shorts","bottomColor":"#b88a5a","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('3a3fc8d1-7d32-48a3-acc5-40f7c648ff18'::uuid, '{"skin":"#f6d1a5","eyes":"new-10","closedEyes":"new-5","eyeColor":"#2a2420","brows":"curl","mouth":"smile","mouthOpen":"round-o","hair":"side-swept-textured","hairColor":"#4a3426","top":"tshirt","topColor":"#c8c3ba","bottom":"shorts","bottomColor":"#2e2e33","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('44d85531-f55f-40aa-99e5-625ad0bfc7ad'::uuid, '{"skin":"#f6d1a5","eyes":"almond","closedEyes":"new-2","eyeColor":"#2a2420","brows":"angled","mouth":"smile","mouthOpen":"tongue-open","hair":"undercut-textured","hairColor":"#7a5a3a","top":"tank","topColor":"#b88a5a","bottom":"shorts","bottomColor":"#f1efe8","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('2253b57b-8239-4423-8055-0d3a5ad1ca5c'::uuid, '{"skin":"#cc8860","eyes":"sleepy","closedEyes":"new-1","eyeColor":"#2a2420","brows":"flat","mouth":"wavy","mouthOpen":"big-smile","hair":"undercut-textured","hairColor":"#3b2a20","top":"me-crop-cardigan","topColor":"#c9c2b4","bottom":"dark-denim-shorts","bottomColor":"#5b6f9a","shoes":"boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('59b7cd30-231f-4eb7-ab9c-755b8162355f'::uuid, '{"skin":"#cc8860","eyes":"tall","closedEyes":"new-4","eyeColor":"#2a2420","brows":"thin-arch","mouth":"soft-smile","mouthOpen":"gasp","hair":"twin-braids-textured","hairColor":"#2b2220","top":"stripe-sweater","topColor":"#b88a5a","bottom":"dark-jeans","bottomColor":"#d8d4cc","shoes":"sneakers","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('0c10ec0d-0944-4440-a1ac-a1f9e4be344f'::uuid, '{"skin":"#cc8860","eyes":"new-4","closedEyes":"new-1","eyeColor":"#2a2420","brows":"feather","mouth":"wavy","mouthOpen":"bucktooth","hair":"slicked-back-textured","hairColor":"#2b2220","top":"tshirt","topColor":"#2e2e33","bottom":"dark-denim-shorts","bottomColor":"#2f3e56","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('1d63e723-15a4-45b6-ad91-0fdae9f55881'::uuid, '{"skin":"#cc8860","eyes":"side-glance","closedEyes":"new-1","eyeColor":"#2a2420","brows":"thin-slant","mouth":"soft-smile","mouthOpen":"gasp","hair":"spiky-up-textured","hairColor":"#6b4a2f","top":"tank","topColor":"#6a4c7a","bottom":"dark-denim-shorts","bottomColor":"#4a5a6a","shoes":"boots","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('a04b6bdb-b67c-415c-a377-dcf8bb966b47'::uuid, '{"skin":"#a8694a","eyes":"side-glance","closedEyes":"new-5","eyeColor":"#2a2420","brows":"slant","mouth":"wavy","mouthOpen":"round-o","hair":"low-bun-textured","hairColor":"#7a5a3a","top":"red-check-shirt","topColor":"#8b3a3a","bottom":"pants","bottomColor":"#6a4c7a","shoes":"sneakers","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('15c1b1b3-bb29-4b4e-8d98-2bc68d3c485f'::uuid, '{"skin":"#f6d1a5","eyes":"dot","closedEyes":"new-2","eyeColor":"#2a2420","brows":"thin-arch","mouth":"smile","mouthOpen":"big-smile","hair":"ponytail-textured","hairColor":"#5a3a24","top":"tshirt","topColor":"#b88a5a","bottom":"check-shorts","bottomColor":"#3f5f4f","shoes":"boots","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('f7266cdf-5875-4266-b41b-bc6f2d525064'::uuid, '{"skin":"#cc8860","eyes":"lidded","closedEyes":"new-3","eyeColor":"#2a2420","brows":"thin-slant","mouth":"soft-smile","mouthOpen":"round-o","hair":"twin-braids-textured","hairColor":"#3b2a20","top":"tshirt","topColor":"#2f3e56","bottom":"shorts","bottomColor":"#3f5f4f","shoes":"boots","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('a556787f-a677-40ac-ac22-0eee7bc8d221'::uuid, '{"skin":"#a8694a","eyes":"dot","closedEyes":"new-4","eyeColor":"#2a2420","brows":"wave","mouth":"soft-smile","mouthOpen":"laugh","hair":"spiky-up-textured","hairColor":"#1f1a17","top":"stripe-sweater","topColor":"#d8d4cc","bottom":"shorts","bottomColor":"#2f3e56","shoes":"boots","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('bd74afcc-99b7-4921-b218-9f01437b3c0c'::uuid, '{"skin":"#a8694a","eyes":"new-10","closedEyes":"new-4","eyeColor":"#2a2420","brows":"thin-slant","mouth":"smile","mouthOpen":"bucktooth","hair":"low-bun-textured","hairColor":"#2b2220","top":"me-crop-cardigan","topColor":"#b88a5a","bottom":"shorts","bottomColor":"#4a5a6a","shoes":"ribbon-boots","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('484d0cf7-f696-4aa0-b0f8-30cedac3bc60'::uuid, '{"skin":"#a8694a","eyes":"tall","closedEyes":"new-1","eyeColor":"#2a2420","brows":"flat","mouth":"smile","mouthOpen":"teeth-grin","hair":"slicked-back-textured","hairColor":"#6b4a2f","top":"stripe-sweater","topColor":"#3f5f4f","bottom":"shorts","bottomColor":"#4a5a6a","shoes":"ribbon-boots","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('f817e5c6-87c1-465e-8e58-5f8fc19be730'::uuid, '{"skin":"#f6d1a5","eyes":"new-3","closedEyes":"new-4","eyeColor":"#2a2420","brows":"curl","mouth":"smile","mouthOpen":"laugh","hair":"twin-braids-textured","hairColor":"#1f1a17","top":"two-tone-top","topColor":"#c7a46a","bottom":"check-shorts","bottomColor":"#5b6f9a","shoes":"boots","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('060c63f6-cefc-470f-ac53-cd7ad16e8d1b'::uuid, '{"skin":"#a8694a","eyes":"almond","closedEyes":"new-1","eyeColor":"#2a2420","brows":"curl","mouth":"soft-smile","mouthOpen":"wide-open","hair":"slicked-back-textured","hairColor":"#6b4a2f","top":"longsleeve","topColor":"#c9c2b4","bottom":"light-denim-shorts","bottomColor":"#3f5f4f","shoes":"boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('6c191b79-4c74-419a-b5df-e4f7b353d1f1'::uuid, '{"skin":"#a8694a","eyes":"new-6","closedEyes":"new-2","eyeColor":"#2a2420","brows":"thin-slant","mouth":"soft-smile","mouthOpen":"round-o","hair":"undercut-textured","hairColor":"#2b2220","top":"check-overalls","topColor":"#2e2e33","bottom":"pants","bottomColor":"#5b6f9a","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('ee4ff005-b2c1-4d3d-bf1f-fd5ca004ff4f'::uuid, '{"skin":"#e8b98a","eyes":"dot","closedEyes":"new-1","eyeColor":"#2a2420","brows":"wave","mouth":"wavy","mouthOpen":"gasp","hair":"spiky-up-textured","hairColor":"#4a3426","top":"tshirt","topColor":"#2e2e33","bottom":"light-denim-shorts","bottomColor":"#2f3e56","shoes":"boots","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('5a094430-98a9-440e-b9ef-a6f93afe8f57'::uuid, '{"skin":"#cc8860","eyes":"half","closedEyes":"new-4","eyeColor":"#2a2420","brows":"flat","mouth":"smile","mouthOpen":"wide-open","hair":"undercut-textured","hairColor":"#2b2220","top":"me-crop-cardigan","topColor":"#c9c2b4","bottom":"dark-jeans","bottomColor":"#6a4c7a","shoes":"sneakers","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('0e45b4ec-84b0-4ba3-bd6e-dae38fd01e79'::uuid, '{"skin":"#a8694a","eyes":"new-3","closedEyes":"new-3","eyeColor":"#2a2420","brows":"thin-slant","mouth":"smile","mouthOpen":"laugh","hair":"twin-braids-textured","hairColor":"#6b4a2f","top":"red-check-shirt","topColor":"#f1efe8","bottom":"light-denim-shorts","bottomColor":"#2e2e33","shoes":"boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('df4948d7-324c-4570-934a-ae0cd407ffc5'::uuid, '{"skin":"#cc8860","eyes":"dot","closedEyes":"new-3","eyeColor":"#2a2420","brows":"thin-slant","mouth":"smile","mouthOpen":"gasp","hair":"space-buns-textured","hairColor":"#4a3426","top":"stripe-sweater","topColor":"#c8c3ba","bottom":"light-jeans","bottomColor":"#f1efe8","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('917979a7-3659-45df-920e-0dc1cc77d298'::uuid, '{"skin":"#e8b98a","eyes":"new-7","closedEyes":"new-4","eyeColor":"#2a2420","brows":"thin-arch","mouth":"wavy","mouthOpen":"wide-open","hair":"ponytail-textured","hairColor":"#1f1a17","top":"red-check-shirt","topColor":"#c9c2b4","bottom":"light-jeans","bottomColor":"#c7a46a","shoes":"sneakers","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('a48dce37-711f-47b8-a255-42a66533f21e'::uuid, '{"skin":"#f6d1a5","eyes":"new-7","closedEyes":"new-4","eyeColor":"#2a2420","brows":"angled","mouth":"wavy","mouthOpen":"gasp","hair":"side-swept-textured","hairColor":"#5a3a24","top":"red-check-shirt","topColor":"#4a5a6a","bottom":"pants","bottomColor":"#c7a46a","shoes":"boots","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('eeb00f2b-c3db-4133-9108-9374ef2e899c'::uuid, '{"skin":"#f6d1a5","eyes":"new-4","closedEyes":"new-4","eyeColor":"#2a2420","brows":"angled","mouth":"soft-smile","mouthOpen":"laugh","hair":"ponytail-textured","hairColor":"#5a3a24","top":"two-tone-top","topColor":"#3f5f4f","bottom":"dark-denim-shorts","bottomColor":"#2e2e33","shoes":"sneakers","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('5c969576-fa03-42a0-86ba-2ad28a7ea42d'::uuid, '{"skin":"#f6d1a5","eyes":"new-5","closedEyes":"new-2","eyeColor":"#2a2420","brows":"wave","mouth":"smile","mouthOpen":"laugh","hair":"side-swept-textured","hairColor":"#2b2220","top":"two-tone-top","topColor":"#f1efe8","bottom":"check-shorts","bottomColor":"#c9c2b4","shoes":"ribbon-boots","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('e5e63cca-70ee-4e50-baca-732b6f5626ba'::uuid, '{"skin":"#f6d1a5","eyes":"new-4","closedEyes":"new-5","eyeColor":"#2a2420","brows":"feather","mouth":"wavy","mouthOpen":"laugh","hair":"space-buns-textured","hairColor":"#4a3426","top":"tshirt","topColor":"#7a8c6e","bottom":"dark-denim-shorts","bottomColor":"#c9c2b4","shoes":"boots","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('ca41ef86-aa72-4cc3-ab74-f01a1439618d'::uuid, '{"skin":"#f6d1a5","eyes":"new-6","closedEyes":"new-4","eyeColor":"#2a2420","brows":"thin-arch","mouth":"wavy","mouthOpen":"big-smile","hair":"twin-braids-textured","hairColor":"#5a3a24","top":"longsleeve","topColor":"#5b6f9a","bottom":"light-jeans","bottomColor":"#7a8c6e","shoes":"ribbon-boots","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('870c159e-e4e3-41b8-92f6-8d71e98ca812'::uuid, '{"skin":"#cc8860","eyes":"half","closedEyes":"new-5","eyeColor":"#2a2420","brows":"feather","mouth":"wavy","mouthOpen":"teeth-grin","hair":"twin-braids-textured","hairColor":"#4a3426","top":"tank","topColor":"#2e2e33","bottom":"dark-jeans","bottomColor":"#d8d4cc","shoes":"sneakers","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('b7e7fd2c-ebf6-4107-a64d-386370479527'::uuid, '{"skin":"#cc8860","eyes":"side-glance","closedEyes":"new-2","eyeColor":"#2a2420","brows":"feather","mouth":"soft-smile","mouthOpen":"tongue-open","hair":"spiky-up-textured","hairColor":"#1f1a17","top":"two-tone-top","topColor":"#7a8c6e","bottom":"check-shorts","bottomColor":"#2f3e56","shoes":"ribbon-boots","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('5f9b4746-1660-4bda-a5c2-b4d2529da368'::uuid, '{"skin":"#a8694a","eyes":"tiny-ring","closedEyes":"new-3","eyeColor":"#2a2420","brows":"angled","mouth":"wavy","mouthOpen":"round-o","hair":"side-swept-textured","hairColor":"#1f1a17","top":"tank","topColor":"#c7a46a","bottom":"shorts","bottomColor":"#2e2e33","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('49d7742c-ec14-441f-9446-29e61fe519b4'::uuid, '{"skin":"#a8694a","eyes":"sleepy","closedEyes":"new-2","eyeColor":"#2a2420","brows":"curl","mouth":"wavy","mouthOpen":"teeth-grin","hair":"space-buns-textured","hairColor":"#4a3426","top":"me-crop-cardigan","topColor":"#8b3a3a","bottom":"light-jeans","bottomColor":"#c8c3ba","shoes":"ribbon-boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('bd037039-238c-4a79-b6cf-68c6a7b78d3a'::uuid, '{"skin":"#cc8860","eyes":"new-5","closedEyes":"new-4","eyeColor":"#2a2420","brows":"thin-arch","mouth":"wavy","mouthOpen":"round-o","hair":"spiky-up-textured","hairColor":"#4a3426","top":"tank","topColor":"#3f5f4f","bottom":"dark-jeans","bottomColor":"#c9c2b4","shoes":"sneakers","shoesColor":"#2a2a2a","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('f8ba9b6a-f03a-4b4c-a5f2-7a26255a81fc'::uuid, '{"skin":"#e8b98a","eyes":"new-1","closedEyes":"new-4","eyeColor":"#2a2420","brows":"hook","mouth":"soft-smile","mouthOpen":"teeth-grin","hair":"space-buns-textured","hairColor":"#1f1a17","top":"red-check-shirt","topColor":"#b88a5a","bottom":"light-jeans","bottomColor":"#c9c2b4","shoes":"sneakers","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('9a3861c0-3f66-4ffc-ad0c-56c58981a0ca'::uuid, '{"skin":"#e8b98a","eyes":"almond","closedEyes":"new-4","eyeColor":"#2a2420","brows":"thin-slant","mouth":"soft-smile","mouthOpen":"bucktooth","hair":"undercut-textured","hairColor":"#2b2220","top":"longsleeve","topColor":"#c9c2b4","bottom":"dark-jeans","bottomColor":"#4a5a6a","shoes":"sneakers","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('35424e48-1073-4b65-9186-2fac535144b6'::uuid, '{"skin":"#f6d1a5","eyes":"new-8","closedEyes":"new-2","eyeColor":"#2a2420","brows":"curl","mouth":"smile","mouthOpen":"tongue-open","hair":"space-buns-textured","hairColor":"#4a3426","top":"me-crop-cardigan","topColor":"#c9c2b4","bottom":"pants","bottomColor":"#b88a5a","shoes":"sneakers","shoesColor":"#f4f4f4","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('5a9ded9b-06ba-4960-b73b-e9c440abeae3'::uuid, '{"skin":"#e8b98a","eyes":"dot","closedEyes":"new-4","eyeColor":"#2a2420","brows":"thin-slant","mouth":"smile","mouthOpen":"round-o","hair":"slicked-back-textured","hairColor":"#2b2220","top":"check-overalls","topColor":"#7a8c6e","bottom":"light-jeans","bottomColor":"#b88a5a","shoes":"sneakers","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb),
    ('0385443c-dcf6-43d0-b03a-0076ccda590d'::uuid, '{"skin":"#e8b98a","eyes":"new-7","closedEyes":"new-5","eyeColor":"#2a2420","brows":"angled","mouth":"soft-smile","mouthOpen":"laugh","hair":"undercut-textured","hairColor":"#4a3426","top":"longsleeve","topColor":"#c9c2b4","bottom":"shorts","bottomColor":"#2f3e56","shoes":"boots","shoesColor":"#6a4a35","eyeX":0,"eyeY":0,"eyeSize":0,"browY":0,"browSize":0,"mouthY":0,"mouthSize":0}'::jsonb)
) as v(id, avatar)
where p.id = v.id;

insert into public.bot_accounts (user_id)
select v.id from (values
  ('3e37b837-a36e-4f14-8076-941aa47fc09e'::uuid),
  ('5b722a71-4c10-4fd3-949f-0cf78358f200'::uuid),
  ('eaffc000-4a3e-497f-9b50-d38bbbf4e021'::uuid),
  ('672cf235-c651-4c66-98c3-3c4f7fd6c314'::uuid),
  ('d54c6c4f-c91d-46d4-ba14-60f2076d3382'::uuid),
  ('3a3fc8d1-7d32-48a3-acc5-40f7c648ff18'::uuid),
  ('44d85531-f55f-40aa-99e5-625ad0bfc7ad'::uuid),
  ('2253b57b-8239-4423-8055-0d3a5ad1ca5c'::uuid),
  ('59b7cd30-231f-4eb7-ab9c-755b8162355f'::uuid),
  ('0c10ec0d-0944-4440-a1ac-a1f9e4be344f'::uuid),
  ('1d63e723-15a4-45b6-ad91-0fdae9f55881'::uuid),
  ('a04b6bdb-b67c-415c-a377-dcf8bb966b47'::uuid),
  ('15c1b1b3-bb29-4b4e-8d98-2bc68d3c485f'::uuid),
  ('f7266cdf-5875-4266-b41b-bc6f2d525064'::uuid),
  ('a556787f-a677-40ac-ac22-0eee7bc8d221'::uuid),
  ('bd74afcc-99b7-4921-b218-9f01437b3c0c'::uuid),
  ('484d0cf7-f696-4aa0-b0f8-30cedac3bc60'::uuid),
  ('f817e5c6-87c1-465e-8e58-5f8fc19be730'::uuid),
  ('060c63f6-cefc-470f-ac53-cd7ad16e8d1b'::uuid),
  ('6c191b79-4c74-419a-b5df-e4f7b353d1f1'::uuid),
  ('ee4ff005-b2c1-4d3d-bf1f-fd5ca004ff4f'::uuid),
  ('5a094430-98a9-440e-b9ef-a6f93afe8f57'::uuid),
  ('0e45b4ec-84b0-4ba3-bd6e-dae38fd01e79'::uuid),
  ('df4948d7-324c-4570-934a-ae0cd407ffc5'::uuid),
  ('917979a7-3659-45df-920e-0dc1cc77d298'::uuid),
  ('a48dce37-711f-47b8-a255-42a66533f21e'::uuid),
  ('eeb00f2b-c3db-4133-9108-9374ef2e899c'::uuid),
  ('5c969576-fa03-42a0-86ba-2ad28a7ea42d'::uuid),
  ('e5e63cca-70ee-4e50-baca-732b6f5626ba'::uuid),
  ('ca41ef86-aa72-4cc3-ab74-f01a1439618d'::uuid),
  ('870c159e-e4e3-41b8-92f6-8d71e98ca812'::uuid),
  ('b7e7fd2c-ebf6-4107-a64d-386370479527'::uuid),
  ('5f9b4746-1660-4bda-a5c2-b4d2529da368'::uuid),
  ('49d7742c-ec14-441f-9446-29e61fe519b4'::uuid),
  ('bd037039-238c-4a79-b6cf-68c6a7b78d3a'::uuid),
  ('f8ba9b6a-f03a-4b4c-a5f2-7a26255a81fc'::uuid),
  ('9a3861c0-3f66-4ffc-ad0c-56c58981a0ca'::uuid),
  ('35424e48-1073-4b65-9186-2fac535144b6'::uuid),
  ('5a9ded9b-06ba-4960-b73b-e9c440abeae3'::uuid),
  ('0385443c-dcf6-43d0-b03a-0076ccda590d'::uuid)
) as v(id)
on conflict do nothing;

-- ---------------------------------------------------------------
-- 3. 기존 봇 이름 바꾸기 (닉네임만, #태그는 그대로라 친구 목록에서도 같은 봇)
-- ---------------------------------------------------------------
update public.profiles p
set nickname = v.new_name
from (values
  ('새벽공부', '야르렁'),
  ('라면한그릇', '냉동만두'),
  ('공부하자', '내일부터진짜'),
  ('월요병', '아돈빠가돈'),
  ('편입준비', '폐급재수생'),
  ('캠퍼스낭만', '휴학각'),
  ('눈사람', '띠용'),
  ('초록불유지', '엉덩이로공부'),
  ('오늘의목표', '계획만세움'),
  ('꿈꾸는중', '앉으면잠'),
  ('아메리카노', '카페인중독자'),
  ('달빛산책', '뽀짝'),
  ('한걸음씩', '숨쉬듯공부'),
  ('코딩하는곰', '인강노예'),
  ('수학싫어', '이도윤'),
  ('다시시작', '김서연'),
  ('자소서쓰는중', '박지호'),
  ('과제마감', '최유나'),
  ('집중력부족', '정민재'),
  ('독서실탈출', '한서윤'),
  ('햇살한줌', '송하은'),
  ('열공모드', '강태현'),
  ('오늘도화이팅', '윤하'),
  ('연필깎이', '연필'),
  ('호떡', '호떡이'),
  ('레몬에이드', '레몬'),
  ('몽글몽글', '몽글'),
  ('합격기원', '합격!!'),
  ('국시준비중', '국시D-60'),
  ('공시생', '공시7급'),
  ('기말폭격', '기말🔥'),
  ('토끼', '토끼🐰')
) as v(old_name, new_name)
where p.nickname = v.old_name
  and exists (select 1 from public.bot_accounts a where a.user_id = p.id);

-- ---------------------------------------------------------------
-- 4. 습관 정하기 (아직 없는 봇만. 다시 실행해도 바뀌지 않게)
-- ---------------------------------------------------------------
update public.bot_accounts
set study_mean  = 30 + floor(random() * 91)::int,
    sleep_len   = 360 + floor(random() * 181)::int,
    sleep_start = case when random() < 0.6 then (1320 + floor(random() * 301)::int) % 1440 -- 밤에 자는 봇: 22시~03시 사이에 잠듦
                       else floor(random() * 1440)::int end                                 -- 아무 때나 자는 봇 (밤샘·새벽형 등)
where study_mean is null;

-- ---------------------------------------------------------------
-- 5. 과목: 봇마다 1~3개. 기존 '공부'는 첫 과목 이름으로 바꿔 지난 기록이 그 과목으로 이어짐
-- ---------------------------------------------------------------
do $$
declare
  v_pool constant text[] := array['토익', '토익스피킹', '코딩', '알고리즘', '수학', '영어', '국어', '한국사', '정보처리기사', '컴활',
                                  '행정법', '회계', '전공', '과제', '논문', '수능 국어', '수능 수학', '일본어', '중국어', '독서',
                                  '경제학', '물리', '화학', '생명과학', '면접 준비', '자소서'];
  r      record;
  v_pick text[];
begin
  for r in select a.user_id from public.bot_accounts a
           where not exists (select 1 from public.subjects s where s.user_id = a.user_id and s.name <> '공부') loop
    select array_agg(x) into v_pick from (select x from unnest(v_pool) as x order by random() limit 1 + floor(random() * 3)::int) t;
    -- 첫 과목: '공부'가 있으면 이름을 바꾸고, 없으면(새 봇) 새로 만든다
    update public.subjects set name = v_pick[1] where user_id = r.user_id and name = '공부';
    insert into public.subjects (user_id, name) select r.user_id, x from unnest(v_pick) as x on conflict (user_id, name) do nothing;
    update public.bot_accounts set subject_id = (select id from public.subjects where user_id = r.user_id and name = v_pick[1])
    where user_id = r.user_id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------
-- 6. 공부를 시작해도 되는지: 자는 시간이 아니면 (하루 공부량 상한은 없앰)
-- ---------------------------------------------------------------
create or replace function public.bot_can_study(p_bot uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select ((extract(hour from s.t)::int * 60 + extract(minute from s.t)::int - coalesce(a.sleep_start, 0) + 1440) % 1440) >= coalesce(a.sleep_len, 0)
    from public.bot_accounts a, (select now() at time zone 'Asia/Seoul' as t) s
    where a.user_id = p_bot
  ), false);
$$;

revoke execute on function public.bot_can_study(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 7. 공부 시작 (0075 와 같고 두 가지만 바뀜): 과목을 그 봇의 과목 중 하나로, 공부 길이를 평소 길이의 0.4~2배로
-- ---------------------------------------------------------------
create or replace function public.bot_start(p_bot uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_arrive_lead constant interval := interval '45 seconds'; -- 자리를 잡고 화면에서 도착하기까지 (걸어 들어오는 모습)
  v_minutes     constant int := 720;
  pl            record;
  v_seat        int;
  v_seat_id     bigint;
  v_pass        uuid;
  v_session     uuid;
  v_arrive      timestamptz;
  v_study       double precision; -- 이번 공부 길이(초)
begin
  if not public.bot_can_study(p_bot) then
    return false;
  end if;

  -- 남아 있는 내 자리 기록이 있으면 정리 (한 사람은 자리 하나만)
  update public.seat_sessions set ended_at = now(), end_reason = 'returned' where user_id = p_bot and ended_at is null;

  -- 장소: 봇이 적은 곳 → 같으면 우선순위(광장 먼저) → 무작위
  for pl in
    select p.key, p.slug, p.seats, br.id as branch_id
    from public.bot_places p
    join public.branches br on br.slug = p.slug
    order by (select count(*) from public.bot_accounts a where a.place_key = p.key and a.state = 'studying'),
             p.priority,
             random()
  loop
    -- 자리: 무작위 순서. 사람이든 봇이든 앉은 자리, 같은 장소의 다른 봇과 번호가 2 이하로 가까운 자리는 건너뜀
    for v_seat in
      select n from unnest(pl.seats) as n
      where not exists (
          select 1 from public.seat_sessions ss join public.seats st on st.id = ss.seat_id
          where st.branch_id = pl.branch_id and st.seat_number = n and ss.ended_at is null and ss.channel = 1)
        and not exists (
          select 1 from public.bot_accounts a
          where a.state = 'studying' and a.slug = pl.slug and abs(a.seat_number - n) <= 2)
      order by random()
    loop
      select id into v_seat_id from public.seats where branch_id = pl.branch_id and seat_number = v_seat;
      continue when v_seat_id is null;
      begin
        insert into public.passes (user_id, branch_id, duration_minutes) values (p_bot, pl.branch_id, v_minutes) returning id into v_pass;
        insert into public.seat_sessions (user_id, seat_id, pass_id, expires_at, channel)
        values (p_bot, v_seat_id, v_pass, now() + make_interval(mins => v_minutes), 1)
        returning id into v_session;
      exception when unique_violation then
        continue; -- 그사이 누가 앉음
      end;
      v_arrive := now() + v_arrive_lead;
      -- 공부 길이: 평소 길이의 0.4~2배, 적어도 10분 (0080)
      v_study := greatest(600, coalesce((select study_mean from public.bot_accounts where user_id = p_bot), 50) * 60 * (0.4 + random() * 1.6));
      update public.bot_accounts
      set state = 'studying', place_key = pl.key, slug = pl.slug, seat_number = v_seat, session_id = v_session,
          arrive_at = v_arrive, logged_at = v_arrive,
          until_at = v_arrive + make_interval(secs => v_study),
          -- 과목: 이 봇의 쓰는 과목 중 하나 (0080)
          subject_id = coalesce((select s.id from public.subjects s where s.user_id = p_bot and s.archived_at is null order by random() limit 1), subject_id)
      where user_id = p_bot;
      return true;
    end loop;
  end loop;
  return false;
end;
$$;

-- ---------------------------------------------------------------
-- 8. 자리 떠나기 (0075 와 같고 휴식 길이만 바뀜): 대부분 3~12분, 가끔 12~30분, 더 가끔 30~90분(밥)
-- ---------------------------------------------------------------
create or replace function public.bot_leave(p_bot uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b      public.bot_accounts;
  v_left timestamptz;
  v_r    double precision := random();
  v_rest int; -- 휴식(분)
begin
  select * into b from public.bot_accounts where user_id = p_bot;
  if b.state = 'studying' then
    -- 화면은 until_at 에 걸어 나감. 아직 도착 전이면 화면에 나타난 적이 없으므로 걸어 나가는 모습도 없음(null)
    v_left := case when now() < b.arrive_at then null else least(b.until_at, now()) end;
    perform public.bot_log(p_bot, coalesce(v_left, now()));
    update public.seat_sessions set ended_at = now(), end_reason = 'returned' where id = b.session_id and ended_at is null;
  else
    v_left := b.left_at; -- 이미 쉬는 중: 걸어 나간 시각 그대로
  end if;
  v_rest := case when v_r < 0.12 then 30 + floor(random() * 61)::int -- 밥 먹으러 (12%)
                 when v_r < 0.40 then 12 + floor(random() * 19)::int -- 조금 길게 (28%)
                 else 3 + floor(random() * 10)::int end;             -- 잠깐 (60%)
  update public.bot_accounts
  set state = p_state, session_id = null, left_at = v_left, arrive_at = null, logged_at = null,
      until_at = case when p_state = 'break' then now() + make_interval(mins => v_rest) else null end
  where user_id = p_bot;
end;
$$;

commit;
