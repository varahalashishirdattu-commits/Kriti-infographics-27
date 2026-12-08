create extension if not exists pgcrypto;

create table if not exists public.presentations (
 id uuid primary key default gen_random_uuid(),
 number int unique not null check(number between 1 and 30),
 title text not null,
 created_at timestamptz not null default now()
);
create table if not exists public.questions (
 id uuid primary key default gen_random_uuid(),
 presentation_id uuid not null references public.presentations(id) on delete cascade,
 position int not null check(position between 1 and 5),
 question_text text not null,
 options jsonb not null check(jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
 correct_option int not null check(correct_option between 0 and 3),
 unique(presentation_id,position)
);
create table if not exists public.event_state (
 id int primary key default 1 check(id=1),
 active_presentation_id uuid references public.presentations(id),
 is_accepting boolean not null default false,
 results_revealed boolean not null default false,
 updated_at timestamptz not null default now()
);
insert into public.event_state(id) values(1) on conflict do nothing;

create table if not exists public.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text,
 display_name text,
 created_at timestamptz not null default now()
);
create table if not exists public.submissions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 presentation_id uuid not null references public.presentations(id) on delete cascade,
 score int not null check(score between 0 and 5),
 submitted_at timestamptz not null default now(),
 unique(user_id,presentation_id)
);
create table if not exists public.submission_answers (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references public.submissions(id) on delete cascade,
 question_id uuid not null references public.questions(id) on delete cascade,
 selected_option int not null check(selected_option between 0 and 3),
 is_correct boolean not null,
 unique(submission_id,question_id)
);

alter table public.presentations enable row level security;
alter table public.questions enable row level security;
alter table public.event_state enable row level security;
alter table public.profiles enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_answers enable row level security;

-- Public-facing question view deliberately excludes correct_option.
create or replace view public.questions_public with (security_invoker=true) as
 select id,presentation_id,position,question_text,options from public.questions;
grant select on public.questions_public to authenticated;

-- Admin allowlist is checked inside Postgres, not trusted from browser state.
create table if not exists public.admin_users (
 email text primary key,
 created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;

-- Authenticated users can see presentation names and public event status.
create policy "presentations readable" on public.presentations for select to authenticated using(true);
create policy "event state readable" on public.event_state for select to authenticated using(true);
-- Question text/options are visible only while the corresponding presentation is active.
create policy "active questions readable" on public.questions for select to authenticated
using(exists(select 1 from public.event_state e where e.id=1 and e.is_accepting=true and e.active_presentation_id=questions.presentation_id));
-- A delegate can read/update only their own profile.
create policy "profile own read" on public.profiles for select to authenticated using(user_id=auth.uid());
create policy "profile own insert" on public.profiles for insert to authenticated with check(user_id=auth.uid());
create policy "profile own update" on public.profiles for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
-- Delegates can see only their own submission status, never correct answer keys.
create policy "own submissions read" on public.submissions for select to authenticated using(user_id=auth.uid());
-- Deliberately no delegate SELECT policy on submission_answers: correct/incorrect flags
-- must not be readable by participants after submission.

create or replace function public.is_kriti_admin()
returns boolean language sql stable security definer set search_path=public
as $$
 select exists(
   select 1 from public.admin_users a
   where lower(a.email)=lower(coalesce(auth.jwt()->>'email',''))
 );
$$;

create policy "admin presentation writes" on public.presentations for all to authenticated
using(public.is_kriti_admin()) with check(public.is_kriti_admin());
create policy "admin question writes" on public.questions for all to authenticated
using(public.is_kriti_admin()) with check(public.is_kriti_admin());
create policy "admin event state writes" on public.event_state for update to authenticated
using(public.is_kriti_admin()) with check(public.is_kriti_admin());

-- Atomic scoring: the client sends question IDs + selected option indices only.
-- Correct answers are read and scored inside this security-definer function.
create or replace function public.submit_presentation_answers(p_presentation_id uuid,p_answers jsonb)
returns jsonb language plpgsql security definer set search_path=public
as $$
declare
 uid uuid := auth.uid();
 q_count int;
 score_value int;
 sub_id uuid;
 answer jsonb;
 q record;
begin
 if uid is null then raise exception 'Please sign in first.'; end if;
 if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) <> 5 then
   raise exception 'Exactly five answers are required.';
 end if;
 if not exists(select 1 from public.event_state where id=1 and is_accepting=true and active_presentation_id=p_presentation_id) then
   raise exception 'This presentation is not currently accepting answers.';
 end if;
 select count(*) into q_count from public.questions where presentation_id=p_presentation_id;
 if q_count <> 5 then raise exception 'This presentation is not ready yet.'; end if;
 if exists(select 1 from public.submissions where user_id=uid and presentation_id=p_presentation_id) then
   raise exception 'You have already submitted this presentation.';
 end if;
 if (select count(distinct value->>'question_id') from jsonb_array_elements(p_answers)) <> 5 then
   raise exception 'Duplicate or missing question IDs.';
 end if;
 for answer in select * from jsonb_array_elements(p_answers) loop
   if not exists(select 1 from public.questions where id=(answer->>'question_id')::uuid and presentation_id=p_presentation_id) then
     raise exception 'An invalid question was submitted.';
   end if;
   if coalesce((answer->>'selected_option')::int,-1) not between 0 and 3 then
     raise exception 'Invalid answer option.';
   end if;
 end loop;
 select count(*) into score_value
 from public.questions q
 join jsonb_array_elements(p_answers) a on q.id=(a->>'question_id')::uuid
 where q.presentation_id=p_presentation_id and q.correct_option=(a->>'selected_option')::int;
 insert into public.submissions(user_id,presentation_id,score)
 values(uid,p_presentation_id,score_value) returning id into sub_id;
 insert into public.submission_answers(submission_id,question_id,selected_option,is_correct)
 select sub_id,(a->>'question_id')::uuid,(a->>'selected_option')::int,
        q.correct_option=(a->>'selected_option')::int
 from jsonb_array_elements(p_answers) a
 join public.questions q on q.id=(a->>'question_id')::uuid;
 insert into public.profiles(user_id,email,display_name)
 values(uid,auth.jwt()->>'email',coalesce(auth.jwt()->'user_metadata'->>'full_name',auth.jwt()->'user_metadata'->>'name','Delegate'))
 on conflict(user_id) do update set email=excluded.email,display_name=excluded.display_name;
 return jsonb_build_object('submission_id',sub_id,'score',score_value);
end; $$;
revoke all on function public.submit_presentation_answers(uuid,jsonb) from public;
grant execute on function public.submit_presentation_answers(uuid,jsonb) to authenticated;

-- Admin-only result function. Returns presenter correct-answer totals and per-delegate totals.

create or replace function public.get_admin_results()
returns jsonb language plpgsql security definer set search_path=public
as $$
declare result jsonb;
begin
 if not public.is_kriti_admin() then raise exception 'Not authorised.'; end if;
 select jsonb_build_object(
   'presentations',
   (select coalesce(jsonb_agg(jsonb_build_object(
      'presentation_id',p.id,'number',p.number,'title',p.title,
      'correct_total',coalesce(x.total,0)
    ) order by p.number),'[]'::jsonb)
    from public.presentations p
    left join lateral (
      select sum(s.score)::int as total from public.submissions s
      where s.presentation_id=p.id
    ) x on true),
   'delegates',
   (select coalesce(jsonb_agg(jsonb_build_object(
      'user_id',d.user_id,'display_name',d.display_name,'score',d.score
    ) order by d.score desc,d.display_name),'[]'::jsonb)
    from (
      select s.user_id,coalesce(pr.display_name,'Delegate') display_name,sum(s.score)::int score
      from public.submissions s left join public.profiles pr on pr.user_id=s.user_id
      group by s.user_id,pr.display_name
    ) d)
 ) into result;
 return result;
end; $$;
grant execute on function public.get_admin_results() to authenticated;

create or replace function public.get_public_results()
returns jsonb language plpgsql security definer set search_path=public
as $$
declare out jsonb;
begin
 if not exists(select 1 from public.event_state where id=1 and results_revealed=true) then
   raise exception 'Results are not published.';
 end if;
 select jsonb_build_object(
 'presenters',(select jsonb_agg(jsonb_build_object('presentation_id',p.id,'number',p.number,'title',p.title,'correct_total',coalesce(x.total,0)) order by coalesce(x.total,0) desc,p.number)
   from public.presentations p left join lateral(select sum(score)::int total from public.submissions where presentation_id=p.id)x on true),
 'delegates',(select jsonb_agg(jsonb_build_object('user_id',d.user_id,'display_name',d.display_name,'score',d.score) order by d.score desc,d.display_name)
   from (select s.user_id,coalesce(pr.display_name,'Delegate') display_name,sum(s.score)::int score
         from public.submissions s left join public.profiles pr on pr.user_id=s.user_id group by s.user_id,pr.display_name)d)
 ) into out;
 return out;
end; $$;
grant execute on function public.get_public_results() to anon,authenticated;

-- Seed the 30 presentation slots. Replace titles before the event.
insert into public.presentations(number,title)
select n,'Presentation '||lpad(n::text,2,'0') from generate_series(1,30)n
on conflict(number) do nothing;
