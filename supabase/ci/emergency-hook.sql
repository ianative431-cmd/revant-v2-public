-- Reviewed, separate installation after checking for existing platform hooks.
-- Never replace another pre-request policy silently.
begin;
do $$
begin
  if exists (
    select 1 from pg_db_role_setting s, unnest(s.setconfig) setting
    where s.setrole in (0, 'authenticator'::regrole::oid)
      and split_part(setting,'=',1) = 'pgrst.db_pre_request'
      and split_part(setting,'=',2) not in ('','revant_security.guard','revant_security.check_lock')
  ) then
    raise exception 'Existing pre-request policy: review composition before installation';
  end if;
end $$;
alter role authenticator set pgrst.db_pre_request = 'revant_security.guard';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
commit;
