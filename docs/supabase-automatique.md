# Relance automatique du SQL Supabase

Depuis la PR « sql-auto », `supabase/schema.sql` n'est plus à coller à la main dans le SQL Editor.
À chaque fusion sur `main` (et à chaque lancement manuel du déploiement), GitHub :

1. teste et construit l'app ;
2. relance `supabase/schema.sql` sur la base Supabase, puis `notify pgrst, 'reload schema';` ;
3. publie l'app sur GitHub Pages.

Tout le SQL passe en une seule transaction : en cas d'erreur, la base n'est pas modifiée et l'app
n'est pas publiée (l'action est en rouge dans l'onglet Actions). Le fichier ne supprime aucune
donnée, il peut être relancé autant de fois qu'on veut.

Ce qui reste à faire à la main : les fonctions Edge (`supabase/functions/`) et les réglages du
dashboard (e-mails, URL, SMTP).

## À faire une seule fois : donner l'accès à GitHub

### 1. Copier l'adresse de connexion dans Supabase

1. Ouvrir le projet sur https://supabase.com/dashboard.
2. Cliquer sur le bouton **Connect** en haut de la page.
3. Onglet **Connection String**, type **URI**, méthode **Session pooler**
   (pas « Direct connection » : GitHub ne passe pas par IPv6).
4. Copier l'adresse. Elle ressemble à :
   `postgresql://postgres.zozwyhjlatqhvpwjokpf:[YOUR-PASSWORD]@aws-0-xxx.pooler.supabase.com:5432/postgres`
5. Remplacer `[YOUR-PASSWORD]` (crochets compris) par le mot de passe de la base.
   - Mot de passe oublié : **Project Settings › Database › Reset database password**, cliquer
     **Generate a password**, le copier, puis **Reset password**. Rien d'autre ne l'utilise dans l'app.
   - Si le mot de passe contient `@`, `#`, `/`, `:` ou `?`, en générer un autre (ces signes cassent l'adresse).

### 2. La coller dans les secrets du repo GitHub

1. Ouvrir https://github.com/ewenld/personal-project/settings/secrets/actions/new.
2. **Name** : `SUPABASE_DB_URL`
3. **Secret** : l'adresse complète de l'étape 1 (avec le mot de passe).
4. **Add secret**.

Le secret reste caché : personne ne peut le relire, même dans les journaux de l'action.

### 3. Lancer une première fois à la main

1. Ouvrir https://github.com/ewenld/personal-project/actions/workflows/deploy.yml.
2. **Run workflow** › branche `main` › **Run workflow**.
3. Attendre la coche verte (2 à 3 minutes). L'étape « Relancer schema.sql sur Supabase » doit
   afficher « schema.sql relancé et API rechargée. »

Sans le secret, l'étape est sautée avec un avertissement jaune, et l'app est publiée comme avant.

## En cas d'erreur rouge

- `password authentication failed` : mot de passe faux dans l'adresse. Refaire l'étape 1.5 puis
  remplacer le secret (même nom).
- `Network is unreachable` ou une adresse en `db.….supabase.co` : c'est l'adresse « Direct connection » ;
  reprendre celle du **Session pooler**.
- Une erreur SQL (`ERROR: …`) : le fichier a un problème ; rien n'a été changé dans la base.
