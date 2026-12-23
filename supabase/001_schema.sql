-- aTickets : schéma Supabase. À exécuter une fois dans Supabase > SQL Editor.

create table public.dossiers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nom text not null check (char_length(nom) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  dossier_id uuid references public.dossiers on delete set null,
  statut text not null default 'a_verifier' check (statut in ('a_verifier', 'valide')),
  commercant text,
  date_achat date,
  total_ttc numeric(12, 2),
  total_tva numeric(12, 2),
  devise text not null default 'EUR',
  moyen_paiement text,
  categorie text not null default 'autre',
  lignes jsonb not null default '[]'::jsonb,
  notes text,
  remarques_lecture text,
  image_path text,
  created_at timestamptz not null default now()
);
create index tickets_user_date on public.tickets (user_id, date_achat desc);
create index tickets_dossier on public.tickets (dossier_id);

-- Liens de consultation pour les clients (lecture seule, révocables).
create table public.liens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  dossier_id uuid not null references public.dossiers on delete cascade,
  token text not null unique,
  libelle text,
  expire_le timestamptz,
  revoque_le timestamptz,
  created_at timestamptz not null default now()
);

alter table public.dossiers enable row level security;
alter table public.tickets enable row level security;
alter table public.liens enable row level security;

-- Chaque utilisateur ne voit et ne modifie que ses propres lignes.
-- La page publique /l/<token> passe par la clé service côté serveur uniquement.
create policy "proprietaire" on public.dossiers for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "proprietaire" on public.tickets for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "proprietaire" on public.liens for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Photos : bucket privé, un dossier par utilisateur (<user_id>/<fichier>).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tickets', 'tickets', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "photos proprietaire" on storage.objects for all to authenticated
  using (bucket_id = 'tickets' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'tickets' and (storage.foldername(name))[1] = auth.uid()::text);
