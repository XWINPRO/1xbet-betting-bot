/** Paiement en ligne protégé (MeSomb), versements, remboursements, abonnements en ligne. */
export const payments: Record<string, string> = {
  // Administration — argent en ligne
  "Rembourser le client ? L'argent lui sera renvoyé sur le numéro qui a payé.": "Refund the customer? The money will be sent back to the number that paid.",
  "Payer le vendeur ? L'argent lui sera versé et le client ne pourra plus être remboursé par la plateforme.":
    "Pay the seller? The money will be paid out and the platform will no longer be able to refund the customer.",
  "Motif de la décision": "Reason for the decision",
  "Visible dans l'historique de la commande.": "Shown in the order history.",
  "Rembourser le client": "Refund the customer",
  "Payer le vendeur": "Pay the seller",
  "Relancer": "Retry",
  "Argent en ligne": "Online money",
  "Paiements MeSomb des commandes et des abonnements, argent bloqué jusqu'à la réception, versements aux vendeurs et remboursements.":
    "MeSomb payments for orders and subscriptions, money held until receipt, payouts to sellers and refunds.",
  "Le paiement en ligne n'est pas encore actif : ajoutez les clés MeSomb dans Vercel, puis connectez-le dans Paramètres.":
    "Online payment is not active yet: add the MeSomb keys in Vercel, then connect it in Settings.",
  "Solde attendu chez MeSomb": "Expected MeSomb balance",
  "Encaissé − frais − versé − remboursé": "Collected − fees − paid out − refunded",
  "À ne pas retirer": "Do not withdraw",
  "Argent des vendeurs et des clients": "Sellers' and customers' money",
  "Votre part": "Your share",
  "Abonnements et commissions, depuis le début": "Subscriptions and commissions, since the start",
  "Litiges": "Disputes",
  "Quand vous retirez de l'argent de votre compte MeSomb, gardez toujours au moins le montant « À ne pas retirer » : il sert à payer les vendeurs et à rembourser les clients. Votre part inclut {subs} d'abonnements et {comm} de commissions.":
    "When you withdraw money from your MeSomb account, always keep at least the “Do not withdraw” amount: it is used to pay sellers and refund customers. Your share includes {subs} of subscriptions and {comm} of commissions.",
  "Litiges à trancher": "Disputes to settle",
  "Demandes de remboursement refusées par la boutique, ou restées sans réponse 48 heures.": "Refund requests refused by the store, or left unanswered for 48 hours.",
  "Aucun litige": "No disputes",
  "Client :": "Customer:",
  "Boutique :": "Store:",
  "La boutique n'a pas répondu.": "The store did not answer.",
  "En attente de la réponse de la boutique.": "Waiting for the store's answer.",
  "Versements et remboursements en cours": "Payouts and refunds in progress",
  "Envoyés automatiquement ; un échec est réessayé plusieurs fois avant de vous être signalé.": "Sent automatically; a failure is retried several times before it is flagged to you.",
  "Rien en cours": "Nothing in progress",
  "Bénéficiaire": "Recipient",
  "Vendeur": "Seller",
  "Remboursement client": "Customer refund",
  "Dernières ventes payées en ligne": "Latest sales paid online",
  "Aucune vente payée en ligne pour l'instant": "No sales paid online yet",
  "Commission": "Commission",
  "Voir toutes les transactions": "See all transactions",
  "Toutes les transactions des commandes : paiements en ligne MeSomb (confirmés automatiquement) et paiements enregistrés par les boutiques (à la livraison ou manuels). Les versements aux vendeurs et les litiges sont dans Argent en ligne.":
    "All order transactions: MeSomb online payments (confirmed automatically) and payments recorded by stores (on delivery or manual). Seller payouts and disputes are in Online money.",
  // Paramètres
  "Commission sur les ventes (plan gratuit)": "Commission on sales (free plan)",
  "Pourcentage prélevé sur chaque vente payée en ligne par une boutique au plan gratuit. Les plans payants n'en paient pas. Entre 0 et 50.":
    "Percentage taken on each sale paid online by a store on the free plan. Paid plans pay none. Between 0 and 50.",
  "Délai de réclamation du client": "Customer claim period",
  "Après la livraison, le client a ce délai pour confirmer la réception ou demander un remboursement. Ensuite, le vendeur est payé automatiquement.":
    "After delivery, the customer has this long to confirm receipt or request a refund. After that, the seller is paid automatically.",
  "Adresse de traitement des paiements": "Payment processing address",
  "Adresse du site appelée par la base pour envoyer les versements. À changer seulement si le nom de domaine du site change.":
    "Site address the database calls to send payouts. Change it only if the site's domain name changes.",
  "Utilisé seulement si le paiement en ligne est coupé : le commerçant envoie l'argent à ce numéro puis vous validez à la main.":
    "Used only if online payment is turned off: the merchant sends the money to this number and you approve it by hand.",
  "Paiement Mobile Money en ligne (MeSomb)": "Online Mobile Money payment (MeSomb)",
  "Clés incomplètes : il faut MESOMB_APPLICATION_KEY, MESOMB_ACCESS_KEY et MESOMB_SECRET_KEY":
    "Incomplete keys: MESOMB_APPLICATION_KEY, MESOMB_ACCESS_KEY and MESOMB_SECRET_KEY are needed",
  "Non configuré — ajoutez les clés MeSomb dans Vercel": "Not configured — add the MeSomb keys in Vercel",
  "Clés présentes, à connecter": "Keys present, to be connected",
  "Le site et la base sont reliés : les paiements se confirment seuls et les vendeurs sont payés automatiquement.":
    "The site and the database are linked: payments are confirmed on their own and sellers are paid automatically.",
  "Le serveur enregistre l'empreinte de sa clé interne dans la base. À refaire seulement si la clé secrète MeSomb change.":
    "The server records the fingerprint of its internal key in the database. Redo it only if the MeSomb secret key changes.",
  "Les clients pourront payer en ligne. L'argent reste bloqué jusqu'à la réception, puis il est versé automatiquement sur le numéro du commerçant.":
    "Customers will be able to pay online. The money is held until receipt, then paid automatically to the merchant's number.",
  "Ajoutez d'abord les trois clés MeSomb dans Vercel, puis redéployez le site.": "First add the three MeSomb keys in Vercel, then redeploy the site.",
  // Abonnement en ligne
  "Plan {plan} · {months} mois · {amount}. Paiement en ligne en attente de validation sur votre téléphone : le plan s'active dès qu'il est confirmé.":
    "{plan} plan · {months} month(s) · {amount}. Online payment waiting for approval on your phone: the plan activates as soon as it is confirmed.",
  "Paiement reçu : votre plan est actif.": "Payment received: your plan is active.",
  "Payez par Orange Money ou MTN MoMo : le plan s'active tout seul dès que le paiement est confirmé.":
    "Pay with Orange Money or MTN MoMo: the plan activates on its own as soon as the payment is confirmed.",
  "Validez le paiement sur votre téléphone": "Approve the payment on your phone",
  "Une demande de paiement de {amount} vient d'être envoyée au {phone}. Validez-la avec votre code secret Mobile Money.":
    "A payment request for {amount} has just been sent to {phone}. Approve it with your Mobile Money PIN.",
  "Cette fenêtre se met à jour toute seule. Vous pouvez aussi la fermer : le plan s'activera dès réception du paiement.":
    "This window updates on its own. You can also close it: the plan will activate as soon as the payment arrives.",
  "Votre plan {plan} est actif.": "Your {plan} plan is active.",
  // Vendeur
  "Paiements en ligne": "Online payments",
  "Paiement en ligne protégé": "Protected online payment",
  "Payé par le client": "Paid by the customer",
  "Frais de paiement": "Payment fees",
  "Commission ({pct} %)": "Commission ({pct}%)",
  "Versé au plus tard le": "Paid out by",
  "L'argent vous sera versé après la livraison, quand le client aura confirmé la réception ou au bout de 48 heures.":
    "The money will be paid to you after delivery, when the customer confirms receipt or after 48 hours.",
  "Le client demande un remboursement :": "The customer requests a refund:",
  "Vous avez refusé le remboursement, ou n'avez pas répondu : l'administration va trancher.": "You refused the refund or did not answer: the administration will decide.",
  "Voir tous les paiements en ligne": "See all online payments",
  "L'argent payé en ligne par vos clients est protégé jusqu'à la réception, puis versé sur votre numéro Mobile Money.":
    "Money your customers pay online is protected until receipt, then paid to your Mobile Money number.",
  "Le paiement en ligne n'est pas encore activé sur la plateforme. Vos clients paient à la livraison en attendant.":
    "Online payment is not enabled on the platform yet. Your customers pay on delivery in the meantime.",
  "Comment ça marche": "How it works",
  "1. Le client paie en ligne : l'argent est conservé par la plateforme. 2. Après la livraison, le client a 48 heures pour confirmer la réception ou signaler un problème. 3. Dès qu'il confirme, ou à la fin du délai, l'argent vous est versé automatiquement, moins les frais de paiement et la commission de {pct} % du plan gratuit.":
    "1. The customer pays online: the platform holds the money. 2. After delivery, the customer has 48 hours to confirm receipt or report a problem. 3. As soon as they confirm, or when the time is up, the money is paid to you automatically, minus payment fees and the free plan's {pct}% commission.",
  "1. Le client paie en ligne : l'argent est conservé par la plateforme. 2. Après la livraison, le client a 48 heures pour confirmer la réception ou signaler un problème. 3. Dès qu'il confirme, ou à la fin du délai, l'argent vous est versé automatiquement, moins les frais de paiement.":
    "1. The customer pays online: the platform holds the money. 2. After delivery, the customer has 48 hours to confirm receipt or report a problem. 3. As soon as they confirm, or when the time is up, the money is paid to you automatically, minus payment fees.",
  "Un plan payant supprime la commission.": "A paid plan removes the commission.",
  "Bloqué jusqu'à la réception": "Held until receipt",
  "En cours de versement": "Being paid out",
  "Déjà reçu": "Already received",
  "Aucune": "None",
  "Plan gratuit": "Free plan",
  "Plan payant": "Paid plan",
  "Numéro qui reçoit vos ventes": "Number that receives your sales",
  "Seul le propriétaire de la boutique peut le modifier. Chaque modification est enregistrée.": "Only the store owner can change it. Every change is logged.",
  "Des ventes attendent votre numéro pour vous être versées.": "Some sales are waiting for your number to be paid out.",
  "Demandes de remboursement à traiter": "Refund requests to handle",
  "Sans réponse de votre part sous 48 heures, l'administration tranche.": "If you do not answer within 48 hours, the administration decides.",
  "Ventes payées en ligne": "Sales paid online",
  "Frais et commission": "Fees and commission",
  "Pour vous": "For you",
  "Versé au plus tard le {date}": "Paid out by {date}",
  "Versements sur votre numéro": "Payouts to your number",
  "Aucun versement pour l'instant": "No payouts yet",
  "Titulaire : {name}": "Holder: {name}",
  "Numéro": "Number",
  "Nom du titulaire": "Account holder's name",
  "Tel qu'il apparaît sur le compte Mobile Money.": "As it appears on the Mobile Money account.",
  "Rembourser le client ? L'argent de cette vente lui sera renvoyé et vous ne le recevrez pas.": "Refund the customer? The money from this sale will be sent back and you will not receive it.",
  "Pourquoi refusez-vous ?": "Why are you refusing?",
  "L'administration lira votre réponse et celle du client avant de trancher.": "The administration will read your answer and the customer's before deciding.",
  "Refuser le remboursement": "Refuse the refund",
  // Client (page de suivi)
  "Confirmez-vous avoir bien reçu votre commande, conforme à ce que vous avez payé ? La boutique sera payée et vous ne pourrez plus demander de remboursement.":
    "Do you confirm you received your order, as paid for? The store will be paid and you will no longer be able to request a refund.",
  "Paiement protégé": "Protected payment",
  "Vos {amount} sont conservés par {app}. La boutique ne sera payée qu'après la livraison, quand vous aurez confirmé la réception.":
    "Your {amount} is held by {app}. The store will be paid only after delivery, once you confirm receipt.",
  "Avez-vous bien reçu votre commande ?": "Did you receive your order?",
  "Votre paiement reste protégé jusqu'au {date}. Confirmez la réception pour que la boutique soit payée, ou signalez un problème avant cette date. Sans réponse, la boutique sera payée automatiquement.":
    "Your payment stays protected until {date}. Confirm receipt so the store gets paid, or report a problem before then. Without an answer, the store will be paid automatically.",
  "Confirmez la réception pour que la boutique soit payée, ou signalez un problème.": "Confirm receipt so the store gets paid, or report a problem.",
  "Demande de remboursement envoyée": "Refund request sent",
  "La boutique doit accepter ou refuser votre demande. Si elle refuse ou ne répond pas, l'équipe de {app} tranchera. Votre argent reste bloqué en attendant.":
    "The store must accept or refuse your request. If it refuses or does not answer, the {app} team will decide. Your money stays held in the meantime.",
  "Demande en cours d'examen": "Request under review",
  "La boutique n'a pas accepté le remboursement. L'équipe de {app} examine votre demande ; votre argent reste bloqué jusqu'à sa décision.":
    "The store did not accept the refund. The {app} team is reviewing your request; your money stays held until it decides.",
  "Réception confirmée": "Receipt confirmed",
  "Paiement versé à la boutique": "Payment paid to the store",
  "Merci ! La boutique a été payée.": "Thank you! The store has been paid.",
  "Le délai de réclamation est passé : la boutique a été payée.": "The claim period is over: the store has been paid.",
  "Remboursement en cours": "Refund in progress",
  "Vos {amount} vous sont renvoyés sur le numéro qui a payé. Cela peut prendre quelques minutes.": "Your {amount} is being sent back to the number that paid. This can take a few minutes.",
  "Vous avez été remboursé(e)": "You have been refunded",
  "{amount} ont été renvoyés sur le numéro qui a payé.": "{amount} has been sent back to the number that paid.",
  "Quel est le problème ?": "What is the problem?",
  "Article manquant, abîmé, différent de la commande… Soyez précis : la boutique et l'administration liront votre message.":
    "Missing item, damaged, different from the order… Be specific: the store and the administration will read your message.",
  "Demander un remboursement": "Request a refund",
  "Oui, j'ai bien reçu ma commande": "Yes, I received my order",
  "Finalement, j'ai bien reçu ma commande": "Actually, I received my order",
  "Cette commande a été annulée. Votre paiement en ligne vous est remboursé automatiquement sur le numéro qui a payé.":
    "This order has been cancelled. Your online payment is refunded automatically to the number that paid.",
  // Messages des actions
  "Numéro camerounais à 9 chiffres (6XX XX XX XX).": "9-digit Cameroonian number (6XX XX XX XX).",
  "Solde insuffisant sur ce numéro. Rechargez-le ou utilisez un autre numéro.": "Insufficient balance on this number. Top it up or use another number.",
  "Le plafond de paiement est atteint pour le moment. Réessayez plus tard.": "The payment limit has been reached for now. Try again later.",
  "Le paiement n'a pas abouti. Vous pouvez réessayer.": "The payment did not go through. You can try again.",
  "Demande introuvable.": "Request not found.",
  "Choisissez MTN ou Orange.": "Choose MTN or Orange.",
  "Indiquez le nom du titulaire du compte.": "Enter the account holder's name.",
  "Numéro de versement enregistré.": "Payout number saved.",
  "Commande introuvable.": "Order not found.",
  "Remboursement accepté : le client est remboursé automatiquement.": "Refund accepted: the customer is refunded automatically.",
  "Refus envoyé : l'administration va trancher.": "Refusal sent: the administration will decide.",
  "Demande invalide.": "Invalid request.",
  "Le client va être remboursé.": "The customer will be refunded.",
  "Le vendeur va être payé.": "The seller will be paid.",
  "Versement introuvable.": "Payout not found.",
  "Versement relancé.": "Payout retried.",
  "Le plafond de paiement est atteint pour le moment. Réessayez plus tard ou payez à la livraison.": "The payment limit has been reached for now. Try again later or pay on delivery.",
  "Merci ! La boutique va recevoir son paiement.": "Thank you! The store will receive its payment.",
  "Expliquez le problème en quelques mots.": "Explain the problem in a few words.",
  "Demande envoyée. Votre argent reste bloqué le temps que la boutique réponde.": "Request sent. Your money stays held while the store answers.",
  // Erreurs
  "Cette action n'est possible qu'une fois la commande livrée.": "This is only possible once the order has been delivered.",
  "Cette commande n'a pas été payée en ligne : contactez directement la boutique.": "This order was not paid online: contact the store directly.",
  "Une demande est déjà en cours, ou le paiement a déjà été versé ou remboursé.": "A request is already in progress, or the payment has already been paid out or refunded.",
  "Le délai pour demander un remboursement est dépassé : contactez la boutique.": "The time to request a refund is over: contact the store.",
  "La boutique n'a pas encore enregistré son numéro de versement.": "The store has not saved its payout number yet.",
  "Données invalides.": "Invalid data.",
  // Statuts
  "Remboursement demandé": "Refund requested",
  "Litige : décision de l'administration": "Dispute: administration decides",
  "Versement en cours": "Payout in progress",
  "Versé au vendeur": "Paid to the seller",
  "Remboursé au client": "Refunded to the customer",
  "Numéro de versement manquant": "Payout number missing",
  "Prêt à envoyer": "Ready to send",
  "Envoi en cours": "Sending",
  "En attente de l'opérateur": "Waiting for the operator",
  "Envoyé": "Sent",
  "Échec, nouvel essai prévu": "Failed, retry scheduled",
};
