-- =====================================================================
-- DTM | 005_first_admin.sql
-- The FIRST account that signs up is made an admin automatically (see handle_new_user in 001).
-- To promote another person (or fix the role of an existing account), run this with their e-mail:
-- =====================================================================
-- update public.profiles set role = 'admin' where email = 'name@example.com';

-- Optional: if accounts were created BEFORE running 001, create their profiles now
-- (the earliest account becomes admin):
insert into public.profiles (id, email, full_name, role)
select u.id, u.email, split_part(u.email, '@', 1),
       case when row_number() over (order by u.created_at) = 1
             and not exists (select 1 from public.profiles where role = 'admin') then 'admin' else 'viewer' end
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
