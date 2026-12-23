-- aTickets v2 : employeurs (profils), projets, catalogue Poste > Détail, notes de frais, rôle gestionnaire.
-- À exécuter une fois dans Supabase > SQL Editor, après 001_schema.sql.

begin;

-- 1. Les dossiers deviennent des projets ; le lien public est remplacé par le compte gestionnaire.
alter table public.dossiers rename to projets;
alter table public.projets add column archive boolean not null default false;
alter table public.tickets rename column dossier_id to projet_id;
alter index public.tickets_dossier rename to tickets_projet;
drop table public.liens;

-- 1b. Employeurs : un profil par employeur ; projets, tickets, notes et gestionnaires lui appartiennent.
create table public.employeurs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nom text not null check (char_length(trim(nom)) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index employeurs_nom on public.employeurs (user_id, lower(nom));
-- Données existantes : un premier employeur par utilisateur, à renommer dans Réglages.
insert into public.employeurs (user_id, nom)
  select distinct user_id, 'Mon employeur'
  from (select user_id from public.projets union select user_id from public.tickets) u;
alter table public.projets add column employeur_id uuid references public.employeurs on delete restrict;
update public.projets p set employeur_id = e.id from public.employeurs e where e.user_id = p.user_id;
alter table public.projets alter column employeur_id set not null;
create index projets_employeur on public.projets (employeur_id);

-- 2. Catalogue commun : Poste > Détail.
create table public.postes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nom text not null check (char_length(nom) between 1 and 80),
  ordre int not null default 0,
  unique (user_id, nom)
);

create table public.details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  poste_id uuid not null references public.postes on delete cascade,
  nom text not null check (char_length(nom) between 1 and 80),
  ordre int not null default 0,
  unique (poste_id, nom)
);

-- 3. Gestionnaires invités par le déclarant (user_id rempli à leur première connexion).
create table public.gestionnaires (
  id uuid primary key default gen_random_uuid(),
  declarant_id uuid not null default auth.uid() references auth.users on delete cascade,
  employeur_id uuid not null references public.employeurs on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  nom text,
  user_id uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create unique index gestionnaires_employeur_email on public.gestionnaires (employeur_id, lower(email));
create index gestionnaires_email on public.gestionnaires (lower(email));
create index gestionnaires_user on public.gestionnaires (user_id);

-- 4. Notes de frais.
create table public.notes_frais (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  employeur_id uuid not null references public.employeurs on delete restrict,
  titre text not null check (char_length(titre) between 1 and 120),
  gestionnaire_id uuid references public.gestionnaires on delete restrict,
  statut text not null default 'brouillon'
    check (statut in ('brouillon', 'soumise', 'traitee', 'remboursee')),
  commentaire text,
  commentaire_gestion text,
  soumise_le timestamptz,
  traitee_le timestamptz,
  remboursee_le date,
  montant_rembourse numeric(12, 2),
  created_at timestamptz not null default now()
);
create index notes_frais_user on public.notes_frais (user_id, created_at desc);
create index notes_frais_gestionnaire on public.notes_frais (gestionnaire_id);
create index notes_frais_employeur on public.notes_frais (employeur_id, created_at desc);

-- 5. Tickets : classement, note, TVA par taux, décision du gestionnaire.
alter table public.tickets
  drop column categorie,
  add column poste_id uuid references public.postes on delete set null,
  add column detail_id uuid references public.details on delete set null,
  add column note_id uuid references public.notes_frais on delete set null,
  add column motif text,
  add column tva_par_taux jsonb not null default '[]'::jsonb,
  add column decision text not null default 'en_attente'
    check (decision in ('en_attente', 'acceptee', 'refusee')),
  add column decision_motif text,
  add column employeur_id uuid references public.employeurs on delete restrict;
update public.tickets t set employeur_id = e.id from public.employeurs e where e.user_id = t.user_id;
alter table public.tickets alter column employeur_id set not null;
create index tickets_note on public.tickets (note_id);
create index tickets_employeur on public.tickets (employeur_id, date_achat desc);

-- 6. Historique des actions sur une note.
create table public.historique (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes_frais on delete cascade,
  acteur_id uuid references auth.users on delete set null,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index historique_note on public.historique (note_id, created_at);

-- 7. Fonctions d'accès (security definer : évitent la récursion des règles RLS).
create function public.gere_note(p_note uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notes_frais nf
    join public.gestionnaires g on g.id = nf.gestionnaire_id
    where nf.id = p_note and nf.statut <> 'brouillon' and g.user_id = auth.uid()
  );
$$;

create function public.gere_declarant(p_declarant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.gestionnaires g
    where g.declarant_id = p_declarant and g.user_id = auth.uid()
  );
$$;

create function public.gere_employeur(p_employeur uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.gestionnaires g
    where g.employeur_id = p_employeur and g.user_id = auth.uid()
  );
$$;

-- 8. Règles d'accès.
alter table public.employeurs enable row level security;
alter table public.postes enable row level security;
alter table public.details enable row level security;
alter table public.gestionnaires enable row level security;
alter table public.notes_frais enable row level security;
alter table public.historique enable row level security;

create policy "proprietaire" on public.employeurs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "gestionnaire lit" on public.employeurs for select using (public.gere_employeur(id));

create policy "proprietaire" on public.postes for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "gestionnaire lit" on public.postes for select using (public.gere_declarant(user_id));

create policy "proprietaire" on public.details for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "gestionnaire lit" on public.details for select using (public.gere_declarant(user_id));

create policy "gestionnaire lit" on public.projets for select using (public.gere_employeur(employeur_id));

create policy "declarant" on public.gestionnaires for all
  using (declarant_id = auth.uid()) with check (declarant_id = auth.uid());
-- Le compte lié (user_id) est rempli par le serveur à la connexion, jamais par le déclarant ;
-- l'adresse ne change pas après coup (on supprime et réinvite).
revoke insert, update on public.gestionnaires from anon, authenticated;
grant insert (email, nom, employeur_id) on public.gestionnaires to authenticated;
grant update (nom) on public.gestionnaires to authenticated;
create policy "soi-meme" on public.gestionnaires for select using (user_id = auth.uid());

create policy "declarant lit" on public.notes_frais for select using (user_id = auth.uid());
create policy "declarant cree" on public.notes_frais for insert
  with check (user_id = auth.uid() and statut = 'brouillon');
create policy "declarant modifie" on public.notes_frais for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "declarant supprime brouillon" on public.notes_frais for delete
  using (user_id = auth.uid() and statut = 'brouillon');
create policy "gestionnaire lit" on public.notes_frais for select using (public.gere_note(id));

create policy "gestionnaire lit" on public.tickets for select
  using (note_id is not null and public.gere_note(note_id));

create policy "lecture" on public.historique for select using (
  public.gere_note(note_id)
  or exists (select 1 from public.notes_frais nf where nf.id = note_id and nf.user_id = auth.uid())
);

-- 9. Verrous : une note soumise est figée ; les statuts et décisions ne changent que par les fonctions ci-dessous.
create function public.transition_autorisee() returns boolean
language sql stable as $$ select coalesce(current_setting('atickets.transition', true), '') = 'on' $$;

-- Un employeur référencé appartient au même utilisateur ; un projet ou une note ne change pas d'employeur.
create function public.verifier_employeur() returns trigger
language plpgsql set search_path = '' as $$
declare
  proprietaire uuid;
  attendu uuid := coalesce(to_jsonb(new)->>'declarant_id', to_jsonb(new)->>'user_id')::uuid;
begin
  if tg_op = 'UPDATE' and new.employeur_id is distinct from old.employeur_id
     and tg_table_name in ('projets', 'notes_frais', 'gestionnaires') then
    raise exception 'Employeur non modifiable';
  end if;
  select user_id into proprietaire from public.employeurs where id = new.employeur_id;
  if proprietaire is null or proprietaire <> attendu then
    raise exception 'Employeur inconnu';
  end if;
  return new;
end $$;
create trigger verifier_employeur before insert or update of employeur_id on public.projets
  for each row execute function public.verifier_employeur();
create trigger verifier_employeur before insert or update of employeur_id on public.gestionnaires
  for each row execute function public.verifier_employeur();
create trigger verifier_employeur before insert or update of employeur_id on public.notes_frais
  for each row execute function public.verifier_employeur();
create trigger verifier_employeur before insert or update of employeur_id on public.tickets
  for each row execute function public.verifier_employeur();

create function public.verrou_note() returns trigger
language plpgsql set search_path = '' as $$
begin
  if public.transition_autorisee() then return new; end if;
  if new.gestionnaire_id is not null and not exists (
    select 1 from public.gestionnaires g
    where g.id = new.gestionnaire_id and g.declarant_id = new.user_id and g.employeur_id = new.employeur_id
  ) then
    raise exception 'Gestionnaire inconnu';
  end if;
  if tg_op = 'INSERT' then
    if new.statut <> 'brouillon' or new.soumise_le is not null or new.traitee_le is not null
       or new.remboursee_le is not null or new.montant_rembourse is not null
       or new.commentaire_gestion is not null then
      raise exception 'Une nouvelle note commence en brouillon';
    end if;
    return new;
  end if;
  if new.user_id <> old.user_id
     or new.statut is distinct from old.statut
     or new.soumise_le is distinct from old.soumise_le
     or new.traitee_le is distinct from old.traitee_le
     or new.remboursee_le is distinct from old.remboursee_le
     or new.montant_rembourse is distinct from old.montant_rembourse
     or new.commentaire_gestion is distinct from old.commentaire_gestion then
    raise exception 'Statut modifiable uniquement par les actions prévues';
  end if;
  if old.statut <> 'brouillon' then
    raise exception 'Note de frais soumise : modification impossible';
  end if;
  return new;
end $$;
create trigger verrou_note before insert or update on public.notes_frais
  for each row execute function public.verrou_note();

create function public.verrou_ticket() returns trigger
language plpgsql set search_path = '' as $$
declare
  statut_ancien text;
  statut_nouveau text;
begin
  if public.transition_autorisee() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op in ('UPDATE', 'DELETE') and old.note_id is not null then
    select statut into statut_ancien from public.notes_frais where id = old.note_id;
    if statut_ancien <> 'brouillon' then
      raise exception 'Ticket dans une note de frais soumise : modification impossible';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.note_id is not null then
    select statut into statut_nouveau from public.notes_frais
      where id = new.note_id and user_id = new.user_id and employeur_id = new.employeur_id;
    if statut_nouveau is null then raise exception 'Note de frais inconnue pour cet employeur'; end if;
    if statut_nouveau <> 'brouillon' then
      raise exception 'Impossible d''ajouter un ticket à une note soumise';
    end if;
  end if;
  if new.projet_id is not null and not exists (
    select 1 from public.projets where id = new.projet_id and employeur_id = new.employeur_id
  ) then
    raise exception 'Projet inconnu pour cet employeur';
  end if;
  if tg_op = 'UPDATE' and (new.decision is distinct from old.decision
                           or new.decision_motif is distinct from old.decision_motif) then
    raise exception 'La décision appartient au gestionnaire';
  end if;
  if tg_op = 'INSERT' and new.decision <> 'en_attente' then
    raise exception 'La décision appartient au gestionnaire';
  end if;
  return new;
end $$;
create trigger verrou_ticket before insert or update or delete on public.tickets
  for each row execute function public.verrou_ticket();

-- 10. Actions (seul moyen de changer un statut ou une décision).
create function public.journaliser(p_note uuid, p_action text, p_detail text) returns void
language sql security definer set search_path = '' as $$
  insert into public.historique (note_id, acteur_id, action, detail) values (p_note, auth.uid(), p_action, p_detail);
$$;

create function public.soumettre_note(p_note uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n public.notes_frais;
begin
  select * into n from public.notes_frais where id = p_note and user_id = auth.uid() for update;
  if n.id is null then raise exception 'Note introuvable'; end if;
  if n.statut <> 'brouillon' then raise exception 'Note déjà soumise'; end if;
  if n.gestionnaire_id is null then raise exception 'Choisis un gestionnaire'; end if;
  if not exists (select 1 from public.tickets where note_id = p_note) then
    raise exception 'La note ne contient aucun ticket';
  end if;
  perform set_config('atickets.transition', 'on', true);
  update public.tickets set decision = 'en_attente', decision_motif = null where note_id = p_note;
  update public.notes_frais set statut = 'soumise', soumise_le = now(), traitee_le = null,
    commentaire_gestion = null where id = p_note;
  perform public.journaliser(p_note, 'soumise', null);
end $$;

create function public.rappeler_note(p_note uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n public.notes_frais;
begin
  select * into n from public.notes_frais where id = p_note and user_id = auth.uid() for update;
  if n.id is null or n.statut <> 'soumise' then raise exception 'Rappel impossible'; end if;
  if exists (select 1 from public.tickets where note_id = p_note and decision <> 'en_attente') then
    raise exception 'Le gestionnaire a déjà commencé à traiter cette note';
  end if;
  perform set_config('atickets.transition', 'on', true);
  update public.notes_frais set statut = 'brouillon', soumise_le = null where id = p_note;
  perform public.journaliser(p_note, 'rappelee', null);
end $$;

create function public.decider_ticket(p_ticket uuid, p_decision text, p_motif text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tickets;
begin
  if p_decision not in ('en_attente', 'acceptee', 'refusee') then raise exception 'Décision invalide'; end if;
  select * into t from public.tickets where id = p_ticket;
  if t.id is null or not public.gere_note(t.note_id) then raise exception 'Ticket introuvable'; end if;
  if (select statut from public.notes_frais where id = t.note_id) <> 'soumise' then
    raise exception 'Note déjà traitée';
  end if;
  if p_decision = 'refusee' and coalesce(trim(p_motif), '') = '' then
    raise exception 'Indique le motif du refus';
  end if;
  perform set_config('atickets.transition', 'on', true);
  update public.tickets set decision = p_decision,
    decision_motif = nullif(trim(left(p_motif, 500)), '') where id = p_ticket;
  perform public.journaliser(t.note_id, 'ticket_' || p_decision,
    coalesce(t.commercant, 'ticket') || coalesce(' : ' || nullif(trim(p_motif), ''), ''));
end $$;

create function public.traiter_note(p_note uuid, p_commentaire text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.gere_note(p_note) or (select statut from public.notes_frais where id = p_note) <> 'soumise' then
    raise exception 'Action impossible';
  end if;
  if exists (select 1 from public.tickets where note_id = p_note and decision = 'en_attente') then
    raise exception 'Décide d''abord de chaque ticket';
  end if;
  perform set_config('atickets.transition', 'on', true);
  update public.notes_frais set statut = 'traitee', traitee_le = now(),
    commentaire_gestion = nullif(trim(left(p_commentaire, 2000)), '') where id = p_note;
  perform public.journaliser(p_note, 'traitee', nullif(trim(p_commentaire), ''));
end $$;

create function public.renvoyer_note(p_note uuid, p_commentaire text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.gere_note(p_note)
     or (select statut from public.notes_frais where id = p_note) not in ('soumise', 'traitee') then
    raise exception 'Action impossible';
  end if;
  if coalesce(trim(p_commentaire), '') = '' then raise exception 'Explique ce qui doit être corrigé'; end if;
  perform set_config('atickets.transition', 'on', true);
  update public.notes_frais set statut = 'brouillon', soumise_le = null, traitee_le = null,
    commentaire_gestion = trim(left(p_commentaire, 2000)) where id = p_note;
  update public.tickets set decision = 'en_attente', decision_motif = null where note_id = p_note;
  perform public.journaliser(p_note, 'renvoyee', trim(p_commentaire));
end $$;

create function public.rembourser_note(p_note uuid, p_montant numeric, p_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare n public.notes_frais;
begin
  select * into n from public.notes_frais where id = p_note for update;
  if n.id is null or n.statut <> 'traitee'
     or not (n.user_id = auth.uid() or public.gere_note(p_note)) then
    raise exception 'Action impossible';
  end if;
  if p_montant is null or p_montant < 0 then raise exception 'Montant invalide'; end if;
  perform set_config('atickets.transition', 'on', true);
  update public.notes_frais set statut = 'remboursee', montant_rembourse = p_montant,
    remboursee_le = coalesce(p_date, current_date) where id = p_note;
  perform public.journaliser(p_note, 'remboursee', p_montant::text);
end $$;

revoke execute on function public.journaliser(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.soumettre_note(uuid), public.rappeler_note(uuid),
  public.decider_ticket(uuid, text, text), public.traiter_note(uuid, text),
  public.renvoyer_note(uuid, text), public.rembourser_note(uuid, numeric, date) from public, anon;
grant execute on function public.soumettre_note(uuid), public.rappeler_note(uuid),
  public.decider_ticket(uuid, text, text), public.traiter_note(uuid, text),
  public.renvoyer_note(uuid, text), public.rembourser_note(uuid, numeric, date) to authenticated;

commit;
