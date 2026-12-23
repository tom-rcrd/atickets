# aTickets

Notes de frais pour un déclarant et ses gestionnaires (employeur), en Belgique.
Application web installable : le déclarant scanne sur téléphone ou gère sur ordinateur ; le gestionnaire valide et rembourse.

- Pas d'abonnement, pas de statistiques ni de suivi. Seule permission demandée : l'appareil photo.
- Connexion par e-mail et mot de passe (compte créé une fois, adresse confirmée par e-mail). Lien e-mail en secours pour un mot de passe oublié ; mot de passe et déconnexion dans « Mon compte » (`/compte`).
- Seules les adresses autorisées peuvent créer un compte. Déclarant : adresses de `EMAILS_AUTORISES`. Gestionnaires : adresses invitées dans Réglages.
- Supabase : laisser *Authentication > Sign In / Providers > Email* activé avec *Confirm email* coché (empêche de réserver l'adresse d'un gestionnaire invité avant lui).

## Rôles

| | Déclarant | Gestionnaire |
|---|---|---|
| Espace | `/` (Tickets, Projets, Scanner, Notes, Réglages) | `/gestion` |
| Voit | tous ses tickets, projets, notes | uniquement les notes qui lui sont **soumises** |
| Fait | scanne, classe (Projet › Poste › Détail), regroupe en note, soumet | accepte / refuse chaque ticket (motif), valide, renvoie pour correction, marque remboursée |

## Employeurs (profils)

Le déclarant peut travailler pour plusieurs employeurs. Chaque employeur est un profil avec ses propres tickets, projets,
notes de frais et gestionnaires ; le catalogue Poste › Détail est commun. Le profil actif s'affiche « pour <employeur> »
sous le nom de l'app et se change en un clic ; il est mémorisé sur l'appareil (cookie). Les employeurs se gèrent dans
Réglages. Un ticket hors note peut être déplacé vers un autre employeur depuis sa fiche. La base refuse de mélanger les
employeurs (projet, note, gestionnaire et tickets doivent appartenir au même).

Une note soumise est figée : ses tickets ne sont plus modifiables, et le gestionnaire ne modifie jamais un montant.
Ces règles sont appliquées dans la base (RLS, déclencheurs, fonctions `soumettre_note`, `decider_ticket`…), pas seulement à l'écran.
Chaque action est inscrite dans l'historique de la note.

## Mise en place

1. **Supabase** : exécuter dans l'ordre, dans *SQL Editor* :
   [`supabase/001_schema.sql`](supabase/001_schema.sql) puis [`supabase/002_notes_de_frais.sql`](supabase/002_notes_de_frais.sql).
   *Authentication > URL Configuration* : *Site URL* = l'adresse du site, *Redirect URLs* += `https://<domaine>/auth/callback`.
2. **Variables** : copier `.env.example` en `.env.local` et remplir (clés Supabase, clé Anthropic, e-mail du déclarant, plafond mensuel).
3. **Local** : `npm install`, puis `npm run dev`.
4. **Vercel** : importer le dossier `app/`, renseigner les mêmes variables, déployer.

## Lecture des tickets

`src/lib/lecture-ticket.ts` envoie la photo à Claude (`claude-opus-5-6`) avec le catalogue Poste › Détail ;
il renvoie commerçant, date, total, TVA par taux (21/12/6/0 %), paiement, détail du catalogue le plus proche et articles.
Plafond mensuel : `LECTURES_IA_MAX_PAR_MOIS` (au-delà, saisie manuelle).
