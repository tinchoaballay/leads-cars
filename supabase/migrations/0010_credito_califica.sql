-- Nuevo valor de crédito: "califica" (sin precisar financiera o propio). Se ejecuta UNA sola vez, después de 0009.
begin;

alter table public.leads drop constraint leads_credito_check;
alter table public.leads add constraint leads_credito_check
  check (credito in ('noneeds', 'porevaluar', 'califica', 'financiera', 'propio', 'no'));

commit;
