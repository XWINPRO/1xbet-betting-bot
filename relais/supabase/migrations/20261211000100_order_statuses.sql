-- =====================================================================
-- MonColis Express — V1 « Vente par lien WhatsApp »
-- Migration 1/2 : nouveaux statuts
--
-- À appliquer SEULE, avant la 02. Postgres n'autorise pas l'utilisation
-- d'une nouvelle valeur d'enum dans la même transaction que sa création.
-- =====================================================================

-- Commande créée, en attente du paiement Mobile Money (stock réservé)
alter type public.order_status add value if not exists 'awaiting_payment' before 'new';

-- Commande payée (ou acompte payé) mais l'article est en précommande : on attend l'arrivage
alter type public.order_status add value if not exists 'awaiting_arrival' after 'confirmed';

-- Une partie seulement a été payée (acompte)
alter type public.payment_status add value if not exists 'partial' after 'pending';
