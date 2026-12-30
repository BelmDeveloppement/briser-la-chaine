# Briser la chaîne

Jeu MITRE ATT&CK, plateau physique + application téléphone. Ouvrir la page (GitHub Pages) sur l'ordinateur de l'animateur, puis les équipes rejoignent avec le QR code.

Les Constats sont dans `scenarios.json` (à relire et vérifier).

## Moteur commun (sous-module)

Le moteur des jeux en direct est dans le dépôt `moteur-jeuxlive`, rattaché à ce jeu comme sous-module (dossier `moteur-jeuxlive/`).

Cloner le jeu avec son moteur :

    git clone --recursive https://github.com/BelmDeveloppement/briser-la-chaine

Si le dossier `moteur-jeuxlive/` est vide, lancer : `git submodule update --init`

Mettre à jour le moteur dans ce jeu :

    git submodule update --remote moteur-jeuxlive
    git add moteur-jeuxlive
    git commit -m "Moteur : mise à jour"

© 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés. Voir le fichier LICENSE.
ATT&CK® est une marque de The MITRE Corporation ; ce jeu n'est ni affilié ni approuvé par MITRE.

## Jeu 24 « MITRE » (21 novembre 2026)
Application d'interaction couplée au PowerPoint du module MSRC 1 : `quiz/` (QCM en direct) et `roue/` (tirage au sort).
- Joueurs : **PC d'abord**, QR code « secours téléphone » seulement.
- Transport : relais Cloudflare (voie principale), ntfy en secours uniquement ; voyant de synchro, bouton « Resynchroniser », plan B manuel.
- Liaison PowerPoint : complément JeuxLive, étiquette de présentation `JL_SID`, étiquette de diapo `AC_Q` = clé du quiz (ex. `surface`) ou `<clé>-<n>` pour la question n. Lien animateur : `quiz/?set=<clé>&sid=<JL_SID>`.
- Bouton « Signaler » (non anonyme, file hors ligne).
- Suivi élève par élève (règle 44) : ouvrir l'écran projeté sur le PC de la tour, dans le même navigateur (les noms passent par un canal interne, jamais par le relais).
- Export de séance (règle 34) : un ZIP « 24-AAAA-MM-JJ.zip » (classeurs Excel) avec la note au fil de l'eau et, si le test final a été ouvert, la note du test.
- Test final : boutons « Test final jour 1 / jour 2 » dans la tour (confirmation) ; aucune diapositive ne l'ouvre ni ne le clôt. Les ordres de la tour sont signés.
- Cahiers : les fichiers vierges sont dans `quiz/cahiers/` ; chaque étudiant dépose le sien (chiffré, images allégées) avec « Mon cahier », la tour les récupère en ZIP.
