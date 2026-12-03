-- 두뜀 0085: 관리자가 최소 봇 수를 바꾸면 그 채널을 바로 맞춤 (#646)
--
-- 문제
--   0083 의 bot_tick 은 봇이 많을 때 쉬는 봇만 바로 내보내고, 공부 중인 봇은 공부를 마치면(12분~4시간) 나가게 둔다.
--   사람이 줄어들 때는 봇이 갑자기 사라지지 않아 자연스럽지만, 관리자가 최소 봇 수를 줄였을 때도 숫자가 한참 안 맞았다.
--   (2026-12-03 화면 확인: 2채널을 5 → 3으로 줄였는데 4로 남음)
--
-- 방법
--   set_bot_channel_min 이 bot_tick 을 돈 뒤, 그 채널에 공식보다 많은 봇이 남아 있으면 공부 중이어도 바로 내보낸다.
--   공식은 bot_tick(0083)과 같다: 꺼져 있으면 0, 아니면 min(최소 봇 수 + 2 × 그 채널 사람, 20).
--   사람이 줄어들 때(예약 작업)는 지금처럼 공부를 마치면 나간다. 다른 채널은 건드리지 않는다.
--
-- 적용할 DB: 서비스 Supabase (develop 머지 전). 실험 DB 에는 적용하지 않는다.
begin;

create or replace function public.set_bot_channel_min(p_channel int, p_min int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_per_channel constant int := 20; -- bot_tick(0083)과 같은 값
  c_per_person      constant int := 2;  -- bot_tick(0083)과 같은 값
  v_real   int;
  v_want   int;
  v_active int;
  r        record;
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
  perform public.bot_tick(); -- 늘리기, 쉬는 봇 내보내기 (같은 트랜잭션이라 bot_tick 의 잠금이 끝까지 이어짐)

  -- 그래도 많으면(공부 중인 봇) 바로 내보냄
  select count(*) into v_real
  from public.user_presence p
  where p.last_seen_at > now() - interval '2 minutes' and p.channel = p_channel
    and not exists (select 1 from public.bot_accounts a where a.user_id = p.user_id);
  v_want := case when coalesce((select enabled from public.bot_settings), false)
                 then least(c_max_per_channel, p_min + c_per_person * v_real) else 0 end;
  select count(*) into v_active from public.bot_accounts where state <> 'off' and channel = p_channel;
  if v_active > v_want then
    for r in select user_id from public.bot_accounts where state <> 'off' and channel = p_channel
             order by (state = 'break') desc, random() limit v_active - v_want loop
      perform public.bot_leave(r.user_id, 'off');
    end loop;
  end if;
  return p_min;
end;
$$;

revoke execute on function public.set_bot_channel_min(int, int) from public, anon;
grant execute on function public.set_bot_channel_min(int, int) to authenticated;

commit;
