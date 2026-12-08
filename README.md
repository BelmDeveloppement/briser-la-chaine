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
