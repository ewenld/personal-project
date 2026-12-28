# Prototype

Le vrai code de l'app (`src/`), avec un compte et des amis simulés à la place de Supabase : il ressemble donc toujours à l'app.
Un changement se fait dans `src/`, sur une branche, puis :

    npx vite build --config proto/vite.config.ts   # donne proto/dist/index.html, un seul fichier

Ce fichier remplace la page de l'artifact « Prototype Slip ». `fakeSocial.ts` imite `src/data/social.ts`.
