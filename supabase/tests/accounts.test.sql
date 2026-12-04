begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(5);

select ok(has_function_privilege('authenticated', 'public.get_account()', 'EXECUTE'), 'Members can check account context');
select ok(not has_function_privilege('anon', 'public.get_account()', 'EXECUTE'), 'Anonymous users cannot check account context');
select ok(not has_table_privilege('authenticated', 'private.user_roles', 'INSERT'), 'Members cannot assign roles directly');
select ok(not has_table_privilege('authenticated', 'public.profiles', 'UPDATE'), 'Profile updates go through the scoped function');
select ok(not has_table_privilege('authenticated', 'private.audit_logs', 'INSERT'), 'Members cannot forge audit events');

select * from finish();
rollback;
