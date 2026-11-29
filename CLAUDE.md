# Sommeil 9 h

Projet perso d'Ewen, en français. Voir README.md pour le code.

## Second brain (docs/brain)

Les décisions produit vivent dans `docs/brain/` (mode d'emploi : `docs/brain/README.md`).

- **Avant de répondre à une question sur une règle**, lire `docs/brain/etat-actuel.md`, puis les entrées citées. Répondre avec les numéros d'entrée (E-0NN) et la citation d'Ewen.
- **Quand Ewen prend une décision**, ajouter une entrée `docs/brain/entrees/E-0NN.md` avec sa phrase mot pour mot, la date (heure de Paris), le lien vers la discussion et `remplace:` si elle en rend une autre caduque. Mettre à jour `etat-actuel.md`, puis lancer `npm run brain`.
- Un choix fait par Claude sans accord explicite est une `proposition` ou une `hypothèse`, jamais une `décision`.
- Une règle de points changée dans `src/domain/scoring.ts` doit l'être aussi dans `supabase/schema.sql` (PR 2) et dans « Écarts connus ».
