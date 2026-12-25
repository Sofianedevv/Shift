# ADR-005 : sessions par cookies et jeton de renouvellement à usage unique

- Statut : accepté ; mis en œuvre
- Date : 2026-12-25

## Contexte

Les offres sont publiques ; le profil, le CV et les dossiers sont personnels. Jusqu'ici, connaître une adresse e-mail suffisait à ouvrir un profil. Le navigateur ne parle qu'à Next, qui appelle l'API.

## Décision

- **Deux jetons, en cookies `HttpOnly`, `SameSite=Lax`**, et `Secure` quand `WEB_ORIGIN` est en https. `shift_access` est un JWT de 15 minutes, vérifié sans lire la base. `shift_refresh` est une valeur aléatoire de 30 jours, dont la base ne garde que le SHA-256.
- **Renouvellement à usage unique.** Chaque échange invalide le jeton présenté. Un jeton rejoué signale un vol : toute la session est révoquée. Une tolérance de 30 secondes couvre les requêtes parallèles d'un même navigateur.
- **`apps/web/src/proxy.ts` renouvelle la session avant le rendu**, en une seule tentative, car un Server Component ne peut pas poser de cookie. Un `401` reçu ensuite mène à `/login?next=…`.
- **L'API seule protège les données.** `JwtAuthGuard` refuse un visiteur, `OptionalAuthGuard` le laisse lire les offres. L'identifiant de l'utilisateur vient toujours du jeton, jamais de la requête ; la redirection faite par Next n'est qu'un confort.
- **Mots de passe** hachés avec Argon2id (19 Mio, 2 passes : minimum de l'OWASP). Une connexion refusée répond de la même façon, que le compte existe ou non.

## Alternatives écartées

- **Renouveler dans le client d'API au premier `401`** : pendant un rendu, le nouveau jeton ne pourrait pas atteindre le navigateur, et l'ancien serait déjà invalide.
- **Session unique en base, lue à chaque requête** : plus simple et révocable aussitôt, mais une lecture de plus par appel.
- **Laisser l'inscription reprendre un compte antérieur sans mot de passe** : connaître son adresse aurait suffi à s'en emparer. `set-password` le fait depuis le serveur.

## Conséquences

- Un jeton d'accès volé reste valable 15 minutes au plus après une déconnexion.
- Changer `JWT_SECRET` oblige chacun à se reconnecter.
- L'inscription révèle qu'une adresse est déjà utilisée. L'éviter demande une vérification par e-mail, que Shift n'envoie pas encore.
- Les offres importées à la main rejoignent le fonds commun : les visiteurs les voient aussi.
