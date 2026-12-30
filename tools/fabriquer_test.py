"""Fabrique les fichiers du test final d'un jeu (règles 33, 38 et 42).

  CODE_TOUR='…' python3 tools/fabriquer_test.py BANQUE_CONFIDENTIELLE DOSSIER_QUIZ

  BANQUE_CONFIDENTIELLE : JSON avec réponses (dossier « sources », jamais dans le dépôt).
  Écrit DOSSIER_QUIZ/banque-test.json (publiable : énoncés, propositions, thèmes, sans réponse)
  et DOSSIER_QUIZ/cles-test.js (clés chiffrées avec le code de la tour). Le code n'est jamais affiché.
© 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés.
"""
import base64, json, os, sys
from pathlib import Path
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

PUBLIC = ('num', 'jour', 'theme', 'niveau', 'enonce', 'propositions')
ITERATIONS = 600_000


def main():
    source, dossier = sys.argv[1], Path(sys.argv[2])
    code = os.environ.get('CODE_TOUR', '')
    if len(code) < 12:
        sys.exit('CODE_TOUR absent ou trop court : rien écrit.')
    qs = json.loads(Path(source).read_text(encoding='utf-8'))['questions']
    if len({q['num'] for q in qs}) != len(qs):
        sys.exit('Numéros en double : rien écrit.')
    pub = {'copyright': '© 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés.',
           'q': [{k: q[k] for k in PUBLIC} for q in qs]}
    cle = json.dumps({str(q['num']): [q['ok']] for q in qs})
    sel, iv = os.urandom(16), os.urandom(12)
    k = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sel, iterations=ITERATIONS).derive(code.encode())
    b = lambda x: base64.b64encode(x).decode()
    enc = {'v': 1, 'kdf': 'PBKDF2-SHA256', 'it': ITERATIONS, 'salt': b(sel), 'iv': b(iv),
           'ct': b(AESGCM(k).encrypt(iv, cle.encode(), None))}
    (dossier / 'banque-test.json').write_text(json.dumps(pub, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (dossier / 'cles-test.js').write_text(
        '/* © 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés.\n'
        '   Clés du test final, chiffrées avec le code de la tour. */\n'
        'window.ENC_TEST=' + json.dumps(enc) + ';\n', encoding='utf-8')
    print(len(qs), 'questions écrites')


main()
