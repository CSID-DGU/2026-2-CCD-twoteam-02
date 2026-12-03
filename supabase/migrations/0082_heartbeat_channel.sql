-- 두뜀 0082: 접속 신호에 채널 번호 남기기 (#646)
--
-- 문제
--   봇을 채널마다 사람 수에 맞춰 두려면(0083) DB 가 채널별 실제 인원을 알아야 한다.
--   채널 번호는 중계 서버만 알고, DB 에는 "최근에 접속했는지"(user_presence, 0073)만 있다.
--
-- 방법
--   화면이 이미 1분마다 부르는 접속 신호 heartbeat() 에 내 채널 번호를 같이 보내 user_presence.channel 에 남긴다.
--   새 요청도, 중계 서버가 DB 에 쓰는 비밀값도 필요 없다. 일반 페이지에 있는 사람도 마지막 채널을 보내 서버 정원과 같은 기준이다.
--   채널 번호를 속여도 봇 수만 틀어지고 정원은 중계 서버가 지킨다.
--
--   create or replace 로 인자를 더하지 않는다. 같은 이름 함수가 둘(heartbeat(), heartbeat(int))이 되면
--   인자 없이 부르는 예전 화면이 "function is not unique" 로 깨진다. 지우고 하나로 다시 만들면 기본값 덕분에 예전 화면도 그대로 불린다.
--   채널 없이 부르면(예전 화면, 자리 시간 표시 SeatTimeCorner, 실험 배포) 기존 채널을 그대로 둔다.
--
-- 적용할 DB: 서비스 Supabase (develop 머지 전, 화면보다 먼저). 운영 Supabase 는 main 에 올리기 전. 실험 DB 에는 적용하지 않는다.
begin;

alter table public.user_presence
  add column channel smallint check (channel between 1 and 999);

comment on column public.user_presence.channel is
  '마지막 접속 신호를 보낸 채널. 일반 페이지에 있어도 마지막 채널. bot_tick 이 채널별 실제 인원을 센다 (0082)';

drop function public.heartbeat();

create function public.heartbeat(p_channel int default null)
returns table (kind text, number int, expires_at timestamptz, expired boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := auth.uid();
  v_channel smallint := case when p_channel between 1 and 999 then p_channel end; -- 범위 밖은 없는 것으로
begin
  if v_user is null then
    raise exception '로그인이 필요합니다.' using errcode = '28000';
  end if;

  -- 마지막 접속 시각과 채널 (채널을 안 보내면 기존 값 유지)
  insert into public.user_presence (user_id, last_seen_at, channel)
  values (v_user, now(), v_channel)
  on conflict (user_id) do update
    set last_seen_at = excluded.last_seen_at,
        channel = coalesce(excluded.channel, public.user_presence.channel);

  update public.seat_sessions set last_seen_at = now()
  where user_id = v_user and ended_at is null;

  update public.room_sessions set last_seen_at = now()
  where user_id = v_user and ended_at is null;

  return query
    select 'seat', s.seat_number, ss.expires_at, ss.expires_at <= now()
    from public.seat_sessions ss
    join public.seats s on s.id = ss.seat_id
    where ss.user_id = v_user and ss.ended_at is null
    union all
    select 'room', r.room_number, rs.expires_at, rs.expires_at <= now()
    from public.room_sessions rs
    join public.rooms r on r.id = rs.room_id
    where rs.user_id = v_user and rs.ended_at is null;
end;
$$;

revoke execute on function public.heartbeat(int) from public, anon;
grant execute on function public.heartbeat(int) to authenticated;

comment on function public.heartbeat(int) is
  '아직 접속해 있다고 알리고 지금 쓰는 자리를 돌려준다. 화면이 1분마다 부른다. p_channel: 내 채널 (#155, 0073, 0082)';

commit;

-- 화면 쪽 API(PostgREST)가 바뀐 함수를 바로 알도록 스키마 정보를 다시 읽게 한다.
notify pgrst, 'reload schema';
