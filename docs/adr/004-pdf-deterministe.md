# ADR-004 : Génération PDF déterministe

- Statut : accepté ; mis en œuvre pour le CV et la lettre, hors aperçu web et tests visuels
- Date : 2026-12-24

## Contexte

Le PDF est le document que le recruteur reçoit, et souvent celui qu'un logiciel de tri (ATS) analyse. Il doit contenir du texte sélectionnable dans un ordre de lecture logique, et correspondre exactement à ce que l'utilisateur a validé.

## Décision

Une fonction pure de `apps/api` transforme une révision (ADR-003) en HTML ; Chromium, piloté par Playwright, imprime ce HTML en PDF avec `page.pdf()`. Aucun LLM n'intervient à cette étape.

### Ce que « déterministe » garantit

Les mêmes données, le même gabarit et la même image d'exécution donnent le même texte et la même mise en page. Les fichiers ne sont pas garantis identiques octet par octet, car Chromium y inscrit la date de création. Les tests comparent donc le HTML, le texte extrait et le rendu des pages, pas l'empreinte du fichier.

### Moyens

- **Environnement figé** : version exacte de Playwright, qui installe elle-même son Chromium dans l’image Docker du worker.
- **Polices embarquées** dans le dépôt et intégrées au HTML. Le rendu attend leur chargement ; un test vérifie qu'elles figurent dans le PDF, y compris avec JavaScript désactivé dans la page.
- **Aucune variable cachée** : le gabarit ne lit ni l'heure, ni la langue du système. Une date affichée est une donnée d'entrée.
- **Format fixé par le CSS** : `@page { size: A4 }` avec `preferCSSPageSize: true`, et `printBackground: true`.
- **PDF balisé** (`tagged: true`) pour l'accessibilité.
- **Traçabilité** : le job porte l'identifiant d'une révision immuable, jamais celui du document courant. Chaque PDF enregistre cette révision, la version du gabarit et l'empreinte des données d'entrée. L'envoi compare cette révision à celle que l'utilisateur a validée.

### Sécurité

Le HTML contient du texte issu d'un LLM et d'offres externes. Toute valeur est échappée, JavaScript est désactivé dans la page et toute requête réseau est bloquée. Sans cela, un texte malveillant pourrait faire lire au navigateur des adresses internes du serveur.

### Exécution

Le rendu a lieu dans le worker (ADR-002). Un navigateur est réutilisé entre les jobs, avec un contexte neuf pour chacun, et le nombre de rendus simultanés est limité.

Un CV composé tient toujours sur une page, sans rien omettre. S'il déborde, le même contenu est réimprimé avec des marges et des espacements resserrés, puis par paliers de 2,5 % jusqu'à 65 % de sa taille ; le premier palier qui tient est gardé. Au-delà, soit environ 6,5 pt, le texte serait illisible : le traitement passe à `failed` avec un motif explicite, sans nouvel essai, et la candidature n'entre pas dans « Prêt à envoyer ». Le texte n'est jamais tronqué.

### Designs

L'utilisateur choisit l'un des trois designs avant de créer un CV : classique, moderne ou éditorial. Le choix est enregistré avec la révision ; en changer demande une nouvelle révision. Les trois partagent le même HTML et la même police, seul le CSS diffère : le texte et son ordre de lecture par un ATS sont donc identiques. La lettre suit le design du CV.

### Lettre

La lettre est imprimée dans le même job que le CV, avec la même police et le même en-tête. Le gabarit ajoute les coordonnées, l'entreprise, l'objet et la signature ; le corps est celui de la révision. Elle n'a pas de limite de pages, et ne porte pas de date, car celle de l'envoi n'est pas connue.

### CV importé

Le PDF importé par l'utilisateur est conservé en base, octet pour octet. Il peut être envoyé tel quel, ou optimisé : une copie est alors modifiée avec PDFium (WebAssembly), sans Chromium. L'original n'est jamais touché.

- Seules les zones repérées par le code changent (ADR-003). Police, corps, couleur et position des lignes sont conservés ; un mot en gras au milieu d'une phrase réécrite perd sa graisse.
- L'ancien texte est retiré du fichier, pas masqué, et les objets existants sont réemployés pour garder l'ordre de lecture que suit un ATS.
- Un texte doit tenir dans la place de l'original et n'employer que les caractères de la police intégrée au PDF. Si une police grasse n'a pas un caractère, la police normale de la même famille est employée, épaissie. Sinon la réécriture est refusée.
- Le PDF produit est relu : le rendu échoue si un texte attendu manque ou si le reste du texte a changé.

Un CV scanné, dont le texte est incliné ou rangé dans des objets composés n'a pas de zone modifiable ; il reste envoyable tel quel.

## Alternatives écartées

- **Bibliothèque de dessin PDF (PDFKit, pdf-lib)** : pas de navigateur à exécuter, mais mise en page et césures à programmer à la main.
- **`@react-pdf/renderer`** : plus léger, mais ne prend en charge qu'une partie du CSS, et l'aperçu web demanderait un second gabarit.
- **LaTeX** : excellent rendu, mais environnement lourd et second langage de gabarit.
- **`mupdf` pour modifier le CV importé** : licence AGPL.
- **Mise en page par le LLM** : ni reproductible, ni vérifiable.

## Conséquences

- L'aperçu web et le PDF partagent le même gabarit : l'API renvoie le HTML, que le web affiche dans une `iframe` isolée (`sandbox`). Le gabarit n'est donc pas dans `packages/shared`.
- L'image du worker contient Chromium : elle est nettement plus lourde que celle de l'API.
- Changer la version de Playwright peut modifier le rendu ; les tests visuels doivent alors être relus, pas régénérés à l'aveugle.
