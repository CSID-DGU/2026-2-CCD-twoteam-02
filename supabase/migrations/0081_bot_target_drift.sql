-- 두뜀 0081: 봇 인원이 목표 인원 ±5 안에서 천천히 오르내리게 (#620)
--
-- 문제
--   bot_tick(0076)이 "실제 접속자 + 봇 = 목표 인원"을 매분 정확히 맞춰, 언제 들어가도 같은 인원(예: 38명)이 보였다.
--   또 목표보다 많으면 공부 중인 봇도 그 자리에서 나가, 인원을 흔들면 공부하던 봇이 갑자기 사라진다.
--
-- 방법
--   1) bot_settings.drift: 목표 인원에 더하는 값(-5~+5). 매분 1/4 확률로 ±1 움직여(한 걸음씩 무작위로 걷기),
--      몇 분마다 한 명씩 늘거나 줄며 한두 시간에 걸쳐 목표 ±5 사이를 오간다. 매분 새로 뽑으면 봇이 매분 들락날락해 더 이상하다.
--   2) 목표보다 많을 때: 쉬는 봇부터 내보내고, 쉬는 시간이 끝난 봇은 다시 앉히지 않는다. 공부 중인 봇은 공부를 마치면 나간다.
--      다만 DRIFT_MAX(5)명보다 많이 넘치면(관리자가 목표를 크게 줄였거나 사람이 한꺼번에 들어옴) 공부 중인 봇도 바로 나간다.
--      봇을 끄면 지금처럼 모두 바로 나간다.
--
-- 적용할 DB: 서비스 Supabase (develop 머지 전). 실험 DB 에는 적용하지 않는다.
begin;

alter table public.bot_settings
  add column drift int not null default 0 check (drift between -5 and 5);
comment on column public.bot_settings.drift is
  '목표 인원에 더하는 값(-5~+5). bot_tick 이 매분 1/4 확률로 ±1 움직여, 보이는 인원이 목표 ±5 안에서 천천히 오르내린다 (0081)';

create or replace function public.bot_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_drift_max  constant int := 5;    -- 목표 인원에서 벗어나는 최대 인원
  c_drift_step constant float := 0.25; -- 매분 drift 가 움직일 확률
  v_target  int; -- bot_settings.target (0076)
  v_drift   int; -- bot_settings.drift (0081)
  v_enabled boolean;
  v_real    int;
  v_want    int;
  v_active  int;
  v_over    int;
  r         record;
begin
  perform pg_advisory_xact_lock(hashtext('bot_tick')); -- 예약 작업과 켜기·끄기가 겹치지 않게

  -- 목표 인원 흔들기: 가끔 한 걸음(±1)씩. 끝(±5)에 닿으면 그 자리에 머물거나 돌아온다
  update public.bot_settings
  set drift = greatest(-c_drift_max, least(c_drift_max, drift + case when random() < 0.5 then -1 else 1 end))
  where id and random() < c_drift_step;

  select coalesce(s.enabled, false), coalesce(s.target, 0), coalesce(s.drift, 0)
  into v_enabled, v_target, v_drift from public.bot_settings s;
  select count(*) into v_real
  from public.user_presence p
  where p.last_seen_at > now() - interval '2 minutes'
    and not exists (select 1 from public.bot_accounts a where a.user_id = p.user_id);
  v_want := case when v_enabled and v_target > 0 -- 목표 0명이면 흔들지 않고 봇 없음
                 then greatest(0, least((select count(*) from public.bot_accounts)::int, v_target + v_drift - v_real))
                 else 0 end;

  -- 공부가 끝난 봇은 쉬러
  for r in select user_id from public.bot_accounts where state = 'studying' and until_at <= now() loop
    perform public.bot_leave(r.user_id, 'break');
  end loop;

  -- 휴식이 끝난 봇: 인원이 넘치면 그대로 나가고, 아니면 다시 빈자리로
  select count(*) into v_active from public.bot_accounts where state <> 'off';
  for r in select user_id from public.bot_accounts where state = 'break' and until_at <= now() loop
    if v_active > v_want or not public.bot_start(r.user_id) then
      perform public.bot_leave(r.user_id, 'off'); -- 넘치거나, 밤(잠자는 시간)이거나 빈자리가 없음 (아래에서 다른 봇이 채움)
      v_active := v_active - 1;
    end if;
  end loop;

  -- 인원 맞추기
  v_over := v_active - v_want;
  if v_over > 0 then
    -- 많으면 쉬는 봇부터 내보냄. 공부 중인 봇은 공부를 마치고 나가게 두되, 많이 넘치거나 꺼졌으면 바로 내보냄
    for r in select user_id from public.bot_accounts
             where state = 'break' or (state = 'studying' and (not v_enabled or v_over > c_drift_max))
             order by (state = 'break') desc, random() limit v_over loop
      perform public.bot_leave(r.user_id, 'off');
    end loop;
  elsif v_over < 0 then
    -- 공부할 수 있는 봇(잠자는 시간이 아님)을 찾을 때까지 차례로 해 봄
    for r in select user_id from public.bot_accounts where state = 'off' order by random() loop
      exit when v_active >= v_want;
      if public.bot_start(r.user_id) then
        v_active := v_active + 1;
      end if;
    end loop;
  end if;

  -- 공부 기록: 5분마다 한 조각
  for r in select user_id from public.bot_accounts where state = 'studying' and logged_at <= now() - interval '5 minutes' loop
    perform public.bot_log(r.user_id, now());
  end loop;

  -- 접속 신호: 자리 자동 반납(0017)에 걸리지 않게, 친구 목록 마지막 접속(0073)도 사람처럼
  update public.seat_sessions ss set last_seen_at = now()
  from public.bot_accounts a where a.session_id = ss.id and ss.ended_at is null;
  insert into public.user_presence (user_id, last_seen_at)
  select user_id, now() from public.bot_accounts where state <> 'off'
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at;
end;
$$;

revoke execute on function public.bot_tick() from public, anon, authenticated;

commit;
