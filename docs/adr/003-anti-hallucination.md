# ADR-003 : Stratégie anti-hallucination

- Statut : accepté ; contrôles, relances, relecture et validation mis en œuvre ; modification manuelle d'une phrase (étape 5) à venir
- Date : 2026-12-24

## Contexte

Un LLM qui adapte un CV peut ajouter une compétence demandée par l'offre, arrondir un chiffre ou gonfler un titre. Une seule invention dans un CV envoyé engage la crédibilité du candidat. Demander au modèle de « ne rien inventer » réduit ce risque sans le supprimer : il faut un contrôle extérieur au modèle.

## Décision

### 1. Le profil est la seule source de faits sur le candidat

Le profil est un document JSON validé par un schéma Zod, saisi par l'utilisateur ou importé de son CV à sa demande. Chaque fait (expérience, réalisation, compétence, diplôme) a un identifiant stable. Chaque modification crée une nouvelle version ; une génération est liée à une version précise.

L'offre utilisée est elle aussi figée : sa copie est découpée en paragraphes numérotés (`offer.p-3`) et conservée avec la génération.

Un CV en PDF peut remplir ce document. Le code en lit les coordonnées et les retire du texte, puis le modèle range le reste dans les champs. Toute valeur absente du texte du CV est retirée et signalée ; un mois absent n'est jamais deviné, l'année seule est gardée. Le résultat est enregistré aussitôt, sans relecture préalable, par choix de l'utilisateur ; un élément auquel il manque un champ obligatoire n'est pas enregistré et reste signalé dans le formulaire. Un nom ou une adresse de forme inhabituelle peut échapper au retrait et parvenir au modèle. Ce contrôle ne voit pas une valeur exacte rangée dans le mauvais champ.

### 2. Le modèle rédige, il ne remplit pas les champs factuels

- **Champs remplis par le gabarit**, depuis le profil : nom, coordonnées, employeurs, intitulés de poste, dates, diplômes.
- **Rien n'est écarté** : une expérience, une réalisation, un projet ou une compétence que le modèle n'a pas cité est ajouté par le code, avec les mots du profil, avant la relecture. Le code vérifie la citation, pas la reformulation : une puce peut citer une réalisation et en perdre un détail.
- **Textes produits par le modèle** : l'ordre des faits, la reformulation des réalisations, l'accroche et la lettre. Ces textes peuvent citer un employeur ou un intitulé, sous réserve des contrôles ci-dessous.

Le modèle répond dans un format structuré. Chaque phrase porte son type et ses sources :

```json
{
  "kind": "claim",
  "text": "Réduction de 40 % du temps de build d'un monorepo TypeScript.",
  "sourceIds": ["exp-2.achievement-1"]
}
```

| `kind`       | Contenu                                 | Source exigée                  | Autorisé dans |
| ------------ | --------------------------------------- | ------------------------------ | ------------- |
| `claim`      | Affirmation sur le candidat             | Au moins un fait du profil     | CV, lettre    |
| `offer`      | Affirmation sur l'offre ou l'entreprise | Au moins un passage de l'offre | Lettre        |
| `connective` | Formule de politesse ou transition      | Aucune                         | Lettre        |

### 3. Contrôle après génération, par du code et non par un LLM

Un **terme** est un nom de technologie, d'organisation, de certification, de diplôme ou un intitulé de poste. Le lexique des termes réunit les champs typés du profil, les noms de l'offre (technologies, intitulé, entreprise) et une liste tenue à la main de technologies, diplômes, langues et mois, avec leurs synonymes (`Postgres` = `PostgreSQL`). S'y ajoute tout mot qui ressemble à un nom : majuscule hors début de phrase, sigle, majuscule ou chiffre interne. Les autres mots ne sont pas contrôlés.

1. La réponse respecte le schéma Zod.
2. Chaque identifiant cité existe dans la version du profil ou dans la copie de l'offre.
3. Le type est autorisé dans le document. Le modèle choisit lui-même ce type : il n'est donc pas digne de confiance. Une phrase `offer` ou `connective` qui parle du candidat (première personne, « le candidat ») est refusée. Les formules `connective` proviennent d'une liste fermée.
4. Chaque nombre, date, pourcentage et terme d'une phrase figure dans les sources qu'elle cite. Un terme présent dans l'offre mais absent du profil est donc refusé dans une phrase `claim` : c'est l'invention la plus probable.
5. Dans une phrase `claim`, un nombre et les termes qui l'accompagnent viennent du même fait. Sinon « 5 ans de Java » et « prototype React » pourraient devenir « 5 ans de React ».
6. Dans le CV, toutes les sources d'une puce appartiennent à l'expérience sous laquelle elle s'affiche.

### 4. En cas de refus

La génération est relancée avec la liste des erreurs, deux fois au plus, dans le même job. Si le contrôle échoue encore, le document passe à l'état `rejected`, avec les phrases en cause. Le traitement, lui, a abouti : il est `succeeded` et BullMQ ne le relance pas (voir ADR-002). Aucune phrase n'est corrigée ou supprimée en silence.

### 5. L'utilisateur valide une révision précise

L'écran de relecture affiche chaque phrase à côté des faits cités. Les phrases `offer` y sont signalées, car le contrôle 3 repose sur une heuristique.

- Chaque contenu est une **révision immuable**. Toute modification en crée une nouvelle et annule la validation précédente.
- Une phrase modifiée à la main est marquée comme telle : l'utilisateur en devient l'auteur. Les contrôles s'exécutent encore dessus, mais affichent des avertissements au lieu de bloquer. Corriger toutes les phrases en cause fait donc sortir un document de `rejected`.
- La liste **« Prêt à envoyer »** contient les révisions validées par l'utilisateur dont le PDF a été produit (ADR-004). Ce n'est pas une file BullMQ.
- **CV importé optimisé** : le modèle ne rend que des textes de remplacement pour des zones que le code a repérées (titre, accroche, réalisations). Nom, coordonnées, employeurs, intitulés de poste occupés, dates et diplômes ne sont pas des zones. Chaque réécriture passe les contrôles ci-dessus ; le texte d'origine de la zone compte aussi comme source. Une réalisation ne cite qu'elle-même et son expérience ou projet. Le titre doit citer des technologies communes à l'offre et au profil. Les compétences sont réordonnées par le code, sans modèle. Une réécriture encore refusée après trois générations est abandonnée : l'original reste, et l'écran le signale. Le document est rejeté si aucune réécriture ne passe ou si la lettre est refusée.
- L'utilisateur peut aussi envoyer le CV qu'il a importé, tel quel. Cette révision n'a ni texte généré ni verdict : la choisir vaut validation. Elle garde son fichier, même si le CV du profil est remplacé ensuite.
- L'envoi exige une action explicite, et il est refusé si le PDF ne correspond pas à la révision validée.

## Ce que ce contrôle ne détecte pas

- **L'exagération sans chiffre ni terme connu** : « a participé à » devenu « a dirigé ».
- **Une technologie absente du lexique et écrite en minuscules**, ou placée en début de phrase.
- **Un nombre écrit en lettres hors des plus courants**, ou un nombre juste rattaché au mauvais mot (« 5 ans » devenu « 5 clients »).
- **Deux nombres intervertis** à l'intérieur d'un même fait.
- **Une affirmation sur le candidat tournée sans première personne** dans une phrase `offer`.
- **Une erreur déjà présente dans le profil.**

La relecture de l'étape 5 couvre ces cas. Un jeu d'exemples piégés, exécuté en test et comprenant chaque cas cité ici, mesurera le taux de détection et servira à décider si un contrôle sémantique supplémentaire est utile.

## Score de correspondance

Le score ne vient pas d'un LLM : du code le calcule pour toutes les offres, et chaque critère affiche son motif. Les compétences acquises viennent du profil, celles qui manquent d'une liste de technologies cherchée dans le texte de l'offre ; une technologie absente de cette liste n'est donc pas signalée comme manquante.

| Critère     | Points | Calcul                                                                                      |
| ----------- | ------ | ------------------------------------------------------------------------------------------- |
| Compétences | 55     | Part des technologies citées que le CV couvre (70 %), similarité des embeddings (30 %)      |
| Rôle        | 20     | Mots des intitulés visés, ou à défaut des postes occupés, que reprend l'intitulé de l'offre |
| Expérience  | 15     | Années demandées par le texte, ou niveau de l'intitulé, face aux années du CV               |
| Contrat     | 10     | Contrat recherché ; 0 si la langue ou un mot exclu de l'intitulé élimine l'offre            |

Une offre qui ne précise pas son contrat ou le niveau attendu n'est pas notée sur ce critère : le total se rapporte aux autres points, et l'interface signale l'information absente. Le lieu et le mode de travail filtrent les offres sans les noter.

Sans embedding, la part des technologies compte seule. Une offre qui ne cite aucune technologie n'obtient qu'environ un cinquième de cette part : la similarité seule rapprocherait un CV de toute offre écrite dans la même langue.

## Fournisseur

OpenAI sert les embeddings (`text-embedding-3-small`, 1 536 dimensions) et la génération, avec un schéma JSON strict et `store: false`. Le modèle reçoit les faits numérotés du profil, sans nom, coordonnées ni critères de recherche. Les documents sont rédigés en français.

## Sécurité

Le texte d'une offre vient d'Internet et peut contenir des instructions destinées au modèle. Il est transmis comme donnée délimitée, et le modèle n'a accès à aucun outil. Une injection réussie resterait soumise aux contrôles ci-dessus, avec les mêmes limites.

## Alternatives écartées

- **Consignes dans le prompt seules** : aucune garantie vérifiable.
- **Un second LLM comme juge** : utile en complément, mais il peut se tromper de la même façon et son verdict varie d'un appel à l'autre.
- **Recherche de passages dans d'anciens CV** : les documents peuvent se contredire, et aucun ne fait autorité.

## Conséquences

- L'utilisateur doit construire un profil complet avant la première génération.
- Des phrases correctes seront parfois refusées, par exemple à cause d'un synonyme manquant. Ce choix est assumé : un refus à tort coûte une relance, une invention acceptée coûte une candidature.
- Chaque révision enregistre la version du profil, le modèle, la version du prompt et le résultat des contrôles, pour pouvoir expliquer chaque phrase.
