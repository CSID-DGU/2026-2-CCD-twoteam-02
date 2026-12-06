-- 두뜀 0086: 폰 묶기 연결 코드를 계정마다 하나로 고정 (#658)
--
-- 문제
--   폰 묶기 연결 코드(QR 에 든 폰 주소 /phone/코드)를 PC 브라우저(localStorage)에만 기억해서,
--   다른 컴퓨터·다른 브라우저·시크릿 창에서 공부하면 QR 이 달라졌다.
--   폰 홈 화면에 추가해 둔 폰 화면도 그때부터 이어지지 않았다.
--
-- 방법
--   phone_links: 사람마다 한 줄, 연결 코드. 어느 컴퓨터에서 공부하든 같은 코드(같은 QR)를 쓴다.
--   코드는 폰과 PC 를 잇는 방 열쇠라 본인만 읽고 바꾼다(RLS). 친구도 읽는 profiles 에 넣지 않은 이유다.
--   코드는 화면이 만든다(16바이트 난수, 소문자 16진수 32자리). [새 QR 만들기]를 누를 때만 바꾼다.
--
-- 적용할 DB: 서비스 Supabase (develop 머지 전).
--   적용 전에 화면이 먼저 배포돼도 깨지지 않는다(읽기·쓰기에 실패하면 브라우저에 기억한 코드를 그대로 씀).
begin;

create table public.phone_links (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code       text not null check (code ~ '^[0-9a-f]{32}$'),
  updated_at timestamptz not null default now()
);

comment on table public.phone_links is
  '폰 묶기 연결 코드. 사람마다 하나, 본인만 읽고 바꿈. [새 QR 만들기]를 누를 때만 바뀜. (0086, #658)';

alter table public.phone_links enable row level security;
revoke all on public.phone_links from anon, authenticated;
grant select, insert, update on public.phone_links to authenticated;

create policy phone_links_select_own on public.phone_links
  for select to authenticated using (user_id = auth.uid());
create policy phone_links_insert_own on public.phone_links
  for insert to authenticated with check (user_id = auth.uid());
create policy phone_links_update_own on public.phone_links
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;
