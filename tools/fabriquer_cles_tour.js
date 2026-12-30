/* © 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés.
   Fabrique les clés de la tour (signature des ordres, déchiffrement des cahiers) : quiz/cles-tour.js.
   Le code de la tour est lu dans la variable d'environnement CODE_TOUR : jamais écrit ni affiché. */
'use strict';
const fs = require('fs'), path = require('path');
const E = require('../moteur-jeuxlive/moteur/enveloppe.js');
(async () => {
  const code = process.env.CODE_TOUR; if (!code) throw new Error('CODE_TOUR absent');
  // Contrôle : ce code doit ouvrir la clé du test déjà publiée.
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, '../quiz/cles-test.js'), 'utf8').split('window.ENC_TEST=')[1].trim().replace(/;$/, ''));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: E.oct(j.salt), iterations: j.it, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  await crypto.subtle.decrypt({ name: 'AES-GCM', iv: E.oct(j.iv) }, k, E.oct(j.ct));
  const c = await E.genererCles();
  const bloc = await E.verrouiller(code, c.prive);
  fs.writeFileSync(path.join(__dirname, '../quiz/cles-tour.js'),
    '/* © 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés.\n   Clé publique de la tour ; clé privée chiffrée avec le code de la tour. */\nwindow.TOUR_PUB=' + JSON.stringify(c.pub) + ';\nwindow.TOUR_PRIVE=' + JSON.stringify(bloc) + ';\n');
  console.log('clés écrites, code vérifié');
})().catch(e => { console.error('échec :', e.message); process.exit(1); });
