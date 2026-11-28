# Mon suivi : guide d'installation

Une app de suivi du poids et des mensurations, installable sur iPhone, gratuite de bout en bout.

Compte environ **20 minutes** la première fois. Les étapes 1 et 2 suffisent pour utiliser l'app. L'étape 3 (sauvegarde en ligne) est facultative mais conseillée.

## Ce que contient le dossier

| Fichier | Rôle |
|---|---|
| `index.html` | L'application elle-même |
| `manifest.webmanifest`, `sw.js` | Ce qui la rend installable et utilisable sans réseau |
| `apple-touch-icon.png`, `icon-*.png` | Les icônes |
| `firebase-config.js` | Tes réglages de sauvegarde en ligne (étape 3) |
| `README.md` | Ce guide |

---

## Étape 1 : mettre l'app en ligne (GitHub Pages, gratuit)

À faire depuis un ordinateur, c'est plus simple.

1. Crée un compte gratuit sur **github.com**.
2. En haut à droite, clique sur **+** puis **New repository**.
   - Nom : `mon-suivi`
   - Visibilité : **Public** (obligatoire pour l'hébergement gratuit ; seul le code est public, jamais tes données)
   - Clique sur **Create repository**.
3. Sur la page qui s'affiche, clique sur le lien **uploading an existing file**.
4. Dézippe le dossier, sélectionne **tous les fichiers qu'il contient** (pas le dossier lui-même) et glisse-les dans la page. Clique sur **Commit changes**.
5. Va dans **Settings** puis **Pages** (menu de gauche).
   - Source : **Deploy from a branch**
   - Branch : **main**, dossier **/ (root)**, puis **Save**.
6. Attends 1 à 2 minutes et recharge la page : l'adresse de ton app s'affiche, du type
   `https://TON-PSEUDO.github.io/mon-suivi/`

## Étape 2 : installer l'app sur l'iPhone

1. Ouvre cette adresse dans **Safari** (pas Chrome : sur iPhone, l'installation passe par Safari).
2. Touche le bouton **Partager** (carré avec une flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Ouvre l'app **depuis l'icône** et remplis ton profil.

> Important : sur iPhone, l'app installée et Safari ont chacun leurs propres données. Utilise toujours l'icône de l'écran d'accueil.

À ce stade, l'app fonctionne entièrement, même sans réseau. Tes données sont enregistrées **sur ton téléphone**.

---

## Étape 3 (conseillée) : sauvegarde en ligne gratuite avec Firebase

Elle te protège si tu perds ou changes de téléphone. L'offre gratuite de Firebase (Spark) suffit très largement et ne demande aucune carte bancaire. Les noms des menus peuvent légèrement changer selon les mises à jour de Firebase.

### 3.1 Créer le projet
1. Va sur **console.firebase.google.com** et connecte-toi avec un compte Google.
2. **Créer un projet** : nom `mon-suivi`. Tu peux **désactiver Google Analytics**. Valide.

### 3.2 Récupérer tes deux identifiants
1. Sur la page d'accueil du projet, clique sur l'icône **Web** (`</>`) pour ajouter une application Web.
2. Donne-lui un surnom (`mon-suivi`). Ne coche pas Firebase Hosting. Clique sur **Enregistrer l'application**.
3. Firebase affiche un bloc `firebaseConfig`. Note deux valeurs :
   - `apiKey` (commence par `AIza…`)
   - `projectId`

### 3.3 Activer la connexion par e-mail
1. Menu **Créer / Build** puis **Authentication**, puis **Commencer**.
2. Onglet **Méthode de connexion** : choisis **Adresse e-mail/Mot de passe**, active le premier interrupteur, puis **Enregistrer**.

### 3.4 Créer la base de données
1. Menu **Créer / Build** puis **Firestore Database**, puis **Créer une base de données**.
2. Emplacement : choisis l'Europe (par exemple `europe-west9`, Paris). Mode : **production**. Valide.
3. Onglet **Règles** : remplace tout le contenu par le texte ci-dessous, puis **Publier**.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

Ces règles garantissent que chaque compte ne peut lire et écrire que ses propres données.

### 3.5 Brancher l'app
1. Sur GitHub, ouvre ton dépôt `mon-suivi`, clique sur `firebase-config.js`, puis sur le **crayon** (Edit).
2. Colle tes deux valeurs entre les guillemets :
   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "AIza...",
     projectId: "mon-suivi-12345"
   };
   ```
3. Clique sur **Commit changes**. Attends 1 à 2 minutes.
4. Ferme complètement l'app sur l'iPhone et rouvre-la (avec du réseau).
5. Dans **Profil**, section **Sauvegarde en ligne** : choisis un e-mail et un mot de passe, puis touche **Créer un compte**.

C'est tout : chaque pesée et chaque mesure est ensuite sauvegardée automatiquement. Hors ligne, la sauvegarde se fait au retour du réseau.

**Changer de téléphone :** installe l'app (étape 2), puis sur l'écran d'accueil, touche « J'ai déjà des données sauvegardées » et connecte-toi.

> La clé `apiKey` n'est pas un mot de passe : pour les apps Web Firebase, elle est faite pour être visible. Ce sont les règles de l'étape 3.4 qui protègent tes données.
>
> Astuce facultative : une fois ton compte créé, tu peux empêcher la création d'autres comptes dans **Authentication**, onglet **Paramètres**, section **Actions des utilisateurs** (décoche la création de comptes).

---

## Bon à savoir

- **Sauvegarde fichier :** dans **Profil**, « Exporter une sauvegarde » crée un fichier que tu peux ranger dans iCloud Drive (« Enregistrer dans Fichiers »). « Importer » le recharge. L'import accepte aussi le fichier CSV de l'ancienne version Claude.
- **Excel :** « Export Excel (CSV) » donne un tableau avec une ligne par date.
- **Mettre à jour l'app :** remplace `index.html` dans ton dépôt GitHub (Add file, puis Upload files). L'iPhone prend la nouvelle version au lancement suivant, s'il a du réseau.
- **La tendance :** le gros chiffre de l'accueil est une moyenne lissée. Elle gomme les variations d'un jour à l'autre (eau, sel, digestion) et montre la vraie évolution.
- **Masse grasse :** c'est une estimation calculée à partir de ta taille et de tes tours de cou, de ventre ou de taille, et de hanches. Utile pour suivre une évolution, pas comme valeur exacte.
