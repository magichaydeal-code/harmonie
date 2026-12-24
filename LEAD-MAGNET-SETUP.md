# HARMONIE — mise en service du lead magnet (Cloudflare + Gmail)
Le site reste une vitrine. Aucun panier, paiement, commande en ligne, newsletter ou mass mailing n'est inclus.

## Fichiers
- `migrations/0001_lead_contacts.sql` : table D1 et index.
- `functions/api/[[path]].js` : API Pages (double opt-in, téléchargement privé via R2, lecture des contacts côté admin).
- `google-apps-script/Code.gs` : envoi des deux e-mails transactionnels par Gmail.
- `bibliotheque.html` : formulaire public prénom + e-mail + consentement.

## Configuration Cloudflare
1. Dans Cloudflare D1, créer une base nommée `harmonie-db`, puis exécuter le SQL de `migrations/0001_lead_contacts.sql`.
2. Dans Cloudflare R2, créer un bucket privé `harmonie-private-files`. Ne pas activer l'accès public.
3. Dans Pages > projet harmonie > Settings > Functions, lier :
   - D1 binding : `HARMONIE_DB` → base `harmonie-db`.
   - R2 binding : `LEAD_MAGNET_FILES` → bucket `harmonie-private-files`.
4. Ajouter les variables/secrets Pages :
   - `PUBLIC_SITE_URL` = `https://harmonie.pages.dev`
   - `GOOGLE_SCRIPT_URL` = URL de déploiement Web App Apps Script.
   - `GOOGLE_SCRIPT_SECRET` = secret aléatoire long, identique dans Apps Script.
   - `ADMIN_API_TOKEN` = autre secret aléatoire long pour l'API privée d'administration.
5. Dans le bucket R2, téléverser le PDF final sous la clé exacte `livre-blanc-harmonie.pdf`.

## Configuration Google Apps Script
1. Créer un projet Apps Script et copier `google-apps-script/Code.gs`.
2. Dans Project Settings > Script Properties, créer `HARMONIE_SHARED_SECRET` avec la même valeur que `GOOGLE_SCRIPT_SECRET`.
3. Déployer > New deployment > Web app. Execute as: Me. Who has access: Anyone. Copier l'URL /exec dans `GOOGLE_SCRIPT_URL`.
4. Le script envoie uniquement : (a) e-mail de confirmation, (b) e-mail de livraison après confirmation. Aucun envoi groupé.

## Test obligatoire avant ouverture
- Demander le livre blanc avec une adresse de test.
- Vérifier le premier e-mail et le lien (expiration 24 h).
- Cliquer une seule fois et vérifier le second e-mail.
- Télécharger le PDF (lien personnel valable 7 jours).
- Tester un lien expiré, un jeton réutilisé, une adresse invalide et l'accès admin sans token (doit être refusé).
- Ne pas annoncer le formulaire comme opérationnel tant que les bindings, secrets et PDF ne sont pas configurés.

## Administration
L'API privée `GET /api/admin/contacts` exige `Authorization: Bearer <ADMIN_API_TOKEN>` et retourne au plus 500 contacts avec statistiques. Ne jamais exposer le token dans le navigateur ou dans le dépôt. L'interface d'administration visuelle peut être ajoutée ultérieurement derrière une authentification dédiée ; ne pas mettre le token dans un fichier HTML public.
