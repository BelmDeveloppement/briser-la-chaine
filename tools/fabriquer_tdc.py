"""Fabrique la clé de la tour d'un jeu en direct (règle 42), au même format que le jeu 22 (bloc AC.ENC).

Usage, en local, jamais dans le dépôt :
    CODE_TOUR='votre code' python3 tools/fabriquer_tdc.py SOURCE CIBLE [--lien FICHIER --sid CODE_SEANCE]

  SOURCE : version de la page qui contient encore les réponses (ex. quiz/index.html de main).
  CIBLE  : page du dépôt à mettre à jour. Sa ligne « const AC={ENC:…}; » reçoit le bloc chiffré.
  --lien : écrit l'adresse complète de la TDC (avec le code après « #c= ») dans FICHIER, à ranger
           dans le document enseignant confidentiel, hors du dépôt. Le code n'est jamais affiché.

Effets :
  - la ligne « const SETS=… » de CIBLE doit correspondre à SOURCE sans les réponses (sinon arrêt) ;
  - la ligne « const AC={ENC:…}; » de CIBLE reçoit : salt, iv, ct, it (PBKDF2-SHA256, 600 000, AES-GCM).
Source : règle 42 (norme de clé de réponse) et règles 33, 35, 38 du projet « Mes cours ».
"""
import argparse, base64, getpass, json, os, re, sys
from pathlib import Path
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

CLES_REPONSE = ('ok', 'ind', 'exp', 'det')
ITERATIONS = 600_000
URL_BASE = 'https://belmdeveloppement.github.io/briser-la-chaine/quiz/index.html'
RE_SETS = re.compile(r'^const SETS=')
RE_AC = re.compile(r'^const AC=\{ENC:.*\};\s*$')
RE_PUB = re.compile(r'^const PUB=.*;\s*$')


def lire_sets(lignes):
    idx = [i for i, l in enumerate(lignes) if RE_SETS.match(l)]
    if len(idx) != 1:
        sys.exit('Ligne « const SETS= » absente ou en double.')
    return idx[0], json.loads(lignes[idx[0]][len('const SETS='):].rstrip().rstrip(';'))


def separer(sets):
    cles, publique = {}, {}
    for k, s in sets.items():
        cles[k], pub_qs = [], []
        for q in s['qs']:
            cles[k].append({c: q[c] for c in CLES_REPONSE if c in q})
            pub_qs.append({c: v for c, v in q.items() if c not in CLES_REPONSE})
        publique[k] = dict(s, qs=pub_qs)
    return cles, publique


def chiffrer(texte, code):
    sel, iv = os.urandom(16), os.urandom(12)
    kdf = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sel, iterations=ITERATIONS)
    ct = AESGCM(kdf.derive(code.encode('utf-8'))).encrypt(iv, texte.encode('utf-8'), None)
    b64 = lambda b: base64.b64encode(b).decode('ascii')
    return {'v': 1, 'kdf': 'PBKDF2-SHA256', 'it': ITERATIONS, 'salt': b64(sel), 'iv': b64(iv), 'ct': b64(ct)}


def main():
    p = argparse.ArgumentParser()
    p.add_argument('source'); p.add_argument('cible')
    p.add_argument('--lien'); p.add_argument('--sid', default='')
    a = p.parse_args()

    code = os.environ.get('CODE_TOUR')
    if not code:
        code = getpass.getpass('Code de la tour : ')
        if getpass.getpass('Retapez le code : ') != code:
            sys.exit('Les deux saisies diffèrent : rien n\'a été écrit.')
    if len(code) < 12:
        sys.exit('Code trop court : 12 caractères minimum.')

    src = Path(a.source).read_text(encoding='utf-8').split('\n')
    _, sets_src = lire_sets(src)
    cles, publique = separer(sets_src)
    nb = sum(len(v) for v in cles.values())
    if nb == 0:
        sys.exit('Aucune question dans la source : arrêt.')

    cib_path = Path(a.cible)
    cib = cib_path.read_text(encoding='utf-8').split('\n')
    idx_sets, sets_cib = lire_sets(cib)
    # Seules les questions et propositions sont comparées : titres et rappels peuvent avoir évolué sur la cible.
    qs_src = {k: v['qs'] for k, v in publique.items()}
    qs_cib = {k: v['qs'] for k, v in sets_cib.items()}
    if json.dumps(qs_cib, ensure_ascii=False, sort_keys=True) != json.dumps(qs_src, ensure_ascii=False, sort_keys=True):
        sys.exit('La cible ne correspond pas à la source (questions ou propositions différentes) : arrêt, rien écrit.')
    if any(c in q for k in sets_cib.values() for q in k['qs'] for c in CLES_REPONSE):
        sys.exit('La cible contient déjà des réponses en clair : arrêt.')

    idx_ac = [i for i, l in enumerate(cib) if RE_AC.match(l)]
    if len(idx_ac) != 1:
        sys.exit('Ligne « const AC={ENC:…}; » absente ou en double dans la cible.')
    idx_pub = [i for i, l in enumerate(cib) if RE_PUB.match(l)]
    if len(idx_pub) != 1:
        sys.exit('Ligne « const PUB=…; » absente ou en double dans la cible.')
    # Paire de clés des identités : publique dans la page, privée dans le bloc chiffré avec le code de la tour.
    priv = rsa.generate_private_key(public_exponent=65537, key_size=3072)
    der = priv.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
    pub = priv.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    bloc = chiffrer(json.dumps(dict(cles, _id=base64.b64encode(der).decode('ascii')), ensure_ascii=False), code)
    cib[idx_pub[0]] = 'const PUB="' + base64.b64encode(pub).decode('ascii') + '";'
    cib[idx_ac[0]] = 'const AC={ENC:' + json.dumps(bloc) + '};'
    cib_path.write_text('\n'.join(cib), encoding='utf-8')
    print(f'Bloc AC.ENC écrit dans {cib_path} : {nb} questions chiffrées.')

    if a.lien:
        lien_path = Path(a.lien).resolve()
        if Path.cwd().resolve() in lien_path.parents:
            sys.exit('Le fichier du lien doit être hors du dépôt : arrêt.')
        sid = f'?sid={a.sid}' if a.sid else ''
        lien_path.write_text(f'{URL_BASE}{sid}#c={code}\n', encoding='utf-8')
        print(f'Lien de la TDC écrit dans {lien_path} (hors dépôt). Le code n\'est pas affiché.')


if __name__ == '__main__':
    main()
