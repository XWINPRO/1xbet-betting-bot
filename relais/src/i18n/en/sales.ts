/** Vente par lien WhatsApp, précommande, acompte et paiement en ligne. */
export const sales: Record<string, string> = {
  // Statuts
  "En attente de paiement": "Awaiting payment",
  "En attente d'arrivage": "Awaiting arrival",
  "Accepter sans paiement en ligne": "Accept without online payment",
  "Mettre en attente d'arrivage": "Mark as awaiting arrival",
  "Acompte payé": "Deposit paid",
  "Lot arrivé": "Batch arrived",
  "Précommande": "Pre-order",
  "Précommandes": "Pre-orders",
  "Paiement en attente": "Payment pending",
  "Acompte {amount}": "Deposit {amount}",
  "Paiement en ligne": "Online payment",
  "Envoyer le lien de suivi": "Send tracking link",
  "Suivi de commande": "Order tracking",

  // Erreurs
  "Choisissez Orange Money ou MTN MoMo.": "Choose Orange Money or MTN MoMo.",
  "Le service de paiement ne répond pas. Réessayez dans un instant.": "The payment service is not responding. Try again in a moment.",
  "Aucune précommande payée en attente pour cet article.": "No paid pre-order is waiting for this item.",
  "Précommandes confirmées. Les clients le voient sur leur suivi.": "Pre-orders confirmed. Customers can see it on their tracking page.",
  "Mode de paiement invalide.": "Invalid payment option.",
  "Ce mode de paiement ne correspond pas au moyen choisi.": "This payment option does not match the chosen method.",
  "Cette boutique ne propose pas d'acompte.": "This store does not offer deposits.",
  "Une précommande se paie maintenant (en totalité ou par acompte), pas à la livraison.": "A pre-order is paid now (in full or with a deposit), not on delivery.",
  "Vous avez déjà plusieurs commandes en attente de paiement. Payez-les ou attendez leur annulation.": "You already have several orders awaiting payment. Pay them or wait for them to be cancelled.",
  "Il n'y a rien à payer pour cette commande.": "There is nothing to pay for this order.",
  "Le délai de paiement est dépassé : la commande a été annulée. Recommandez depuis la boutique.": "The payment window has expired: the order was cancelled. Please order again from the store.",
  "Paiement en ligne indisponible.": "Online payment unavailable.",
  "Le montant reçu ne correspond pas au montant attendu.": "The amount received does not match the expected amount.",
  "Cette commande n'est pas encore prête à être livrée (paiement ou arrivage en attente).": "This order is not ready for delivery yet (payment or arrival pending).",
  "Acompte entre 5 et 100 %": "Deposit between 5 and 100%",
  "Entre 5 et 60 minutes": "Between 5 and 60 minutes",

  // Messages WhatsApp
  "Prix : {amount}": "Price: {amount}",
  "Précommande · arrivée prévue le {date}": "Pre-order · expected on {date}",
  "Plus que {n} disponible(s)": "Only {n} left",
  "Commandez et payez ici : {url}": "Order and pay here: {url}",
  "{store} : suivez votre commande {ref} ici : {url}": "{store}: track your order {ref} here: {url}",

  // Réglages boutique
  "Paiement en ligne actif : avec Orange Money ou MTN MoMo coché, le client paie lui-même depuis son téléphone et la commande se confirme toute seule.":
    "Online payment is on: with Orange Money or MTN MoMo ticked, customers pay from their phone and the order confirms itself.",
  "Précommande et acompte": "Pre-orders and deposits",
  "Pour les articles commandés à l'étranger : le client réserve en payant tout ou une partie, le reste à la livraison.":
    "For items ordered from abroad: the customer reserves by paying in full or in part, the rest on delivery.",
  "Acompte proposé": "Deposit offered",
  "Vide = pas d'acompte. Calculé sur les articles, hors livraison.": "Empty = no deposit. Calculated on items, excluding delivery.",
  "Délai pour payer": "Time to pay",
  "Le stock est réservé pendant ce temps, puis libéré.": "Stock is held during this time, then released.",
  "Précommande payée d'avance": "Pre-orders paid in advance",
  "Une précommande ne peut pas être payée à la livraison (acompte ou totalité exigés).": "A pre-order cannot be paid on delivery (deposit or full payment required).",

  // Fiche produit
  "Un article en précommande se paie d'avance (en totalité ou par acompte) et attend l'arrivée du lot.":
    "A pre-order item is paid in advance (in full or with a deposit) and waits for the batch to arrive.",
  "Disponible maintenant": "Available now",
  "Livré dès la commande confirmée.": "Delivered as soon as the order is confirmed.",
  "Commandé à l'étranger, livré à l'arrivée du lot.": "Ordered from abroad, delivered when the batch arrives.",
  "Arrivée prévue": "Expected arrival",
  "Affichée au client sur la boutique et sur son suivi.": "Shown to customers in the store and on their tracking page.",
  "Lien à partager": "Link to share",
  "Collez-le dans votre groupe WhatsApp : le client commande et paie seul.": "Paste it in your WhatsApp group: customers order and pay on their own.",
  "Message copié : collez-le dans votre groupe.": "Message copied: paste it in your group.",
  "Copie impossible sur cet appareil.": "Copying is not possible on this device.",
  "Copier pour mon groupe": "Copy for my group",
  "Publiez la boutique et mettez l'article en vente pour obtenir son lien.": "Publish the store and put the item on sale to get its link.",
  "Le lot est arrivé ?": "Has the batch arrived?",
  "Toutes les précommandes payées de cet article passent en « Confirmée ». Chaque client le voit sur son lien de suivi.":
    "All paid pre-orders for this item move to “Confirmed”. Each customer sees it on their tracking link.",
  "Confirmer l'arrivée": "Confirm arrival",
  "Message aux clients": "Message to customers",
  "Ex. Votre colis est arrivé à Yaoundé, livraison dès demain.": "E.g. Your parcel has arrived in Yaoundé, delivery from tomorrow.",

  // Boutique publique
  "Commandez et payez en ligne chez {store}.": "Order and pay online at {store}.",
  "Précommande · arrivée prévue le {date}.": "Pre-order · expected on {date}.",
  "Précommande : l'article est commandé pour vous et livré à l'arrivée du lot.": "Pre-order: the item is ordered for you and delivered when the batch arrives.",
  "Réservez en payant un acompte de {n} %, le reste à la livraison.": "Reserve it with a {n}% deposit, the rest on delivery.",
  "Paiement à la commande.": "Payment when ordering.",
  "Commander et payer {amount}": "Order and pay {amount}",
  "Payer maintenant · {amount}": "Pay now · {amount}",
  "Payer un acompte de {n} % · {amount}": "Pay a {n}% deposit · {amount}",
  "Payer à la livraison": "Pay on delivery",
  "Orange Money ou MTN MoMo, depuis votre téléphone. Commande confirmée tout de suite.": "Orange Money or MTN MoMo, from your phone. Order confirmed right away.",
  "Le reste ({amount}) se paie à la livraison.": "The rest ({amount}) is paid on delivery.",
  "Le livreur encaisse le montant à la remise du colis.": "The courier collects the amount on delivery.",
  "Votre panier contient une précommande : elle se paie à la commande.": "Your cart contains a pre-order: it is paid when ordering.",
  "À payer maintenant": "To pay now",
  "Suivre ma commande": "Track my order",

  // Suivi de commande
  "En attente de votre paiement": "Waiting for your payment",
  "Commande confirmée": "Order confirmed",
  "Précommande confirmée": "Pre-order confirmed",
  "Commande en préparation": "Order being prepared",
  "Commande prête": "Order ready",
  "Colis remis au livreur": "Parcel handed to the courier",
  "Commande livrée": "Order delivered",
  "Paiement reçu. Merci !": "Payment received. Thank you!",
  "Paiement reçu": "Payment received",
  "Arrivée du lot": "Batch arrival",
  "Prévue le {date}": "Expected on {date}",
  "Prête à retirer en boutique": "Ready for pickup in store",
  "Arrivée du lot prévue le {date}. Vous serez livré(e) dès réception.": "Batch expected on {date}. You will be delivered as soon as it arrives.",
  "Cette commande a été annulée. Si vous avez payé, la boutique vous rembourse ; contactez-la au besoin.":
    "This order was cancelled. If you paid, the store will refund you; contact it if needed.",
  "Payer l'acompte": "Pay the deposit",
  "Payer la commande": "Pay for the order",
  "Article réservé encore {time}. Passé ce délai, la commande est annulée.": "Item held for {time}. After that, the order is cancelled.",
  "Délai dépassé : si vous venez de payer, patientez quelques instants.": "Time is up: if you just paid, please wait a moment.",
  "Le paiement en ligne n'est pas disponible pour le moment. Contactez la boutique sur WhatsApp pour payer.":
    "Online payment is not available right now. Contact the store on WhatsApp to pay.",
  "Une demande de paiement de {amount} vient d'être envoyée sur votre téléphone. Validez-la avec votre code secret Mobile Money.":
    "A payment request of {amount} has just been sent to your phone. Approve it with your Mobile Money PIN.",
  "Cette page se met à jour toute seule dès que le paiement est reçu.": "This page updates itself as soon as the payment is received.",
  "J'ai validé le paiement": "I have approved the payment",
  "Changer de numéro ou d'opérateur": "Change number or operator",
  "Le paiement n'a pas abouti. Vérifiez votre solde et réessayez.": "The payment did not go through. Check your balance and try again.",
  "Numéro qui paie": "Paying number",
  "Le numéro {op} sur lequel vous allez valider.": "The {op} number on which you will approve.",
  "Payer {amount}": "Pay {amount}",
  "Votre commande": "Your order",
  "Déjà payé": "Already paid",
  "Reste à payer au retrait": "Left to pay at pickup",
  "Reste à payer à la livraison": "Left to pay on delivery",
  "Payer le reste maintenant": "Pay the rest now",
  "Bonjour, j'ai une question sur ma commande {ref}.": "Hello, I have a question about my order {ref}.",
  "Contacter la boutique": "Contact the store",
  // Réinitialisation du mot de passe
  "Lien expiré": "Link expired",
  "Ce lien a déjà servi ou a expiré. Demandez-en un nouveau : seul le dernier lien reçu fonctionne.":
    "This link has already been used or has expired. Request a new one: only the latest link works.",
  "Recevoir un nouveau lien": "Get a new link",
  // Confirmation de l'adresse e-mail
  "Ce lien de confirmation a déjà servi ou a expiré. Connectez-vous : si votre adresse n'est pas encore confirmée, vous pourrez recevoir un nouveau lien.":
    "This confirmation link has already been used or has expired. Sign in: if your address isn't confirmed yet, you'll be able to get a new link.",
  "Adresse confirmée. Ouverture de votre compte…": "Address confirmed. Opening your account…",
  "Un nouveau lien de confirmation a été envoyé à {email}. Pensez à regarder dans les courriers indésirables (spam).":
    "A new confirmation link has been sent to {email}. Remember to check your junk (spam) folder.",
  "Envoi…": "Sending…",
  "Renvoyer l'e-mail de confirmation": "Resend the confirmation email",
  "Trop de demandes. Patientez une minute avant de redemander un lien.": "Too many requests. Wait a minute before asking for another link.",
  "Rien reçu ? Regardez dans les courriers indésirables (spam), ou essayez de vous connecter : un nouveau lien vous sera proposé.":
    "Nothing received? Check your junk (spam) folder, or try signing in: you'll be offered a new link.",
  // Lien du catalogue
  "Nos articles disponibles :": "Our available items:",
  "précommande": "pre-order",
  "… et {n} autre(s) article(s).": "… and {n} more item(s).",
  "Tout le catalogue, pour commander et payer : {url}": "The full catalogue, to order and pay: {url}",
  "Lien de tout votre catalogue": "Link to your whole catalogue",
  "Vos clients voient tous vos articles et commandent seuls. Chaque article a aussi son propre lien : bouton ⋯ sur sa ligne, ou sa fiche.":
    "Your customers see all your items and order on their own. Each item also has its own link: the ⋯ button on its row, or its page.",
  "Copier le lien": "Copy link",
  "Publiez votre boutique dans « Boutique en ligne » pour obtenir le lien de votre catalogue et celui de chaque article.":
    "Publish your store in \"Online store\" to get your catalogue link and a link for each item.",
};
