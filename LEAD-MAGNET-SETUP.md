# HARMONIE — mise en service du lead magnet (Cloudflare + Gmail)
Le site reste une vitrine. Aucun panier, paiement, commande en ligne, newsletter ou mass mailing n'est inclus.

## Fichiers
- `migrations/0001_lead_contacts.sql` : table D1 et index.
- `functions/api/[[path]].js` : API Pages (double opt-in, téléchargement privé via R2, lecture des contacts côté admin).
- `google-apps-script/Code.gs` : envoi des deux e-mails transactionnels par Gmail.
- `bibliotheque.html` : formulaire public prénom + e-mail + consentement (actuellement fermé).
- `confidentialite.html` : politique de confidentialité du formulaire.

## Configuration Cloudflare
1. Dans Cloudflare D1, créer une base nommée `harmonie-db`, puis exécuter le SQL de `migrations/0001_lead_contacts.sql`.
2. Dans Cloudflare R2, créer un bucket privé `harmonie-private-files`. Ne pas activer l'accès public.
3. Dans Pages > projet harmonie > Settings > Functions, lier :
   - D1 binding : `HARMONIE_DB` → base `harmonie-db`.
   - R2 binding : `LEAD_MAGNET_FILES` → bucket `harmonie-private-files`.
4. Ajouter les variables/secrets Pages :
   - `PUBLIC_SITE_URL` = `https://harmonie.pages.dev`
   - `LEAD_MAGNET_ENABLED` = `false` pendant la préparation ; passer à `true` uniquement après dépôt du PDF et test complet.
   - `RATE_LIMIT_SALT` = chaîne aléatoire propre au site.
   - `GOOGLE_SCRIPT_URL` = URL de déploiement Web App Apps Script.
   - `GOOGLE_SCRIPT_SECRET` = secret aléatoire long, identique dans Apps Script.
   - `ADMIN_API_TOKEN` = autre secret aléatoire long pour l'API privée d'administration.
5. Dans le bucket R2, téléverser le PDF final sous la clé exacte `livre-blanc-harmonie.pdf`.
6. Après tests concluants, retirer les attributs `disabled` des champs et du bouton dans `bibliotheque.html`, remplacer le texte « en cours de préparation », puis régler `LEAD_MAGNET_ENABLED` à `true`. Ne pas ouvrir avant ces vérifications.

## Configuration Google Apps Script
1. Créer un projet Apps Script et copier `google-apps-script/Code.gs`.
2. Dans Project Settings > Script Properties, créer `HARMONIE_SHARED_SECRET` avec la même valeur que `GOOGLE_SCRIPT_SECRET`.
3. Déployer > New deployment > Web app. Execute as: Me. Who has access: Anyone. Copier l'URL /exec dans `GOOGLE_SCRIPT_URL`.
4. Le script envoie uniquement : (a) e-mail de confirmation, (b) e-mail de livraison après confirmation. Aucun envoi groupé. Le formulaire public reste désactivé et l’API refuse les inscriptions tant que `LEAD_MAGNET_ENABLED` n’est pas égal à `true`.

## Confidentialité et test obligatoire avant ouverture
La page `/confidentialite.html` explique l'usage des données. Le consentement du formulaire concerne uniquement la confirmation de l'adresse et la remise du document, pas une newsletter. Les clés anti-abus sont hachées et les entrées de limitation sont nettoyées au-delà de 24 heures.


- Demander le livre blanc avec une adresse de test.
- Vérifier le premier e-mail et le lien (expiration 24 h).
- Cliquer une seule fois et vérifier le second e-mail.
- Télécharger le PDF (lien personnel valable 7 jours).
- Tester un lien expiré, un jeton réutilisé, une adresse invalide et l'accès admin sans token (doit être refusé).
- Ne pas annoncer le formulaire comme opérationnel tant que les bindings, secrets et PDF ne sont pas configurés.

## Protection complémentaire de l'administration
Avant d'utiliser la page d'administration en production, créer une application Cloudflare Access (Zero Trust) qui protège au minimum `/admin.html` et `/api/admin/contacts`, avec une règle d'accès limitée aux adresses e-mail explicitement autorisées. Conserver aussi `ADMIN_API_TOKEN` : Access et le jeton API sont deux protections distinctes. Cette règle Access n'est pas créée automatiquement par le dépôt et doit être configurée dans le compte Cloudflare.

## Administration
La page `https://harmonie.pages.dev/admin.html` fournit une interface de consultation des contacts. Elle demande le secret `ADMIN_API_TOKEN` à chaque session et ne le conserve pas dans le navigateur. L’API `GET /api/admin/contacts` retourne au plus 500 contacts et des statistiques. Ne jamais publier ce secret dans le dépôt, dans une page HTML ou dans une capture d’écran. La page ne constitue pas un système de comptes utilisateurs : elle repose sur une clé API et doit être placée derrière Cloudflare Access avant toute utilisation réelle.
