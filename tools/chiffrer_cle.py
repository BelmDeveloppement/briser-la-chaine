"""Sépare les réponses (ok, ind, exp, det) de la banque de jeu et les chiffre avec le code de la tour.

Usage (en local, jamais dans le dépôt) :
    CODE_TOUR='votre code' python3 tools/chiffrer_cle.py quiz/index.html quiz/key.enc.json

Effets :
  - la ligne « const SETS=… » de index.html ne garde que les questions et propositions ;
  - key.enc.json contient les réponses chiffrées en AES-256-GCM, clé dérivée du code par PBKDF2-SHA256.
Le déchiffrement se fait dans la TDC, après saisie du code. Le code n'est jamais écrit dans le dépôt.
Source : règles 33 et 35 du projet « Mes cours ».
"""
import base64, getpass, json, os, sys
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

CLES_REPONSE = ('ok', 'ind', 'exp', 'det')
ITERATIONS = 600_000

def main(html_path, out_path):
    code = os.environ.get('CODE_TOUR') or getpass.getpass('Code de la tour : ')
    if len(code) < 12:
        sys.exit('Code trop court : 12 caractères minimum.')
    with open(html_path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    idx = next(i for i, l in enumerate(lines) if l.startswith('const SETS='))
    sets = json.loads(lines[idx][len('const SETS='):].rstrip().rstrip(';'))
    cles, public = {}, {}
    for k, s in sets.items():
        cles[k] = []
        pub_qs = []
        for q in s['qs']:
            cles[k].append({c: q[c] for c in CLES_REPONSE if c in q})
            pub_qs.append({c: v for c, v in q.items() if c not in CLES_REPONSE})
        public[k] = dict(s, qs=pub_qs)
    lines[idx] = 'const SETS=' + json.dumps(public, ensure_ascii=False, separators=(',', ':')) + ';'
    with open(html_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    sel = os.urandom(16); iv = os.urandom(12)
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sel, iterations=ITERATIONS)
    cle = kdf.derive(code.encode('utf-8'))
    ct = AESGCM(cle).encrypt(iv, json.dumps(cles, ensure_ascii=False).encode('utf-8'), None)
    b64 = lambda b: base64.b64encode(b).decode('ascii')
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump({'v': 1, 'kdf': 'PBKDF2-SHA256', 'it': ITERATIONS, 'salt': b64(sel), 'iv': b64(iv), 'ct': b64(ct)}, f)
    print('Réponses chiffrées :', sum(len(v) for v in cles.values()), 'questions ;', out_path)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
