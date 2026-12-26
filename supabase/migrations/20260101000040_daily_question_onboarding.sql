-- سؤال المملكة اليومي وبداية العضو الجديد.
alter table public.wallets alter column balance set default 200;

create table if not exists public.daily_questions (
  id bigint generated always as identity primary key,
  question_ar text not null,
  choices jsonb not null,
  correct_index int not null check (correct_index between 0 and 3),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.daily_questions enable row level security;
revoke all on public.daily_questions from anon, authenticated;

insert into public.daily_questions (question_ar, choices, correct_index)
select * from (values
  ('مين بطل أنمي ون بيس؟', '["لوفي","زورو","سانجي","نامي"]'::jsonb, 0),
  ('كام عدد ألوان قوس قزح؟', '["5","6","7","8"]'::jsonb, 2),
  ('مين صاحب الشارينغان في ناروتو؟', '["ناروتو","ساسكي","ساكورا","روك لي"]'::jsonb, 1),
  ('أكبر كوكب في المجموعة الشمسية؟', '["زحل","المريخ","الأرض","المشتري"]'::jsonb, 3),
  ('مين المحقق الصغير في أنمي كونان؟', '["كايتو","هيجي","كونان","موري"]'::jsonb, 2),
  ('كام دقيقة في الساعتين؟', '["100","120","140","160"]'::jsonb, 1),
  ('مين قائد فرقة الاستطلاع في هجوم العمالقة؟', '["إيرين","ليفاي","أرمين","جان"]'::jsonb, 1),
  ('عاصمة اليابان إيه؟', '["أوساكا","كيوتو","طوكيو","ناغويا"]'::jsonb, 2),
  ('مين صاحب أقوى لكمة في ون بانش مان؟', '["جينوس","سايتاما","بانغ","تاتسوماكي"]'::jsonb, 1),
  ('كام ضلع في الشكل السداسي؟', '["5","6","7","8"]'::jsonb, 1),
  ('مين بطل دراغون بول؟', '["فيجيتا","بيكولو","غوكو","غوهان"]'::jsonb, 2),
  ('أطول نهر في العالم؟', '["الأمازون","النيل","الدانوب","المسيسيبي"]'::jsonb, 1),
  ('مين صياد الوحوش في ديمون سلاير؟', '["زينيتسو","إينوسكي","تانجيرو","رينغوكو"]'::jsonb, 2),
  ('كام لاعب في فريق كرة القدم داخل الملعب؟', '["9","10","11","12"]'::jsonb, 2)
) as seed(question_ar, choices, correct_index)
where not exists (select 1 from public.daily_questions);

create table if not exists public.daily_answers (
  user_id uuid not null references public.profiles(id) on delete cascade,
  answer_date date not null,
  question_id bigint not null references public.daily_questions(id),
  choice_index int not null check (choice_index between 0 and 3),
  rewarded boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, answer_date)
);
alter table public.daily_answers enable row level security;
revoke all on public.daily_answers from anon, authenticated;

create table if not exists public.onboarding_claims (
  user_id uuid not null references public.profiles(id) on delete cascade,
  step text not null check (step in ('profile', 'game', 'daily')),
  created_at timestamptz not null default now(),
  primary key (user_id, step)
);
alter table public.onboarding_claims enable row level security;
revoke all on public.onboarding_claims from anon, authenticated;

create or replace function public._cairo_today() returns date
language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

create or replace function public._daily_question_for(p_date date)
returns public.daily_questions language sql stable security definer set search_path = public as $$
  select * from daily_questions
  order by id
  offset (extract(epoch from p_date)::bigint / 86400) % (select count(*) from daily_questions)
  limit 1;
$$;

create or replace function public.get_daily_question() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_today date := _cairo_today();
  v_q daily_questions%rowtype; v_y daily_questions%rowtype;
  v_my int; v_y_choice int; v_y_correct int; v_streak int := 0; v_day date;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  -- نقاط إجابات الأيام اللي فاتت الصح تتضاف أول ما يفتح، مرة واحدة بس.
  with claimed as (
    update daily_answers a set rewarded = true
    where a.user_id = v_uid and a.answer_date < v_today and not a.rewarded
    returning a.choice_index, a.question_id
  )
  update wallets w set balance = balance + 50 * sub.n, updated_at = now()
  from (
    select count(*) as n from claimed c
    join daily_questions q on q.id = c.question_id
    where c.choice_index = q.correct_index
  ) sub
  where w.user_id = v_uid and sub.n > 0;

  select * into v_q from _daily_question_for(v_today);
  select choice_index into v_my from daily_answers
  where user_id = v_uid and answer_date = v_today;
  select * into v_y from _daily_question_for(v_today - 1);
  select choice_index into v_y_choice from daily_answers
  where user_id = v_uid and answer_date = v_today - 1;

  v_day := v_today - 1;
  loop
    select a.choice_index, q.correct_index into v_y_choice, v_y_correct
    from daily_answers a join daily_questions q on q.id = a.question_id
    where a.user_id = v_uid and a.answer_date = v_day;
    exit when not found or v_y_choice <> v_y_correct;
    v_streak := v_streak + 1;
    v_day := v_day - 1;
    exit when v_streak > 365;
  end loop;

  return jsonb_build_object(
    'date', v_today, 'question', v_q.question_ar, 'choices', v_q.choices,
    'my_choice', v_my, 'streak', v_streak,
    'yesterday', coalesce((
      select jsonb_build_object('question', q.question_ar,
        'correct_index', q.correct_index, 'my_choice', a.choice_index)
      from daily_answers a join daily_questions q on q.id = a.question_id
      where a.user_id = v_uid and a.answer_date = v_today - 1
    ), jsonb_build_object('question', null, 'correct_index', null, 'my_choice', null))
  );
end $$;
grant execute on function public.get_daily_question() to authenticated;

create or replace function public.answer_daily_question(p_choice int) returns void
language plpgsql security definer set search_path = public as $$
declare v_today date := _cairo_today(); v_q daily_questions%rowtype;
begin
  if auth.uid() is null or not is_active_member() then raise exception 'forbidden'; end if;
  if p_choice is null or p_choice < 0 or p_choice > 3 then raise exception 'invalid_choice'; end if;
  select * into v_q from _daily_question_for(v_today);
  insert into daily_answers (user_id, answer_date, question_id, choice_index)
  values (auth.uid(), v_today, v_q.id, p_choice)
  on conflict (user_id, answer_date) do nothing;
  if not found then raise exception 'already_answered'; end if;
end $$;
grant execute on function public.answer_daily_question(int) to authenticated;

create or replace function public.add_daily_question(p_question text, p_choices jsonb, p_correct int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin_user(auth.uid()) then raise exception 'forbidden'; end if;
  if char_length(trim(coalesce(p_question, ''))) < 5
     or jsonb_typeof(coalesce(p_choices, 'null'::jsonb)) <> 'array'
     or jsonb_array_length(p_choices) <> 4
     or exists (select 1 from jsonb_array_elements_text(p_choices) c
                where char_length(trim(c)) = 0)
     or p_correct is null or p_correct < 0 or p_correct > 3 then
    raise exception 'invalid_question';
  end if;
  insert into daily_questions (question_ar, choices, correct_index, created_by)
  values (trim(p_question), p_choices, p_correct, auth.uid());
end $$;
grant execute on function public.add_daily_question(text, jsonb, int) to authenticated;

create or replace function public.onboarding_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_profile boolean; v_game boolean; v_daily boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select coalesce(avatar_url, '') <> '' and coalesce(bio, '') <> '' into v_profile
  from profiles where id = v_uid;
  v_game := exists (select 1 from game_results where user_id = v_uid);
  v_daily := exists (select 1 from daily_answers where user_id = v_uid);
  return jsonb_build_object(
    'profile', coalesce(v_profile, false), 'game', v_game, 'daily', v_daily,
    'claimed', coalesce((select jsonb_agg(step) from onboarding_claims where user_id = v_uid), '[]'::jsonb)
  );
end $$;
grant execute on function public.onboarding_status() to authenticated;

create or replace function public.claim_onboarding_step(p_step text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_done boolean; v_balance bigint;
begin
  if v_uid is null or not is_active_member() then raise exception 'forbidden'; end if;
  v_done := case p_step
    when 'profile' then exists (
      select 1 from profiles where id = v_uid
        and coalesce(avatar_url, '') <> '' and coalesce(bio, '') <> '')
    when 'game' then exists (select 1 from game_results where user_id = v_uid)
    when 'daily' then exists (select 1 from daily_answers where user_id = v_uid)
    else false end;
  if not v_done then raise exception 'step_not_done'; end if;
  insert into onboarding_claims (user_id, step) values (v_uid, p_step)
  on conflict do nothing;
  if not found then raise exception 'already_claimed'; end if;
  insert into wallets (user_id, balance) values (v_uid, 0)
  on conflict (user_id) do nothing;
  update wallets set balance = balance + 100, updated_at = now()
  where user_id = v_uid returning balance into v_balance;
  insert into transactions (to_user, amount, kind, note, created_by)
  values (v_uid, 100, 'adjustment', 'onboarding:' || p_step, v_uid);
  return v_balance;
end $$;
grant execute on function public.claim_onboarding_step(text) to authenticated;

-- إشعار البلاغ يوصل للمبلَّغ عنه بالعدد والسبب، من غير اسم اللي بلّغ.
create or replace function public.submit_report(p_reported uuid, p_category text, p_description text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_active_member() then raise exception 'account_restricted'; end if;
  if not is_admin_user(auth.uid()) then raise exception 'forbidden'; end if;
  if p_reported is not null and p_reported = auth.uid() then
    raise exception 'cannot_report_self';
  end if;
  if p_reported is not null and exists (
    select 1 from reports
    where reporter_id = auth.uid() and reported_user_id = p_reported
      and status in ('new', 'under_review', 'accepted')
  ) then
    raise exception 'already_reported';
  end if;
  insert into reports (reporter_id, reported_user_id, category, description)
  values (auth.uid(), p_reported, p_category, trim(p_description));
  if p_reported is not null then
    perform push_notification(p_reported, 'report_recorded',
      jsonb_build_object('count', report_count(p_reported), 'category', p_category));
  end if;
end $$;
grant execute on function public.submit_report(uuid, text, text) to authenticated;
