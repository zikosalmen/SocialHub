# Préparer une application Meta pour une Page réelle

Ce guide complète le simulateur local. Il ne remplace pas la documentation
Meta ni l'examen des permissions dans le tableau de bord au moment du dépôt.
Les pages techniques Meta étaient temporairement limitées pendant la phase 5;
les endpoints et règles doivent être revérifiés avant une demande d'accès avancé.

## Configuration serveur

Créer une application Meta avec le produit Facebook Login et Messenger, puis
configurer une URL de rappel HTTPS qui se termine par
`/api/meta/oauth/callback`. Définir les secrets uniquement dans le gestionnaire
de secrets de l'environnement serveur :

- `META_APP_ID`
- `META_APP_SECRET`
- `META_WEBHOOK_VERIFY_TOKEN` — valeur aléatoire utilisée pour le handshake GET
- `META_TOKEN_ENCRYPTION_KEY_BASE64` — 32 octets aléatoires encodés en Base64
- `META_OAUTH_CALLBACK_URL` — URL publique HTTPS exacte inscrite dans l'app
- `META_GRAPH_VERSION` — version Graph API configurée et prise en charge par Meta
- `META_OAUTH_SCOPES` — permissions nécessaires aux fonctionnalités activées

Ne publiez pas l'App Secret, les jetons d'accès ou la clé de chiffrement dans
Git, une capture d'écran ou une requête navigateur. La clé de chiffrement doit
rester stable; toute rotation exige de déchiffrer puis rechiffrer les jetons
avant le remplacement.

## Permissions et fonctions

La configuration de départ demande les permissions suivantes. Les permissions
réellement demandées doivent suivre les fonctions utilisées et les noms actuels
affichés dans Meta App Dashboard.

| Fonction PagePilot | Permission demandée | Utilisation |
| --- | --- | --- |
| Afficher les Pages accessibles | `pages_show_list` | Charger les Pages et laisser l'administrateur en choisir une |
| Publier un post | `pages_manage_posts` | Créer le post approuvé sur la Page sélectionnée |
| Lire l'engagement et les commentaires | `pages_read_engagement`, `pages_read_user_content` | Recevoir et traiter les commentaires de Page |
| Répondre aux commentaires | `pages_manage_engagement` | Publier une réponse publique à un commentaire |
| Recevoir les événements | `pages_manage_metadata` | Configurer l'abonnement webhook de la Page |
| Répondre dans Messenger | `pages_messaging` | Envoyer une réponse à l'utilisateur qui a démarré l'échange |

L'application utilise un jeton de Page dans l'en-tête Bearer pour les requêtes
Graph. Le contenu des messages et commentaires est traité comme donnée non
fiable et les événements reçus sont validés par signature, taille et contrat
XSD avant d'être proposés au cœur métier.

## Webhooks

Dans le tableau de bord Meta, déclarer l'URL HTTPS publique
`/api/meta/webhooks`, configurer le même verify token que le serveur, puis
abonner la Page aux champs de messages Messenger et aux changements de fil
(`feed`) nécessaires. Tester le handshake GET puis envoyer des exemples de
messages et de commentaires. Le gateway vérifie `X-Hub-Signature-256`, stocke
le corps chiffré dans une file durable et répond avant le traitement métier.

Les réponses Messenger automatiques doivent respecter la fenêtre standard de
24 heures à partir du dernier message de l'utilisateur. PagePilot ne tente pas
de message proactif hors de cette fenêtre. Les tests de conformité doivent
couvrir l'expiration de la fenêtre et les événements en double.

## Parcours de revue

1. Ajouter les administrateurs, développeurs et testeurs de l'app. En mode
   développement, tester d'abord avec leurs Pages et leurs comptes.
2. Ajouter les URI de redirection OAuth exactes et HTTPS, l'URL webhook et le
   handshake du verify token.
3. Pour chaque permission demandée, préparer une explication liée à une action
   visible, un compte test, des étapes de reproduction et une courte capture
   vidéo montrant le parcours de connexion et l'usage de la Page.
4. Décrire la réception d'un commentaire ou message, la réponse et la
   publication d'un post. Ne demander que les permissions utilisées.
5. Soumettre les permissions pour l'accès avancé selon les exigences actuelles
   du tableau de bord Meta. Tester ensuite avec une Page administrée par un
   compte qui n'a pas de rôle sur l'app.
6. Vérifier les restrictions et politiques Messenger, les exigences de
   conservation et de suppression des données, les coordonnées de support et
   l'URL de politique de confidentialité avant la soumission.

Les noms de champs, justificatifs et critères d'examen évoluent. Vérifier les
exigences directement dans [Meta for Developers](https://developers.facebook.com/)
avant de déposer la demande.

## État PagePilot

Le mock local couvre le scénario OAuth, la sélection de Page, les posts, les
réponses Messenger/commentaires et les webhooks HMAC sans demander un accès
Meta. Une vraie application, l'accès avancé, le webhook public HTTPS et une
Page réelle restent à configurer et valider. La phase 5 ne revendique donc pas
une approbation Meta ni un test réel de publication.
