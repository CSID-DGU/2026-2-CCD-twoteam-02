-- 두뜀 0083: 봇을 채널마다 따로, 그 채널 사람 수에 따라 (#646)
--
-- 문제
--   봇(0075~0081)은 1채널에만 앉고, 목표 인원을 사이트 전체 기준으로 맞췄다. 그래서 1채널에 봇이 몰리고 다른 채널은 비었다.
--   또 화면 인원에 봇을 넣으면 채널 정원(사람 20)을 넘어 "22/20" 처럼 보인다.
--
-- 방법
--   1) 채널 1~6마다 봇 수 = min(최소 봇 수 + 2 × 그 채널 실제 사람, 20). 화면은 정원을 40(사람 20 + 봇 20)으로 보인다.
--      봇이 상한 20에 사람보다 먼저 닿으므로(최소 봇 수가 0이어도 사람 10명에서) 40/40 은 사람이 20명일 때만 나온다.
--   2) 채널별 실제 사람은 접속 신호에 실린 채널(user_presence.channel, 0082)로 센다. 최근 2분, 봇 빼고.
--   3) 최소 봇 수는 채널마다 관리자가 정한다(bot_channel_settings, 0~20, 기본 5). 팀만 바꾼다(set_bot_channel_min).
--   4) 목표 인원(target)과 흔들기(drift, 0081)는 쓰지 않는다. 칸은 남긴다(지우면 예전 화면의 설정 읽기가 깨짐).
--   5) 많으면 쉬는 봇부터 내보내고, 공부 중인 봇은 공부를 마치면 나간다. 상한 20을 넘거나 꺼졌으면 공부 중이어도 바로 나간다.
--   6) 봇이 나가도(off) 마지막 채널은 남긴다(slug 처럼). 화면이 나간 지 1분 안의 봇을 그 채널에서 걸어 나가게 그린다.
--
-- 상수 c_channels(6)·c_max_per_channel(20)은 중계 서버 relay/src/relayLogic.ts 의 BASE_CHANNELS·CHANNEL_CAPACITY 와 맞춘다.
--
-- 적용할 DB: 서비스 Supabase (0082 다음, develop 머지 전). 봇을 끈 뒤 적용한다. 실험 DB 에는 적용하지 않는다.
begin;

-- ---------------------------------------------------------------
-- 1. 채널별 최소 봇 수
-- ---------------------------------------------------------------
create table public.bot_channel_settings (
  channel    smallint primary key check (channel between 1 and 6),
  min_bots   int not null default 5 check (min_bots between 0 and 20),
  updated_at timestamptz,
  updated_by uuid
);
insert into public.bot_channel_settings (channel) select generate_series(1, 6);
alter table public.bot_channel_settings enable row level security;
create policy "로그인하면 채널별 최소 봇 수를 읽는다" on public.bot_channel_settings for select to authenticated using (true);
comment on table public.bot_channel_settings is
  '채널별 최소 봇 수 (#646). 봇 수 = min(최소 봇 수 + 2 × 그 채널 사람, 20). 바꾸기는 set_bot_channel_min() (팀만). (0083)';

comment on column public.bot_settings.target is '0083 부터 쓰지 않는다 (채널별 bot_channel_settings). 예전 화면이 읽어 칸만 남긴다.';
comment on column public.bot_settings.drift is '0083 부터 쓰지 않는다. 예전 화면이 읽어 칸만 남긴다.';

-- ---------------------------------------------------------------
-- 2. 봇의 채널
-- ---------------------------------------------------------------
alter table public.bot_accounts
  add column channel smallint check (channel between 1 and 6);
comment on column public.bot_accounts.channel is '지금(나갔으면 마지막) 채널. 활동 봇은 이 채널 인원으로 센다 (0083)';

-- 지금 앉아 있거나 쉬는 봇은 모두 1채널이었다
update public.bot_accounts set channel = 1 where state <> 'off';

-- ---------------------------------------------------------------
-- 3. 공부 시작: 채널을 받는다 (0080 과 같고 채널만 바뀜)
-- ---------------------------------------------------------------
drop function public.bot_start(uuid);

create function public.bot_start(p_bot uuid, p_channel int)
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
  if p_channel is null or p_channel not between 1 and 6 or not public.bot_can_study(p_bot) then
    return false;
  end if;

  -- 남아 있는 내 자리 기록이 있으면 정리 (한 사람은 자리 하나만)
  update public.seat_sessions set ended_at = now(), end_reason = 'returned' where user_id = p_bot and ended_at is null;

  -- 장소: 이 채널에 봇이 적은 곳 → 같으면 우선순위(광장 먼저) → 무작위
  for pl in
    select p.key, p.slug, p.seats, br.id as branch_id
    from public.bot_places p
    join public.branches br on br.slug = p.slug
    order by (select count(*) from public.bot_accounts a where a.place_key = p.key and a.state = 'studying' and a.channel = p_channel),
             p.priority,
             random()
  loop
    -- 자리: 무작위 순서. 이 채널에서 사람이든 봇이든 앉은 자리, 같은 채널·장소의 다른 봇과 번호가 2 이하로 가까운 자리는 건너뜀
    for v_seat in
      select n from unnest(pl.seats) as n
      where not exists (
          select 1 from public.seat_sessions ss join public.seats st on st.id = ss.seat_id
          where st.branch_id = pl.branch_id and st.seat_number = n and ss.ended_at is null and ss.channel = p_channel)
        and not exists (
          select 1 from public.bot_accounts a
          where a.state = 'studying' and a.channel = p_channel and a.slug = pl.slug and abs(a.seat_number - n) <= 2)
      order by random()
    loop
      select id into v_seat_id from public.seats where branch_id = pl.branch_id and seat_number = v_seat;
      continue when v_seat_id is null;
      begin
        insert into public.passes (user_id, branch_id, duration_minutes) values (p_bot, pl.branch_id, v_minutes) returning id into v_pass;
        insert into public.seat_sessions (user_id, seat_id, pass_id, expires_at, channel)
        values (p_bot, v_seat_id, v_pass, now() + make_interval(mins => v_minutes), p_channel)
        returning id into v_session;
      exception when unique_violation then
        continue; -- 그사이 누가 앉음
      end;
      v_arrive := now() + v_arrive_lead;
      -- 공부 길이: 평소 길이의 0.4~2배, 적어도 10분 (0080)
      v_study := greatest(600, coalesce((select study_mean from public.bot_accounts where user_id = p_bot), 50) * 60 * (0.4 + random() * 1.6));
      update public.bot_accounts
      set state = 'studying', channel = p_channel, place_key = pl.key, slug = pl.slug, seat_number = v_seat, session_id = v_session,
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

revoke execute on function public.bot_start(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 4. 1분마다: 채널마다 봇 맞추기
-- ---------------------------------------------------------------
create or replace function public.bot_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_channels        constant int := 6;  -- 봇을 두는 채널 1~6 (relay BASE_CHANNELS)
  c_max_per_channel constant int := 20; -- 채널마다 봇 상한 (relay CHANNEL_CAPACITY 와 같은 수. 화면 정원 40 = 사람 20 + 봇 20)
  c_per_person      constant int := 2;  -- 사람 1명마다 늘리는 봇
  v_enabled boolean;
  v_real    int;
  v_want    int;
  v_active  int;
  v_over    int;
  v_cut     int;
  n         int;
  r         record;
begin
  perform pg_advisory_xact_lock(hashtext('bot_tick')); -- 예약 작업과 켜기·끄기·설정 바꾸기가 겹치지 않게

  v_enabled := coalesce((select enabled from public.bot_settings), false);

  -- 공부가 끝난 봇은 쉬러
  for r in select user_id from public.bot_accounts where state = 'studying' and until_at <= now() loop
    perform public.bot_leave(r.user_id, 'break');
  end loop;

  for n in 1 .. c_channels loop
    -- 이 채널의 실제 사람 (최근 2분 안에 접속 신호, 봇 빼고)
    select count(*) into v_real
    from public.user_presence p
    where p.last_seen_at > now() - interval '2 minutes' and p.channel = n
      and not exists (select 1 from public.bot_accounts a where a.user_id = p.user_id);
    v_want := case when v_enabled
                   then least(c_max_per_channel,
                              coalesce((select min_bots from public.bot_channel_settings where channel = n), 0) + c_per_person * v_real)
                   else 0 end;
    select count(*) into v_active from public.bot_accounts where state <> 'off' and channel = n;

    -- 휴식이 끝난 봇: 넘치면 그대로 나가고, 아니면 같은 채널 빈자리로
    for r in select user_id from public.bot_accounts where state = 'break' and channel = n and until_at <= now() loop
      if v_active > v_want or not public.bot_start(r.user_id, n) then
        perform public.bot_leave(r.user_id, 'off'); -- 넘치거나, 잠자는 시간이거나 빈자리가 없음
        v_active := v_active - 1;
      end if;
    end loop;

    v_over := v_active - v_want;
    if v_over > 0 then
      -- 많으면 쉬는 봇부터 내보냄
      for r in select user_id from public.bot_accounts where state = 'break' and channel = n order by random() limit v_over loop
        perform public.bot_leave(r.user_id, 'off');
        v_active := v_active - 1;
      end loop;
      -- 공부 중인 봇은 공부를 마치고 나가게 두되, 꺼졌으면 모두, 상한을 넘으면 넘친 만큼 바로 내보냄
      v_cut := case when not v_enabled then v_active else v_active - c_max_per_channel end;
      if v_cut > 0 then
        for r in select user_id from public.bot_accounts where state = 'studying' and channel = n order by random() limit v_cut loop
          perform public.bot_leave(r.user_id, 'off');
        end loop;
      end if;
    elsif v_over < 0 then
      -- 공부할 수 있는 봇(잠자는 시간이 아님)을 찾을 때까지 차례로 해 봄
      for r in select user_id from public.bot_accounts where state = 'off' order by random() loop
        exit when v_active >= v_want;
        if public.bot_start(r.user_id, n) then
          v_active := v_active + 1;
        end if;
      end loop;
    end if;
  end loop;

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

-- ---------------------------------------------------------------
-- 5. 채널별 최소 봇 수 바꾸기 (팀만). 바로 한 번 움직인다
-- ---------------------------------------------------------------
create function public.set_bot_channel_min(p_channel int, p_min int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_team() then
    raise exception '팀원만 바꿀 수 있습니다.' using errcode = '42501';
  end if;
  if p_channel is null or p_channel not between 1 and 6 then
    raise exception '채널은 1~6번입니다.' using errcode = '22023';
  end if;
  if p_min is null or p_min not between 0 and 20 then
    raise exception '최소 봇 수는 0~20명입니다.' using errcode = '22023';
  end if;
  update public.bot_channel_settings set min_bots = p_min, updated_at = now(), updated_by = auth.uid() where channel = p_channel;
  perform public.bot_tick();
  return p_min;
end;
$$;

revoke execute on function public.set_bot_channel_min(int, int) from public, anon;
grant execute on function public.set_bot_channel_min(int, int) to authenticated;

-- ---------------------------------------------------------------
-- 6. 봇 현황
--    bot_presence_all(): 새 화면용. 모든 채널 봇을 채널과 같이 돌려준다.
--    bot_presence(): 예전 화면용. 1채널 봇만 돌려준다. 배포 뒤에도 새로고침하지 않은 탭은 봇의 채널을 몰라
--      모든 봇을 1채널에 그리므로, 그 탭에는 1채널 봇만 보내 2~6채널 봇이 1채널 자리에 겹쳐 보이지 않게 한다.
-- ---------------------------------------------------------------
create function public.bot_presence_all()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'now', now(),
    'bots', coalesce(jsonb_agg(jsonb_build_object(
      'id', a.user_id, 'nickname', p.nickname, 'avatar', p.avatar, 'state', a.state, 'channel', a.channel,
      'slug', a.slug, 'seat', a.seat_number, 'arrive_at', a.arrive_at, 'until_at', a.until_at, 'left_at', a.left_at
    )), '[]'::jsonb))
  from public.bot_accounts a
  join public.profiles p on p.id = a.user_id
  where (select enabled from public.bot_settings) and (a.state <> 'off' or a.left_at > now() - interval '1 minute');
$$;

revoke execute on function public.bot_presence_all() from public, anon;
grant execute on function public.bot_presence_all() to authenticated;

create or replace function public.bot_presence()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'now', now(),
    'bots', coalesce(jsonb_agg(jsonb_build_object(
      'id', a.user_id, 'nickname', p.nickname, 'avatar', p.avatar, 'state', a.state, 'channel', a.channel,
      'slug', a.slug, 'seat', a.seat_number, 'arrive_at', a.arrive_at, 'until_at', a.until_at, 'left_at', a.left_at
    )), '[]'::jsonb))
  from public.bot_accounts a
  join public.profiles p on p.id = a.user_id
  where (select enabled from public.bot_settings) and (a.state <> 'off' or a.left_at > now() - interval '1 minute')
    and coalesce(a.channel, 1) = 1;
$$;

commit;

notify pgrst, 'reload schema';
