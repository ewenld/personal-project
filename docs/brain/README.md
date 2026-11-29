# Second brain de « Slip » (ex « Sommeil 9 h »)

Tout ce qui a été décidé sur l'app, au même endroit : chaque décision est **typée, datée, citée mot pour mot et reliée à sa source**. Quand une décision en remplace une autre, le lien « remplace » est enregistré, pour qu'on sache toujours ce qui est vrai **aujourd'hui** et d'où ça vient.

- **[État actuel](etat-actuel.md)** : les règles en vigueur, chacune avec l'entrée qui la justifie. Commencer ici.
- **[Sources](sources.md)** : les discussions d'où viennent les entrées.
- **`entrees/`** : une entrée par fichier (`E-001.md`, `E-002.md`…).
- **`graph.json`** : le graphe généré (sources → entrées, liens « remplace » et « précise »).
- **[Vue graphe](https://claude.ai/artifact/Pio7zdmEj49zdikdwPfrt4)** : la page à ouvrir pour explorer et poser une question. Elle est générée dans `vue/graphe.html` à partir de `vue/graphe.template.html` ; après `npm run brain`, Claude la republie à la même adresse.

Le dossier s'ouvre tel quel dans Obsidian : les liens `[[E-024]]` mènent aux entrées.

## Une entrée

```markdown
---
id: E-048
titre: Nuit ratée v2 : moins de 70 % de la fenêtre ou non saisie, sans la régularité
type: décision            # décision | proposition | hypothèse | question
statut: active            # active | remplacée | annulée | en attente
date: 2026-11-29T19:13+01:00
sujet: nuit-ratee         # points, regularite, nuit-parfaite, nuit-ratee, semaine, siestes, ecrans, design, tech, en-ligne, produit
auteur: Ewen              # Ewen, ou Claude pour une proposition ou une hypothèse
source: S-chat            # id d'une ligne de sources.md
message: cmsg_…           # le message exact
lien: https://…           # lien vers la discussion
remplace: [E-008]         # entrées que celle-ci rend caduques
precise: []               # entrées qu'elle complète sans les remplacer
dans: [prototype]         # où c'est appliqué : prd, prototype, app, app-pr2
---

# Titre

> la phrase d'Ewen, recopiée telle quelle (fautes comprises)
>
> — Ewen, [nom de la discussion](lien)

Contexte en une ou deux phrases, et ce qui n'est pas encore appliqué.
```

**Types.** Une *décision* vient d'Ewen et porte sa citation. Une *proposition* est un choix de Claude appliqué en attendant qu'Ewen le valide. Une *hypothèse* est une lecture de Claude jamais confirmée. Une *question* est un point ouvert.

**Remplacer, pas effacer.** Une décision dépassée garde son fichier ; son statut passe à `remplacée` (ou `annulée`) et la nouvelle entrée la cite dans `remplace:`. La vérification refuse un statut incohérent : c'est ce qui repère une décision remplacée en silence.

## Ajouter une décision

1. Créer `entrees/E-0NN.md` avec le numéro suivant, et recopier la phrase d'Ewen mot pour mot.
2. Si elle remplace une entrée : l'ajouter dans `remplace:` et passer l'ancienne en `statut: remplacée`.
3. Mettre à jour la ligne concernée de [État actuel](etat-actuel.md) (et « Écarts connus » si ce n'est pas encore dans l'app ou le PRD).
4. Si la discussion est nouvelle, l'ajouter dans [sources.md](sources.md).
5. `npm run brain` vérifie tout et régénère `graph.json` et `vue/graphe.html` (les tests vérifient aussi les entrées). Republier ensuite la vue graphe à la même adresse.

## Poser une question

Demander à Claude dans le projet, par exemple « que dit le brain sur la nuit ratée ? ». Il lit `etat-actuel.md`, puis les entrées, et répond avec les numéros d'entrée et les citations. La vue graphe a aussi un champ « Poser une question ».
