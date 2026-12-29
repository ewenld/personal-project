# État actuel

Ce qui est vrai aujourd'hui (mis à jour le 29/11/2026 au soir). Chaque ligne renvoie à l'entrée qui la justifie ; l'historique des versions remplacées est dans les entrées elles-mêmes.

## Produit

- Nom de l'app : Slip (ex « Sommeil 9 h ») ([[E-054]]).
- Objectif : dormir 9 h par nuit, à horaires réguliers ([[E-001]]). V1 Sommeil, puis V2 Sport et V3 Alimentation, avec un classement entre amis ([[E-002]]).
- Les changements du prototype faits après le 29/11 à 19:07 sont portés dans l'app, dans la PR 5 (https://github.com/ewenld/personal-project/pull/5), à fusionner après le SQL Supabase ([[E-061]], remplace [[E-049]]).

## Points (pdv)

| Règle | Valeur | Entrée |
| --- | --- | --- |
| Heure dormie dans les bornes | +10 pdv | [[E-003]] |
| Heure dormie hors bornes | +5 pdv | [[E-003]] |
| Heure de sieste (2 par jour au plus) | +10 pdv | [[E-041]] |
| Régularité avec la veille ≥ 80 % | +10 pdv | [[E-096]] (remplace [[E-005]]) |
| Nuit parfaite : toute la fenêtre dormie (coucher au plus tard à la borne du soir, lever au plus tôt à celle du matin), dépasser est permis, sans condition de régularité, dès la première nuit | +50 pdv | [[E-095]] (remplace [[E-021]]) |
| Retour dans les rails : nuit ≥ 80 % de la fenêtre après une nuit ratée | × 1,25 sur le total, bonus compris | [[E-006]], [[E-013]], [[E-069]] |
| Boost : au moins une nuit parfaite de plus que la semaine d'avant (N+1), ou semaine parfaite (7 nuits à 100 % de la fenêtre) | × 2 sur la nuit dimanche → lundi et les siestes du lundi, cumulable avec × 1,25 | [[E-119]], [[E-039]], [[E-057]] |

- Bornes par défaut 22:00 → 08:00, réglables ; le graphique les suit ([[E-004]], [[E-012]]).
- Les 70 % se calculent sur la durée de la fenêtre ([[E-011]]).
- Les bonus +50 et +10 se cumulent ([[E-013]], [[E-096]]).
- Prototype seulement : nuit parfaite +10 % des pdv des heures dormies ([[E-140]]) ; jauge de régularité de 5 cases, une par nuit à moins de 10 % de sa fenêtre des deux bornes ([[E-146]], [[E-148]]), +10 % à +30 %, et 3 cases perdues (proposition) pour les autres ([[E-143]]) ; plus de retour dans les rails ([[E-144]]) ; jauge vide après une nuit pas régulière : première case sans bonus (proposition).
- Prototype seulement : fenêtre de 7 h au moins ; un message propose de la rallonger de 15 min après 4 jours réguliers sur 5, jusqu'à 9 h ([[E-148]], [[E-149]]), ou de la modifier (modale préremplie, coucher 15 min plus tard) quand 4 nuits sur 7 commencent trop tard pour être régulières ; à l'inscription, on demande les vraies heures du moment ([[E-150]]).
- Prototype seulement : quand la nuit d'hier n'est pas saisie, la première chose affichée à l'ouverture propose de geler ce jour ([[E-151]]).
- Prototype seulement : « Gel de série » au shop, 50 pdv (proposition) ; il garde la série quand une nuit est décalée, ratée ou pas saisie ([[E-139]]).
- On ne saisit que la nuit du jour, une fois, sans correction ([[E-014]]). Heures arrondies à 10 min ([[E-017]]).
- Points figés à la saisie : changer les bornes ne recalcule rien ([[E-016]]).
- Compteur de pdv en haut de l'accueil (cœur violet) = tous les pdv gagnés moins ceux échangés au shop ; il ouvre le shop, avec pour l'instant un « Bon pour un cookie » à 1000 pdv, puis 10 000 pdv les suivants ([[E-123]]). Échanger ne touche ni les pdv de la semaine ni le classement (proposition) ([[E-117]]).

## Régularité (« similitude » dans le PRD et le code)

- Coucher et lever comparés à ceux de la veille, sur les heures réelles. Chaque côté vaut 100 % jusqu'à 30 min d'écart, puis baisse par demi-heure ; la régularité est la moyenne des deux côtés ([[E-024]]).
- Pas : −20 points par demi-heure au-delà de 30 min, plancher 0 par côté. **Proposition de Claude, pas validée par Ewen** ([[E-025]]).
- Première nuit : régularité non calculée ([[E-018]]).
- Après une nuit non saisie : 0 %. **Hypothèse de Claude** ([[E-026]]).

## Nuit ratée

- Moins de 70 % de la fenêtre dormie, ou nuit non saisie. La régularité ne compte plus ([[E-048]], remplace [[E-008]]). Une nuit non saisie est ratée ([[E-015]]).

## Semaine

- Sous le graphique : pdv de la semaine et moyenne par nuit, sur les nuits saisies seulement : une nuit manquée ne pèse pas dans la moyenne ([[E-115]], remplace [[E-034]]) ; les siestes à côté, « 6h + 2 min de sieste » ([[E-035]]).
- Récap en 2 écrans façon Alan (ta place dans un groupe, puis ta semaine), une fois par semaine, le dimanche à partir de 20 h (sinon à l'ouverture suivante) ([[E-118]], [[E-055]]). Historique des semaines en lecture seule, sans pdv ([[E-038]]).
- Le × 2 porte sur la nuit dimanche → lundi (saisie le lundi matin) et les siestes du lundi ([[E-057]], remplace [[E-040]]). Badge « x2 boost » dès le dimanche 20 h si la semaine a gagné le boost ([[E-119]]), sans phrase d'explication ([[E-056]]).

## Siestes

- 2 par jour au plus, sans durée minimale ni maximale ; elles donnent juste des points ([[E-041]]).
- Sur le graphique : petits blocs bleu #1fa8ff, halo adouci, empilés juste au-dessus de la lettre du jour ([[E-046]]).

## Écrans

- Pas de légende sous le graphique ([[E-027]]). Toucher une barre (la sienne ou celle d'un ami) ouvre le même écran plein que juste après la saisie, avec la date en haut ([[E-036]], [[E-073]]).
- Saisie : tiroir « Ajouter mon temps de sommeil », « Maintenant » seulement sur « Levé à » ([[E-043]]). Bouton « Ajouter une sieste » = composant ActionCard du Figma ([[E-042]]).
- Écran d'une nuit (Figma 1771:2 / 1774:113) : gros chiffre « pdv récoltés », jauge de la fenêtre avec, au-dessus, les heures réelles de coucher et de lever en violet (dorées si nuit parfaite) et la phrase « Tu as dormi 5h30 (+55 pdv) » (pdv dans et hors bornes) ([[E-101]], [[E-102]]), sans conseil « Dors de 22h à 8h demain pour une nuit parfaite » ([[E-105]]), « Bonus » centré (régularité, rails, boost), Continuer ; orange avec carte sombre si nuit parfaite (pas pour le boost, [[E-121]]), violet sans carte sinon ([[E-074]] remplace [[E-070]], [[E-075]]). Siestes du jour sur une ligne à part (proposition [[E-076]]).
- Confirmation : le mot affiché est « régularité », sans pourcentage pour « dans les bornes » ([[E-044]]).
- Première ouverture sur téléphone : écran « Ajoute Slip à ton écran d'accueil », avant la connexion ([[E-066]]) ; détails proposés par Claude ([[E-067]]). L'aide vient de la librairie add-to-homescreen, par-dessus l'écran de connexion ([[E-072]], remplace [[E-071]]). Ouvert dans Messenger (ou Instagram, Facebook), Slip montre d'abord comment l'ouvrir dans Safari ou Chrome ([[E-089]], [[E-092]]). Elle s'ouvre en premier même avec un lien d'invitation ([[E-087]]) ; dans Messenger, le premier écran est seulement le tuto pour en sortir, et dans Safari ou Chrome le guide d'origine s'ouvre par-dessus l'e-mail à chaque ouverture ([[E-092]], remplace [[E-091]]) ; sur iPhone, l'invitation reste dans l'adresse ajoutée à l'écran d'accueil (proposition [[E-088]]). Juste après le pseudo : une étape pour choisir sa fenêtre de sommeil ([[E-068]]).
- Réglages : pas d'explication des points, heure ouverte au clic, sans « Tout effacer » ([[E-047]]). Ils sont devenus l'onglet « Paramètres » de la page Profil ([[E-081]]).
- Toucher la colonne du jour sans nuit ouvre aussi la saisie ([[E-078]]).
- Page Profil, ouverte par l'avatar en haut à droite : onglet « Activité » par défaut (cette semaine contre la semaine dernière, en pdv ou en heures, courbe cumulée), « Paramètres » (fenêtre, compte) ([[E-081]]) ; semaine dernière comptée jusqu'au même jour, siestes comprises (proposition [[E-082]]). Sans textes explicatifs sous la courbe ni dans Paramètres ([[E-103]]). « Paramètres » est rangé en trois cartes, Sommeil, Rappels et Compte ; la fenêtre et le pseudo s'ouvrent dans un tiroir, la photo se change en touchant l'avatar ([[E-128]]).
- Photo de profil facultative : étape « Ton profil » de la première connexion, menu Ajouter/Changer, Supprimer, Annuler en touchant la photo ; affichée partout ([[E-083]]).
- Classement d'un groupe : l'icône historique en haut à droite choisit la semaine, plus d'onglets ([[E-085]]). Page épurée : flèche retour, historique puis réglages du groupe (Inviter, Renommer, Supprimer) en haut à droite, seul texte « Des pdv bonus pour le top 20 % chaque dimanche à 20h ! » et le temps restant ([[E-106]], [[E-116]]). Zone bonus (top 20 %, au moins le 1er, ex aequo compris) séparée par une vaguelette violet clair, sans bandeau au-dessus ; chaque dimanche 20h, la zone gagne 100 / 80 / 50 / 30 pdv selon la place, ajoutés au total de pdv (shop) mais pas au classement ni aux pdv de la semaine suivante ([[E-116]], [[E-133]]). Depuis le 22/12, 2 onglets, « Points de vie » puis « Heures de sommeil » (siestes comprises), avec une zone bonus sur chacun, seul le meilleur des deux bonus est versé ([[E-125]]).
- Après l'écran des pdv gagnés, la première nuit de la semaine qui fait passer le cumul d'heures de sommeil devant celui de la semaine dernière ouvre « Tu fais mieux que la semaine dernière » ([[E-136]]).
- Fil des nuits, 2e onglet « Fil » à côté d'« Accueil » : ce matin et hier, puis les nuits plus anciennes en descendant ([[E-131]]), ta nuit et celles des membres de tes groupes, partagées d'office. Horaire de sommeil, durée et graphique de la semaine ; vagues d'encouragement (pouce levé, avec les petites photos de ceux qui en ont envoyé, [[E-129]]) et commentaires dans un écran « Discussion ». Nuit ratée sans heures ni graphique ([[E-124]]). Les messages de mise à jour de Slip y sont des posts datés, qu'on peut liker et commenter ([[E-134]]).
- Les tiroirs se ferment par une croix en haut à droite, sans bouton Fermer ou Annuler ([[E-109]]).
- Rappels : une notification 20 min avant la borne du soir ([[E-093]]) et un « Bien dormi ? » le matin ([[E-098]]) à la borne du matin si la nuit n'est pas saisie, qui ouvre la saisie ; deux interrupteurs par téléphone dans Profil › Paramètres, proposition sur l'accueil ; sur iPhone, seulement depuis l'écran d'accueil (propositions [[E-094]], [[E-099]]). Le matin, les deux phrases d’Ewen avec le pseudo, à tour de rôle ([[E-104]]). Et une notification quand quelqu'un commente ta nuit, pas pour les vagues, avec son interrupteur coché par défaut ([[E-126]]) ; ceux qui ont déjà commenté la nuit sont prévenus aussi ([[E-130]]).

## Design

- Style « nuit entre amis » inspiré de Discord : ciel violet sans étoiles ([[E-107]]), cartes sombres, boutons pilule, titres en capitales, avatars ronds ; nuits parfaites dorées ([[E-079]], remplace le noir, blanc et or de [[E-031]]). Tous les textes en Museo Sans, sauf le gros chiffre de l'écran après la saisie d'une nuit, en Archivo étiré ([[E-108]]). Pastille verte = nuit du jour saisie (proposition [[E-080]]). Ornement autour de l'avatar : fin contour doré après une première nuit parfaite, contour plus épais avec six points et une étoile après une semaine parfaite, et une pastille sur le profil ([[E-114]]).
- Graphique de la semaine d'après le Figma 14:750 : barres violettes arrondies, nuits parfaites en dégradé doré, siestes en petits traits sous la colonne ([[E-077]]).
- Icône cœur « points de vie » à visages, en attente de retour ([[E-033]]).

## Technique et en ligne

- PWA Vite + React + TypeScript, calculs purs dans src/domain, stockage derrière Repository ([[E-010]]). Prototype porté dans l'app par la PR 1 ([[E-050]]).
- Jouer en ligne avec ses amis : en ligne depuis la PR 2 ([[E-051]]).
- Groupes d'amis : section « Amis », une carte par groupe avec mon rang en pdv (« 4/4 »), page plein écran avec le classement et l'invitation ; renommer et supprimer réservés au créateur ([[E-058]], [[E-059]], [[E-060]]) ; le créateur peut aussi retirer un membre ([[E-111]]). Choix techniques de Claude : fonctions serveur seulement, amitiés converties en groupes ([[E-062]]). Toucher un ami dans le classement ouvre son accueil (ses nuits de la semaine, l'historique de ses semaines) ; son avatar ouvre son profil, la même page que « Mon profil », onglet Activité seulement ; un bouton en bas « Revenir au classement » ramène au classement du groupe (« Revenir au fil » depuis le fil, proposition) ([[E-113]], [[E-127]], qui précisent [[E-110]]) ; visible seulement des membres d'un même groupe, avec ses bornes ([[E-064]], choix de Claude gardés par Ewen). Choix techniques de Claude : code e-mail, points calculés par le serveur, compte qui démarre à zéro ([[E-052]]). Photos de profil dans Supabase Storage, bucket public « avatars », version dans le profil (proposition [[E-086]]).
- Back office : page `?admin` de l'app, réservée au premier compte créé, avec 6 stats, les nuits saisies par jour et qui regarde quel profil (accueil ou profil d'un ami) ([[E-120]], stats et accès choisis par Claude).
- Base Supabase : GitHub relance `supabase/schema.sql` (puis recharge l'API) à chaque fusion sur main, avant de publier l'app, avec le secret `SUPABASE_DB_URL` ([[E-097]], mode d'emploi `docs/supabase-automatique.md`). Les fonctions Edge restent à déployer à la main.
- Version de test : chaque PR est publiée sur `…/personal-project/test/` (« Slip test », à installer à côté de la vraie app), branchée sur une 2e base Supabase qui reçoit le `schema.sql` de la PR ; la vraie base et la vraie app ne changent qu'à la fusion ([[E-122]], mode d'emploi `docs/environnement-test.md`).

## Écarts connus

Ce qui est décidé mais pas encore partout. À vider au fil des portages.

| Décision | Prototype | App (main) | PR 5 | PRD |
| --- | --- | --- | --- | --- |
| Nuit parfaite sans régularité, régularité à +10 dès 80 % ([[E-095]], [[E-096]]) | oui | non (PR nuit-parfaite, SQL à relancer) | – | non |
| Nuit ratée sans régularité ([[E-048]]) | oui | non | oui (`scoring.ts` et `schema.sql`) | non |
| Boost sur la nuit dimanche → lundi ([[E-057]]) | oui | non | oui (`scoring.ts` et `schema.sql`) | non |
| Récap le dimanche à 20 h ([[E-055]]) | oui | non | oui | non |
| Réglages allégés, sans « Tout effacer » ([[E-047]]) | oui | non | oui | – |
| Groupes d'amis ([[E-058]] à [[E-060]]) | oui | non | oui | non |
| Invité : groupe rejoint dès la 1re connexion, même par le lien de l'e-mail ([[E-112]]) | – | oui (PR invitation-premiere-connexion) | – | non |
| Retirer un membre d'un groupe, créateur seulement ([[E-111]]) | non | oui (PR retirer-membre) | – | non |
| Retours du 13/12 : groupe épuré, croix, Museo, sans étoiles, profil d'un ami ([[E-106]] à [[E-110]]) | oui | oui (PR retours-groupe-13-12) | – | non |
| Accueil d'un ami et historique de ses semaines ([[E-113]]) | oui | oui (PR accueil-ami) | – | non |
| Classement aussi par heures de sommeil, zone bonus sur les deux ([[E-125]]) | en partie (heures en premier, bonus sur les heures seulement) | oui (PR 50) | – | non |
| Écran d'une nuit Figma 02/12 ([[E-073]] à [[E-076]]) | oui | oui (PR écran-nuit) | – | non |
| Ajouts du 29/11 : moyenne, récap, historique, siestes, boost ([[E-034]] à [[E-046]]) | oui | oui | oui | non |
| Changements du 05/12 : graphique, style Discord, profil, photo, semaine du groupe ([[E-077]] à [[E-086]]) | oui | oui (PR profil-style-nuit, SQL à relancer) | – | non |
| Notification des commentaires ([[E-126]], [[E-130]]) | oui (simulée) | oui | – | non |
| Paramètres rangés en cartes ([[E-128]]) | oui | oui (PR parametres-ranges) | – | non |

## Questions ouvertes

- Pas de −20 par demi-heure pour la régularité ([[E-025]]).
- Régularité à 0 % après une nuit non saisie ([[E-026]]).
- Palette du design system ([[E-032]]) et icône cœur ([[E-033]]).
