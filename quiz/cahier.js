/* © 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés.
   Jeu 24 · remise du cahier : l'étudiant télécharge puis renvoie son cahier Word, chiffré pour la seule tour de contrôle.
   Le dépôt passe par le relais (moteur commun : transport/depot.js) ; la tour n'a pas besoin d'être ouverte au moment de l'envoi. */
'use strict';
const CAH = (() => {
  const $q = s => document.querySelector(s);
  const M = () => window.AC;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const relais = () => (local && new URLSearchParams(location.search).get('ws')) || WS;   // essai local seulement
  const salle = code => 'c24' + code;
  const sujet = code => M().DEPOT.sujetEntetes(salle(code));
  const Mo = n => (n / 1048576).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' Mo';
  const quand = d => new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const memeJour = d => new Date(d).toDateString() === new Date().toDateString();
  const jours = [1, 2];

  /* ================= Joueur ================= */
  const cleEnvoi = j => 'qz_cah_' + S.code + '_' + S.key + '_' + j;
  let enCours = false;

  async function recompresser(octets, type) {
    let img;
    try { img = await createImageBitmap(new Blob([octets], { type })); } catch (e) { return null; }
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
    let transparente = false;
    if (type === 'image/png') { const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { transparente = true; break; } }
    const sortie = transparente ? 'image/png' : 'image/jpeg';
    const b = await new Promise(ok => c.toBlob(ok, sortie, 0.8));
    return b ? { octets: new Uint8Array(await b.arrayBuffer()), ext: transparente ? 'png' : 'jpg' } : null;
  }

  function etatJoueur(j) {
    const e = lsGet(cleEnvoi(j), null);
    if (!e) return '● pas encore envoyé';
    return `✓ envoyé le ${quand(e.date)} · ${esc(e.fichier)} · ${Mo(e.taille)}`;
  }
  function ouvrirJoueur() {
    if (APERCU) return;
    MOD = 'cahj';
    $q('#mod').innerHTML = `<div class="modal"><div role="dialog" aria-label="Mon cahier" style="max-width:640px"><h2>Mon cahier d’exercices</h2>
      ${jours.map(j => `<div class="card"><h3>Jour ${j}</h3><p><a href="cahiers/Cahier_MITRE_jour${j}.docx" download><b>⬇ Télécharger le cahier du jour ${j}</b></a></p>
        <p id="cse${j}">${etatJoueur(j)}</p>
        <p><label>Envoyer mon cahier (fichier Word .docx) <input type="file" id="cf${j}" accept=".docx" style="width:100%"></label></p>
        <button onclick="CAH.envoyer(${j})">Envoyer mon cahier du jour ${j}</button> <span id="csp${j}" role="status"></span></div>`).join('')}
      <p style="color:var(--m)">Les images sont allégées avant l’envoi ; votre fichier d’origine ne change pas. Vous pouvez le remplacer jusqu’à la fin de la journée.</p>
      <button class="s" onclick="closeMod()">Fermer</button></div></div>`;
  }
  async function envoyer(j) {
    if (APERCU || enCours) return;
    const dire = t => { const e = $q('#csp' + j); if (e) e.textContent = t; };
    const f = $q('#cf' + j).files[0], avantEnvoi = lsGet(cleEnvoi(j), null);
    if (!f) return dire('✗ Choisissez d’abord votre fichier.');
    if (!/\.docx$/i.test(f.name)) return dire('✗ Seul un fichier Word (.docx) est accepté.');
    if (avantEnvoi && !memeJour(avantEnvoi.premier)) return dire('✗ Le délai de remplacement est passé. Voyez votre enseignant.');
    if (f.size > 200 * 1048576) return dire('✗ Fichier de ' + Mo(f.size) + ' : trop lourd. Remettez-le par clé USB.');
    enCours = true;
    try {
      dire('Préparation du fichier…');
      const r = await M().ALLEGER.alleger(new Uint8Array(await f.arrayBuffer()), recompresser);
      if (r.apres > M().DEPOT.MAX_OCTETS) return dire(`✗ Encore ${Mo(r.apres)} après allègement (maximum ${Mo(M().DEPOT.MAX_OCTETS)}). Remettez-le à l’enseignant par clé USB.`);
      const c = await M().ENVELOPPE.chiffrer(r.octets), pub = await M().ENVELOPPE.clesPubliques(window.TOUR_PUB);
      const fid = Array.from(crypto.getRandomValues(new Uint8Array(10)), x => (x % 36).toString(36)).join('');
      const n = M().DEPOT.decouper(c.ct).length, date = Date.now();
      const entete = await M().ENVELOPPE.sceller(pub, { code: S.code, jour: j, pseudo: S.nom, prenom: lsGet('qz_pre', ''), nom: lsGet('qz_fam', ''), fichier: f.name, fid, n, cle: c.cle, iv: c.iv, taille: r.apres, avant: r.avant, date });
      await M().DEPOT.deposer({ base: relais(), sid: salle(S.code), fid, ct: c.ct, entete, progres: (a, b) => dire('Envoi : ' + Math.round(100 * a / b) + ' %') });
      lsSet(cleEnvoi(j), { date, premier: avantEnvoi ? avantEnvoi.premier : date, taille: r.apres, fichier: f.name, fid, n });
      const e = $q('#cse' + j); if (e) e.innerHTML = etatJoueur(j);
      dire(r.apres < r.avant ? `✓ Envoyé. Allégé de ${Mo(r.avant)} à ${Mo(r.apres)}.` : '✓ Envoyé.');
      if (avantEnvoi) M().DEPOT.effacer({ base: relais(), sid: salle(S.code), fichiers: [{ fid: avantEnvoi.fid, n: avantEnvoi.n }] }).catch(() => {});
    } catch (e) { dire('✗ Envoi impossible : ' + e.message + '. Réessayez.'); }
    finally { enCours = false; }
  }

  /* ================= Tour de contrôle ================= */
  const recus = new Map();           // « personne|jour » → en-tête le plus récent
  let code = '', ws = null, liaison = false, emet = null;
  const personne = (p, n, pseudo) => norm((p + ' ' + n).trim() || pseudo);
  function surveiller(c) {
    if (code === c) return;
    code = c; recus.clear(); if (ws) { ws.onclose = null; ws.close(); } emet = M().SUIVI.emetteur(c + '-cah'); brancher();
  }
  function brancher() {
    const c = code;
    try { ws = new WebSocket(relais() + '?room=' + salle(c)); } catch (e) { return setTimeout(brancher, 5000); }
    let ping = null;
    ws.onopen = () => { liaison = true; ws.send(JSON.stringify({ a: 'sub', t: sujet(c), since: 0 })); ping = setInterval(() => ws.send('ping'), 25000); maj(); };
    ws.onmessage = async e => {
      let m, x; try { m = JSON.parse(e.data); x = JSON.parse(m.m); } catch (er) { return; }
      const h = await M().ENVELOPPE.desceller(SIG, x);
      if (!h || h.code !== c || c !== code || !jours.includes(h.jour)) return;
      const k = personne(h.prenom, h.nom, h.pseudo) + '|' + h.jour, a = recus.get(k);
      if (!a || h.date > a.date) { recus.set(k, h); maj(); }
    };
    ws.onclose = () => { clearInterval(ping); liaison = false; maj(); if (c === code) setTimeout(brancher, 5000); };
  }
  function etudiants() {
    const l = new Map();
    for (const p of Object.values(G.pl)) l.set(personne(p.fn || '', p.ln || '', p.nom), { prenom: p.fn || '', nom: p.ln || '', pseudo: p.nom, av: AVS[p.av] || '' });
    for (const h of recus.values()) { const k = personne(h.prenom, h.nom, h.pseudo); if (!l.has(k)) l.set(k, { prenom: h.prenom, nom: h.nom, pseudo: h.pseudo, av: '' }); }
    return [...l].map(([k, v]) => Object.assign(v, { k, r: jours.map(j => recus.get(k + '|' + j)) }))
      .sort((a, b) => a.r.filter(Boolean).length - b.r.filter(Boolean).length || (a.nom || a.pseudo).localeCompare(b.nom || b.pseudo, 'fr'));
  }
  function publierSuivi() {
    if (!emet || !G || !G.cah) return;
    const j = G.cah, l = etudiants().map(x => ({ av: x.av, prenom: x.prenom || x.pseudo, nom: x.nom, ok: !!x.r[j - 1], mention: x.r[j - 1] ? '✓ reçu' : '● en attente' }))
      .sort((a, b) => a.ok - b.ok);
    emet.envoyer({ cle: 'cah' + j, tot: l.filter(x => x.ok).length + ' cahier(s) reçu(s) sur ' + l.length, l });
  }
  function maj() {
    publierSuivi();
    const b = $q('#cahn'); if (b) b.textContent = 'Cahiers (' + recus.size + ' reçu' + (recus.size > 1 ? 's' : '') + ')';
    const z = $q('#cahl'); if (!z) return;
    $q('#cahw').textContent = liaison ? '● relais connecté' : '▲ relais non joint : nouvelle tentative…';
    const cel = h => h ? `✓ reçu ${quand(h.date)} · ${Mo(h.taille)}` : '● en attente';
    z.innerHTML = etudiants().map(x => `<tr><td>${x.av} ${esc((x.prenom + ' ' + x.nom).trim() || '—')}</td><td>${esc(x.pseudo)}</td><td>${cel(x.r[0])}</td><td>${cel(x.r[1])}</td></tr>`).join('') || '<tr><td colspan="4"><i>Aucun étudiant ni cahier pour le moment.</i></td></tr>';
  }
  function ouvrirTDC() {
    MOD = 'caht';
    $q('#mod').innerHTML = `<div class="modal"><div role="dialog" aria-label="Cahiers reçus" style="max-width:900px;max-height:90vh;overflow:auto"><h2>Cahiers reçus</h2><p id="cahw"></p>
      <table><thead><tr><th>Étudiant</th><th>Pseudo</th><th>Jour 1</th><th>Jour 2</th></tr></thead><tbody id="cahl"></tbody></table>
      <div class="row" style="margin-top:10px"><button onclick="CAH.recuperer()">Récupérer tous les cahiers (ZIP)</button><span id="cahr" role="status"></span></div>
      <p>Écran projeté : ${[1, 2].map(j => `<button class="s sm" onclick="CAH.projeter(${j})">Suivi du jour ${j}</button>`).join(' ')} <button class="s sm" onclick="CAH.projeter(0)">Masquer</button> <span id="cahp">${G.cah ? '● jour ' + G.cah + ' affiché' : ''}</span></p>
      <p style="color:var(--m)">⚠ Récupérez les cahiers sans tarder : le relais les efface après 90 jours sans activité.</p>
      <button class="s" onclick="closeMod()">Fermer</button></div></div>`;
    maj();
  }
  function projeter(j) { G.cah = j; pubState(); publierSuivi(); const e = $q('#cahp'); if (e) e.textContent = j ? '● jour ' + j + ' affiché' : ''; }
  async function recuperer() {
    const dire = t => { const e = $q('#cahr'); if (e) e.textContent = t; };
    const l = [...recus.values()];
    if (!l.length) return dire('● Aucun cahier à récupérer.');
    const fichiers = [], rates = [], noms = new Set();
    for (let i = 0; i < l.length; i++) {
      const h = l[i]; dire(`Récupération ${i + 1} / ${l.length}…`);
      try {
        const ct = await M().DEPOT.lire({ base: relais(), sid: salle(code), fid: h.fid, n: h.n });
        if (!ct) throw new Error('incomplet');
        const data = await M().ENVELOPPE.dechiffrerOctets({ cle: h.cle, iv: h.iv, ct });
        let nom = M().LIVRABLES.nomFichierEnvoi({ nom: h.nom || h.pseudo, prenom: h.prenom || h.pseudo, jeu: '24', livrable: 'cahier-jour' + h.jour, date: h.date, nomOriginal: 'a.docx' });
        while (noms.has(nom)) nom = nom.replace(/\.docx$/, '-bis.docx');
        noms.add(nom); fichiers.push({ name: nom, data });
      } catch (e) { rates.push((h.prenom + ' ' + h.nom).trim() || h.pseudo); }
    }
    if (fichiers.length) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([window.JeuxLiveExport.zipStore(fichiers)], { type: 'application/zip' }));
      a.download = '24-cahiers-' + new Date().toISOString().slice(0, 10) + '.zip'; a.click();
    }
    dire(`✓ ${fichiers.length} cahier(s) dans le ZIP.` + (rates.length ? ' ✗ Non récupéré(s) : ' + rates.join(', ') + '.' : ''));
  }
  return { n: () => recus.size, ouvrirJoueur, envoyer, surveiller, maj, ouvrirTDC, projeter, recuperer };
})();
