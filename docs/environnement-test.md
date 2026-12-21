# Version de test (« Slip test »)

Pour essayer une PR sur ton téléphone avant de la fusionner, sans toucher la vraie app ni les nuits de tes amis.

- **Adresse de test** : https://ewenld.github.io/personal-project/test/
- **Vraie app** (inchangée) : https://ewenld.github.io/personal-project/

## Comment ça marche

À chaque push sur une PR (donc dès que Claude ouvre ou modifie une PR), GitHub :

1. teste l'app ;
2. relance le `supabase/schema.sql` **de la PR** sur la **base de test** ;
3. construit l'app de la PR, avec le nom « Slip test », une icône à bandeau orange TEST et une
   petite étiquette TEST en haut de l'écran ;
4. la publie sur l'adresse de test (2 à 4 minutes en tout).

La vraie base et la vraie app ne changent qu'à la fusion, comme avant.

Une seule adresse de test : c'est la **dernière PR poussée** qui l'occupe. Pour savoir laquelle,
ouvrir https://ewenld.github.io/personal-project/test/version.txt (numéro de PR).

La version de test a son propre compte, ses propres groupes et ses propres nuits : tu t'y connectes
avec ton e-mail comme d'habitude, la 1re fois ça crée un compte de test. Les rappels (notifications)
n'y partent pas : les fonctions Edge ne sont que sur la vraie base.

## À faire une seule fois (10 minutes)

### 1. Créer le projet Supabase de test

1. Ouvrir https://supabase.com/dashboard › **New project** (le plan gratuit en permet 2).
2. **Name** : `slip-test`. **Database password** : cliquer **Generate a password** et le copier
   de côté (s'il contient `@`, `#`, `/`, `:` ou `?`, en générer un autre). **Region** : la même que
   la vraie base. **Create new project**, attendre 1 à 2 minutes.

### 2. Donner l'adresse et la clé publique à Claude

1. Dans le projet `slip-test`, bouton **Connect** en haut › onglet **App Frameworks** (ou
   **Project Settings › API Keys**).
2. Copier l'**URL du projet** (`https://xxxx.supabase.co`) et la **publishable key**
   (`sb_publishable_…`).
3. Les coller dans le fil avec Claude : les deux sont publiques (elles sont déjà dans l'app).

(Ou les ajouter toi-même : https://github.com/ewenld/personal-project/settings/variables/actions ›
**New repository variable**, nom `SUPABASE_TEST_URL` puis `SUPABASE_TEST_KEY`.)

### 3. Donner à GitHub l'accès à la base de test (secret, à ne pas coller dans le fil)

1. Dans `slip-test`, **Connect** › onglet **Connection String**, type **URI**, méthode
   **Session pooler**.
2. Copier l'adresse et remplacer `[YOUR-PASSWORD]` (crochets compris) par le mot de passe de l'étape 1.
3. Ouvrir https://github.com/ewenld/personal-project/settings/secrets/actions/new :
   **Name** `SUPABASE_TEST_DB_URL`, **Secret** l'adresse complète, **Add secret**.

### 4. Régler la connexion par e-mail du projet de test

Dans `slip-test` :

1. **Authentication › URL Configuration** : **Site URL** =
   `https://ewenld.github.io/personal-project/test/` ; dans **Redirect URLs**, **Add URL** :
   `https://ewenld.github.io/personal-project/test/**`.
2. **Authentication › Emails › Templates** : pour **Magic Link** et **Confirm signup**, recopier le
   modèle de la vraie base (celui avec `{{ .Token }}`, le code à 6 chiffres : c'est lui qui marche
   dans l'app installée sur iPhone).
3. **Authentication › Emails › SMTP Settings** : recopier les réglages Gmail de la vraie base. Sans
   ça, Supabase n'envoie que quelques e-mails par heure, et seulement aux membres du projet (toi).

### 5. Installer « Slip test » sur ton téléphone

Une fois qu'une PR a été publiée (Claude te le dit) :

- **iPhone** : ouvrir https://ewenld.github.io/personal-project/test/ dans Safari › **Partager** ›
  **Sur l'écran d'accueil**. L'icône « Slip test » s'ajoute à côté de Slip.
- **Android** : l'ouvrir dans Chrome › **⋮** › **Ajouter à l'écran d'accueil**.

Ensuite, à chaque nouvelle PR, rouvre simplement « Slip test » : elle se met à jour toute seule.

## Si quelque chose ne marche pas

- L'adresse de test affiche une page 404 : aucune PR n'a encore été publiée depuis le réglage.
  Demander à Claude de repousser la PR, ou relancer le dernier passage dans l'onglet Actions.
- Avertissement jaune « Variables SUPABASE_TEST_URL / SUPABASE_TEST_KEY absentes » dans l'onglet
  Actions : l'étape 2 n'est pas faite.
- Erreur rouge à l'étape « Relancer schema.sql sur la base de TEST » : voir les erreurs listées
  dans `docs/supabase-automatique.md` (mêmes causes, secret `SUPABASE_TEST_DB_URL`).
- Le site entier (vraie app comprise) est republié depuis la branche `pages-site`, générée par
  GitHub : ne pas la modifier ni la supprimer à la main.
