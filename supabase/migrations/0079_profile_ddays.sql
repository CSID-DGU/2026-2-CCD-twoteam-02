-- 플래너의 D-day 목록. 예전에는 하루 장(planner_pages.data.dday)마다 적어 매일 다시 써야 했는데,
-- 한 번 정하면 날마다 숫자만 줄어드는 것이라 계정에 한 번 저장하고 플래너의 [D-day] 탭에서 관리합니다.
-- 값: [{ "label": "중간고사", "date": "2026-12-10" }, ...] 최대 3개. 모양 검사는 화면(plannerLogic.normalizeDdays)이 다시 합니다.
-- profiles 는 본인 행만 읽고 고칠 수 있는 기존 정책(0004)이라 다른 사람에게 보이지 않고, 정책은 바꾸지 않습니다.

begin;

alter table public.profiles
  add column ddays jsonb not null default '[]'::jsonb
  check (jsonb_typeof(ddays) = 'array' and jsonb_array_length(ddays) <= 3);

comment on column public.profiles.ddays is
  '플래너 D-day 목록 [{label, date(YYYY-MM-DD)}], 최대 3개. 본인만 읽고 고친다(0004).';

commit;
