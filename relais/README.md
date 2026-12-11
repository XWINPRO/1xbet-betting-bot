# Relais — commerce et livraison en temps réel

Plateforme SaaS pour les commerçants au Cameroun et en Afrique francophone : boutique en ligne,
commandes WhatsApp, gestion de **leurs propres livreurs** et suivi des livraisons, en français et
en anglais.

- **Commerçants** : seuls à créer un compte (`/signup`) et une boutique. Catalogue, page publique,
  commandes (boutique, WhatsApp, téléphone), clients, équipe, statistiques, et **parrainage de
  leurs livreurs** par lien d'invitation.
- **Livreurs** : pas d'inscription libre. Un livreur n'accède à l'application (`/courier`) qu'après
  l'invitation d'une boutique : disponibilité, missions, navigation Google Maps/Waze, GPS, preuve
  photo, encaissement, historique.
- **Abonnements** : un plan par boutique (gratuit, 2 500, 7 500 ou 25 000 FCFA/mois) qui fixe le
  nombre de livreurs, d'employés et le niveau de suivi. Paiement mobile money vérifié par l'admin.
- **Administration** : `/admin` — vue globale (abonnés, revenu mensuel), abonnements, plans,
  comptes, boutiques, livreurs, paiements, réclamations, paramètres, journal d'activité.

La plateforme **ne fournit pas de livreurs** : il n'y a ni livraison ponctuelle sans compte, ni
réseau de livreurs indépendants, ni attribution par la plateforme.

---

## Sommaire

1. [Stack technique](#stack-technique)
2. [Démarrage local](#démarrage-local)
3. [Configuration Supabase à faire](#configuration-supabase-à-faire)
4. [Déploiement (Vercel)](#déploiement-vercel)
5. [Architecture du code](#architecture-du-code)
6. [Base de données](#base-de-données)
7. [Plans et abonnements](#plans-et-abonnements)
8. [Langues (FR / EN)](#langues-fr--en)
9. [Rôles et sécurité](#rôles-et-sécurité)
10. [Suivi GPS et temps réel](#suivi-gps-et-temps-réel)
11. [WhatsApp](#whatsapp)
12. [Paiements](#paiements)
13. [Cartographie](#cartographie)
14. [Limites connues et suites](#limites-connues-et-suites)

---

## Stack technique

| Domaine | Choix |
| --- | --- |
| Application | Next.js 16 (App Router, Server Components, Server Actions), TypeScript strict |
| Interface | Tailwind CSS 4, primitives accessibles Radix UI, icônes Lucide, police Geist |
| Données | Supabase : PostgreSQL, Auth, Realtime, Storage, pg_cron |
| Validation | Zod (client et serveur) + contrôles en base (contraintes, fonctions RPC) |
| Cartes | Leaflet + OpenStreetMap ; géocodage et routage optionnels (Nominatim / OSRM) |

`cacheComponents` est volontairement désactivé : toutes les pages dépendent de la session et
des droits RLS de l'utilisateur, le rendu dynamique par requête est le modèle adapté.

## Démarrage local

Prérequis : Node.js 20.9 ou plus récent.

```bash
cd relais
cp .env.example .env.local     # puis renseignez les valeurs
npm install
npm run dev                    # http://localhost:3000
```

Variables obligatoires (`.env.local`) :

| Variable | Rôle |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé publique (`sb_publishable_…`). Elle n'ouvre que ce que la RLS autorise. |
| `NEXT_PUBLIC_SITE_URL` | URL publique du site (liens de suivi, d'invitation, e-mails) |

Les autres variables (carte, géocodage, routage, WhatsApp Business) sont documentées dans
`.env.example`. **Aucune clé secrète n'est nécessaire** : l'application n'utilise jamais la clé
`service_role`.

Vérifications :

```bash
npx tsc --noEmit     # typage
npm run i18n:check   # textes sans traduction anglaise
npm run build        # build de production
```

## Configuration Supabase à faire

Le projet `relais-livraison` (région Paris) contient déjà toutes les migrations. Il reste à régler
dans le tableau de bord Supabase :

1. **Authentication → URL Configuration**
   - *Site URL* : l'URL de production (ex. `https://votre-domaine.com`).
   - *Redirect URLs* : ajoutez `https://votre-domaine.com/auth/callback` et `http://localhost:3000/auth/callback`.
2. **Authentication → Emails** : la confirmation d'e-mail est **activée**. Le service d'e-mail
   intégré de Supabase est très limité (quelques messages par heure, adresses refusées hors de
   l'équipe du projet) : sans SMTP, les inscriptions échouent ou n'arrivent pas. Configurez un
   SMTP (Brevo, Resend, Mailgun…) ; les identifiants sont à saisir par vous dans Supabase.
   Si la confirmation d'e-mail est désactivée, l'inscription ouvre directement la session.
3. **Premier administrateur** : créez votre compte via `/signup`, puis exécutez dans le SQL Editor :

   ```sql
   update public.profiles set is_platform_admin = true where email = 'votre@email.com';
   ```

   Les administrateurs suivants se nomment depuis `/admin/users`.
4. **Paiement des abonnements** : dans `/admin/settings`, renseignez le nom du bénéficiaire et vos
   numéros Orange Money et/ou MTN MoMo. Tant qu'aucun numéro n'est saisi, les commerçants voient
   « Paiement des abonnements bientôt disponible » et ne peuvent pas souscrire.
5. **Plans** : prix, limites et niveau de suivi se modifient dans `/admin/plans`.

## Déploiement (Vercel)

1. Importez le dépôt dans Vercel et définissez **Root Directory = `relais`**.
2. Ajoutez les variables d'environnement (au minimum les trois obligatoires ci-dessus).
3. Mettez à jour la *Site URL* et les *Redirect URLs* Supabase avec le domaine Vercel.

## Architecture du code

```
relais/
├── supabase/migrations/      Schéma, RLS, fonctions métier (source de vérité de la base)
└── src/
    ├── app/
    │   ├── (auth)/           Connexion, inscription, mot de passe
    │   ├── auth/             Retours des liens e-mail (PKCE, token_hash)
    │   ├── onboarding/       Création de boutique
    │   ├── dashboard/        Espace boutique (commandes, produits, clients, livraisons,
    │   │                     livreurs, équipe, abonnement `billing/`…)
    │   ├── courier/          Application livreur (mobile), accueil des non-invités `welcome/`
    │   ├── admin/            Administration (abonnements, plans, boutiques, livreurs…)
    │   ├── shop/[slug]/      Boutique publique (catalogue, panier, commande)
    │   ├── track/[token]/    Suivi public
    │   ├── invite/[token]/   Invitations (employés, livreurs)
    │   └── api/              Proxys géocodage et itinéraire (limités en débit)
    ├── components/           ui/ (système de design), map/, courier/, delivery/, billing/, …
    ├── i18n/                 Traductions : config, server.ts, client.tsx, en/ (dictionnaires)
    ├── lib/
    │   ├── actions/          Server Actions par domaine (validation Zod puis RPC)
    │   ├── supabase/         Clients navigateur / serveur / proxy de session
    │   ├── validation/       Schémas Zod
    │   ├── dispatch.ts       Suggestion de livreur (règles, pas d'IA)
    │   ├── whatsapp.ts       Liens wa.me et modèles de messages
    │   ├── messaging/        Canal WhatsApp Business API (inactif sans configuration)
    │   ├── payments/         Moyens de paiement et interface des futures passerelles
    │   └── maps/             Géocodage et routage (serveur)
    ├── proxy.ts              Rafraîchissement de session et protection des espaces privés
    └── types/                Types générés de la base + types métier
```

Principes : lectures en Server Components avec le client Supabase de l'utilisateur (RLS) ;
écritures sensibles via des fonctions SQL `SECURITY DEFINER` qui vérifient les droits ;
messages d'erreur métier traduits dans `lib/errors.ts`.

## Base de données

Migrations dans `supabase/migrations/` (appliquées dans cet ordre) :

| Fichier | Contenu |
| --- | --- |
| `…100_schema.sql` | 22 tables, types, index, RLS activée partout |
| `…200_access_and_triggers.sql` | Fonctions d'accès, déclencheurs (numérotation, totaux, historique, synchronisation commande/course), politiques RLS, privilèges par colonne |
| `…300_rpc_commerce.sql` | Boutiques, commandes (stock, prix serveur), équipe et invitations |
| `…400_rpc_delivery.sql` | Courses, attribution, livreurs, GPS, suivi public, livraisons ponctuelles |
| `…500_admin_stats_platform.sql` | Administration, paiements, statistiques, stockage, Realtime, tâches pg_cron, droits d'exécution |
| `…600_fix_store_visibility.sql` | Correctif : lecture publique des boutiques |
| `…700_default_pricing.sql` | Grille tarifaire de départ (supprimée par la migration suivante) |
| `20261125…100_plans_subscriptions.sql` | Plans et abonnements, limites par plan, confidentialité des positions selon le plan, retrait des livreurs réseau et des livraisons ponctuelles |
| `20261211…100_order_statuses.sql` | Statuts `awaiting_payment`, `awaiting_arrival` et paiement `partial` |
| `20261211…200_link_sales.sql` | Lien court par article, précommande, acompte, réservation du stock, suivi client dès la commande |
| `20261211…300_online_payments.sql` | Fonctions `server_*` du paiement en ligne (secret serveur), référence Notch Pay |
| `20261211…400_seller_settings.sql` | Réglages acompte/délai modifiables par le propriétaire, précommande sans passerelle |

Tables principales : `profiles`, `organizations`, `stores`, `store_members`, `products`,
`product_categories`, `customers`, `orders`, `order_items`, `order_events`, `couriers`,
`courier_store_memberships`, `courier_locations`, `delivery_jobs`, `delivery_assignments`,
`delivery_events`, `plans`, `store_subscriptions`, `transactions`, `claims`, `invitations`,
`platform_settings`, `activity_logs`.

Régénérer les types après une modification du schéma :

```bash
npx supabase gen types typescript --project-id hyclnyozjhjiggufztmo > src/types/database.ts
```

## Plans et abonnements

| Plan | Prix / mois | Livreurs | Employés | Suivi des livraisons |
| --- | --- | --- | --- | --- |
| Gratuit | 0 | 0 | 0 | Aucun (boutique, commandes, catalogue, clients) |
| Essentiel | 2 500 FCFA | 2 | 1 | Par étapes : acceptée, récupérée, en route, livrée — sans position |
| Pro | 7 500 FCFA | 7 | 3 | Position exacte du livreur en direct (tableau de bord et lien client) |
| Entreprise | 25 000 FCFA | 10 | 10 | Position en direct + plus de livreurs et d'employés |

Ces valeurs sont modifiables dans `/admin/plans` (les limites d'employés sont un choix de départ).

Parcours :

1. Le commerçant choisit un plan dans **Abonnement** (`/dashboard/billing`), la durée (1, 3, 6 ou
   12 mois) et paie par Orange Money ou MTN MoMo au numéro affiché, puis déclare le numéro payeur et
   la référence de la transaction.
2. L'administrateur vérifie la réception sur son téléphone et **active** ou **refuse** la demande
   dans `/admin/subscriptions`. Il peut aussi offrir un plan ou y mettre fin.
3. Un renouvellement prolonge la période en cours. À l'échéance, la boutique repasse au plan
   gratuit : rien n'est supprimé, mais l'ajout de livreurs et l'attribution de courses sont bloqués
   au-delà des limites.

Les limites sont appliquées **en base** (fonctions `store_plan`, `assign_courier`,
`store_add_courier`, `create_staff_invitation`, `create_delivery_job`) et non seulement dans
l'interface. La position des livreurs n'est lisible qu'à travers `store_courier_board`,
`job_courier_position` et `get_tracking`, qui la masquent hors plans Pro et Entreprise ; les
colonnes de position de `couriers` et `delivery_events` ne sont plus lisibles directement.

## Langues (FR / EN)

- Bouton FR / EN sur la page d'accueil, les pages publiques et dans les menus de chaque espace.
  Le choix est mémorisé dans le cookie `relais_locale` (1 an) et s'applique à tout le site ; sans
  choix, la langue du navigateur est utilisée, le français par défaut.
- Le texte français sert de clé : `t("Commandes")` ; les traductions anglaises sont dans
  `src/i18n/en/*.ts`. Dans les composants serveur : `const { t, tn, f } = await getI18n()` ;
  dans les composants client : `useI18n()`. `f` formate montants, dates et distances selon la langue.
- Les textes définis hors composants sont marqués `msg("…")` puis traduits à l'affichage.
- `npm run i18n:check` liste les textes sans traduction anglaise.

## Rôles et sécurité

| Rôle | Accès |
| --- | --- |
| Administrateur plateforme | `/admin`, lecture de toutes les données, modération, abonnements, plans, paramètres |
| Propriétaire de boutique | Toute sa boutique, ses livreurs, son équipe, sa page publique |
| Employé | Commandes en lecture + permissions cochées par le propriétaire (créer/modifier des commandes, catalogue, clients, attribution, chiffre d'affaires). Jamais les paramètres, la boutique en ligne ni la gestion des livreurs. |
| Livreur (invité par une boutique) | Uniquement les courses qui lui sont attribuées et les informations nécessaires |
| Client / visiteur | Boutique publique, suivi par jeton |

Mesures en place :

- **RLS sur toutes les tables**, privilèges minimaux (`revoke all`, puis `grant` explicites et
  privilèges par colonne : un utilisateur ne peut pas se donner le rôle admin).
- **Fonctions RPC** `SECURITY DEFINER` avec `search_path` vide, contrôle des droits à l'entrée,
  `EXECUTE` révoqué par défaut puis accordé fonction par fonction.
- **Prix, frais, stock et totaux recalculés côté serveur** (une commande publique ne peut pas
  fixer son prix) ; limitation anti-abus sur les commandes anonymes.
- **Limites des plans** (livreurs, employés, niveau de suivi) vérifiées dans les fonctions SQL.
- **Jetons de suivi** de 192 bits ; **jetons d'invitation** stockés hachés (SHA-256), valables 7 jours.
- **Page de suivi** : données minimales (prénom du livreur, aucun numéro du destinataire), position
  visible uniquement pendant la course et seulement avec un plan Pro ou Entreprise (étapes seules
  avec le plan Essentiel), numéro du livreur masqué après la livraison.
- **Stockage** : photos produits publiques par boutique ; preuves de livraison et pièces d'identité
  privées, accessibles par URL signée de courte durée.
- En-têtes de sécurité (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) ;
  `noindex` sur le suivi et les invitations ; redirections internes uniquement après connexion.
- Suspension des comptes et des boutiques appliquée en base (fonctions d'accès).

Isolation vérifiée en base : un propriétaire ne voit ni les commandes ni les clients d'une autre
boutique, ne peut ni modifier ni changer le statut de ses commandes, et un visiteur anonyme ne lit
aucune commande.

## Suivi GPS et temps réel

- Le livreur **autorise lui-même** la localisation (geste explicite « Passer disponible » ou
  « Activer »). Un bandeau permanent indique si la position est partagée, avec quelle précision et
  quand elle a été envoyée.
- Partage **uniquement** pendant une course active ou lorsque le livreur s'est déclaré disponible.
  En repassant indisponible hors course, la dernière position est effacée du profil.
- Fréquence configurable (`/admin/settings`) : 10 s en course, 60 s en attente par défaut ; si le
  téléphone ne produit pas de nouvelle mesure, une mesure fraîche est demandée — jamais l'ancienne
  renvoyée comme nouvelle. Aucune position n'est inventée ni interpolée.
- Positions **obsolètes** signalées au-delà de 120 s (configurable), avec l'heure de la dernière mesure.
- **Limite des navigateurs mobiles** : en arrière-plan ou écran verrouillé, le GPS peut être
  suspendu. L'application le dit au livreur et propose de garder l'écran allumé (Wake Lock).
- Disponibilité réelle calculée en base : *disponible* (déclaré + signal récent + capacité),
  *en livraison* (limite de courses atteinte), *indisponible*, *hors ligne* (aucun signal récent).
  Une tâche planifiée repasse en indisponible un livreur silencieux depuis 1 h.
- **Rétention** : historique GPS supprimé après 30 jours (configurable) par pg_cron ; suivi en
  direct coupé automatiquement à la fin de la course.
- **Temps réel** : tableaux de bord via Supabase Realtime (filtré par RLS) ; la page publique de
  suivi reçoit un signal « changement » puis relit l'état officiel — un message forgé ne peut donc
  pas afficher une fausse position. Relecture périodique de secours si le réseau mobile coupe le
  canal temps réel.

## WhatsApp

Version 1 : liens `wa.me` avec messages préremplis (confirmation de commande, lien de suivi,
mission du livreur, contact du destinataire, partage de produit et de boutique, envoi du panier,
invitations). L'utilisateur envoie lui-même le message : **aucune synchronisation automatique
n'est simulée**.

L'intégration WhatsApp Business (Cloud API) est préparée dans `src/lib/messaging/` : elle ne
s'active que si `WHATSAPP_CLOUD_API_TOKEN` et `WHATSAPP_PHONE_NUMBER_ID` sont définis et que les
modèles de messages sont approuvés par Meta.

## Paiements

Disponible : paiement à la livraison (le livreur déclare l'encaissement, la boutique confirme la
remise), Orange Money / MTN MoMo / virement confirmés manuellement, historique des transactions,
état payé / acompte payé / non payé recalculé à partir des transactions confirmées.

### Vente par lien et paiement en ligne (Notch Pay)

- **Lien court par article** : `/p/CODE` (code de 7 caractères généré en base, jamais modifié)
  ouvre la fiche de l'article dans la boutique, avec l'aperçu WhatsApp (photo, prix). Le bouton
  « Copier pour mon groupe » produit le message prêt à coller.
- **Précommande** : un article peut être « Disponible » ou « Précommande » avec une date d'arrivée.
  Une précommande se paie d'avance (totalité ou acompte) ; le bouton « Lot arrivé » confirme d'un
  coup toutes les précommandes payées de l'article.
- **Acompte** : pourcentage réglé par la boutique (Boutique en ligne › Précommande et acompte),
  calculé sur les articles, arrondi à la centaine supérieure. Le livreur encaisse le reste.
- **Paiement en ligne** : la commande passe en `awaiting_payment`, le stock est réservé pendant le
  délai choisi (15 min par défaut), puis libéré automatiquement (pg_cron, chaque minute) si rien
  n'est payé. La page `/track/<jeton>` envoie la demande Mobile Money sur le téléphone du client,
  suit le paiement et affiche ensuite toutes les étapes jusqu'à la livraison.
- **Sécurité** : un paiement n'est confirmé qu'après relecture de son état chez Notch Pay
  (`GET /payments/{ref}`). Le serveur n'utilise pas la clé `service_role` : les fonctions
  `server_*` exigent `PAYMENTS_SERVER_SECRET`, dont seule l'empreinte est en base.

Variables (Vercel › Settings › Environment Variables) : `NOTCHPAY_PUBLIC_KEY` (obligatoire pour
activer le paiement en ligne), `NOTCHPAY_WEBHOOK_HASH` (recommandé), `PAYMENTS_SERVER_SECRET`.
Webhook à déclarer dans Notch Pay : `https://votre-domaine/api/payments/notchpay`
(événements `payment.*`). Sans webhook, la page de suivi vérifie elle-même le paiement.

## Cartographie

- Fond de carte OpenStreetMap (`NEXT_PUBLIC_MAP_TILE_URL`). Le serveur de tuiles public d'OSM est
  réservé à un usage modéré : en production, utilisez un fournisseur de tuiles.
- Recherche d'adresse : activée seulement si `GEOCODING_URL` est défini (Nominatim ou compatible ;
  respectez sa politique : identification via `GEOCODING_CONTACT`, pas d'autocomplétion).
- Itinéraire et heure d'arrivée : affichés **uniquement** si `ROUTING_URL` (OSRM ou compatible)
  est défini. Sans service de routage, la carte montre les points sans tracer de trajet inventé.
- Les distances de suggestion sont **à vol d'oiseau**, et indiquées comme telles.

## Limites connues et suites

- Notifications push (Web Push) non implémentées : le livreur est prévenu par l'application ouverte
  (temps réel + vibration) et par le lien WhatsApp envoyé par la boutique.
- Paiement des abonnements : vérification manuelle par l'administrateur. Une passerelle Mobile
  Money (activation automatique) pourra être branchée via `src/lib/payments/` avec vos clés API.
- Une ancienne course ponctuelle créée avant la migration reste en base (contrainte
  `delivery_jobs_store_only` laissée `NOT VALID` pour ne pas supprimer de données).
- Les comptes et données de test utilisés pendant le développement ont été supprimés.
