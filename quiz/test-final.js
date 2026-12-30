/* © 2026 SAS BELM DEVELOPPEMENT. Tous droits réservés.
   Jeu 24 · écrans du test final (règle 33). Tirage, barème, correction et export viennent du moteur commun.
   Utilise les fonctions de la page (A, G, S, H, C, esc, pubState, drawBar…) au moment de l'appel. */
'use strict';
const TF24 = (() => {
  const TE = () => window.AC.TEST, BI = () => window.AC.BILAN, N = 50;
  let banque = null, chargement = null, cle = null;
  const $q = s => document.querySelector(s);
  const charger = () => chargement || (chargement = fetch('banque-test.json').then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(b => (banque = b.q)).catch(() => { chargement = null; return null; }));
  const tirages = {};
  const tirage = t => tirages[t.g] || (tirages[t.g] = TE().tirer(banque.filter(q => q.jour === t.j), t.g));
  const choix = (t, k) => TE().choixEtudiant(tirage(t), t.g + '|' + k);

  /* ---------- Clé (tour de contrôle seulement) ---------- */
  async function chargerCle(code) {
    try {
      const j = window.ENC_TEST, u = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
      const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: u(j.salt), iterations: j.it, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      cle = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u(j.iv) }, k, u(j.ct))));
    } catch (e) { cle = null; }
  }

  /* ---------- Tour de contrôle ---------- */
  let T = null;                       // séance de test affichée : { j, g, e, etat, exporte }
  const cleLS = j => 'qz_tf_' + G.code + '_' + j;
  const vide = () => ({ joueurs: new Map(), valides: new Map(), enCours: new Map(), enAttente: new Map() });
  function garder() {
    if (!T) return;
    lsSet(cleLS(T.j), { j: T.j, g: T.g, e: T.e, exporte: T.exporte, auto: [...T.auto],
      joueurs: [...T.etat.joueurs], valides: [...T.etat.valides], enCours: [...T.etat.enCours] });
  }
  function relire(j) {
    const s = lsGet(cleLS(j), null);
    if (!s) return null;
    const etat = vide(); etat.joueurs = new Map(s.joueurs); etat.valides = new Map(s.valides); etat.enCours = new Map(s.enCours);
    return { j: s.j, g: s.g, e: s.e, exporte: s.exporte, auto: new Set(s.auto || []), etat };
  }
  function inscrire() {                // reporte les joueurs connectés dans la séance de test
    if (!T) return false;
    let n = false;
    for (const k of Object.keys(G.pl)) {
      const p = G.pl[k], a = T.etat.joueurs.get(k);
      const v = { pid: k, n: p.nom, av: p.av, nom: p.ln || (a && a.nom) || '', prenom: p.fn || (a && a.prenom) || '' };
      if (!a || a.nom !== v.nom || a.prenom !== v.prenom || a.n !== v.n || a.av !== v.av) { T.etat.joueurs.set(k, v); n = true; }
    }
    if (n) garder();
    return n;
  }
  async function ouvrir(j) {
    if (!(await charger())) { alert('✗ Banque du test introuvable (banque-test.json). Vérifiez la connexion puis recommencez.'); return; }
    T = relire(j) || { j, g: G.code + '|J' + j + '|' + Date.now(), e: 'ouvert', exporte: false, auto: new Set(), etat: vide() };
    G.phase = 'test'; inscrire(); garder(); pubState(); vueTDC();
  }
  function cloturer() {
    if (!T || T.e === 'clos') return;
    // À la clôture, les réponses en cours sont prises telles quelles ; une réouverture les rend de nouveau modifiables.
    for (const [k, rep] of T.etat.enCours) { T.etat.valides.set(k, rep); T.auto.add(k); }
    T.etat.enCours.clear(); T.e = 'clos'; garder(); pubState(); vueTDC();
  }
  function rouvrir() {
    if (!T) return;
    for (const k of T.auto) { const r = T.etat.valides.get(k); if (r) { T.etat.enCours.set(k, r); T.etat.valides.delete(k); } }
    T.auto.clear(); T.e = 'ouvert'; T.exporte = false; garder(); pubState(); vueTDC();
  }
  function recevoir(m) {
    const k = norm(m.nom);
    if (!T || m.g !== T.g || !k) return;
    if (T.e === 'clos') return;
    if (!T.etat.joueurs.has(k)) T.etat.joueurs.set(k, { pid: k, n: String(m.nom).slice(0, 24), nom: '', prenom: '' });
    if (BI().appliquer(T.etat, { k: m.v ? 'V' : 'E', rep: m.rep }, k)) { T.exporte = false; garder(); }
    if (G.phase === 'test') { majListe(); pubSoon(); }
  }
  const lignes = () => [...T.etat.joueurs.values()].map(p => {
    const fini = T.etat.valides.has(p.pid), rep = fini ? T.etat.valides.get(p.pid) : T.etat.enCours.get(p.pid) || {};
    return { p, fini, n: Object.keys(rep).length };
  }).sort((a, b) => a.fini - b.fini || a.p.n.localeCompare(b.p.n, 'fr'));
  function publier() {                // état diffusé : pseudos et avancement seulement, jamais les réponses
    return T ? { j: T.j, g: T.g, e: T.e, st: lignes().map(x => [x.p.n, x.fini ? 1 : 0, x.p.av, x.p.pid]) } : null;
  }
  function majListe() {
    const e = $q('#tfl'); if (!e || !T) return;
    inscrire();
    const l = lignes();
    const S2 = window.AC.SUIVI, ls = S2.lignes(l.map(x => ({ pid: x.p.pid, nom: x.p.nom, prenom: x.p.prenom || (x.p.nom ? '' : x.p.n), av: AVS[x.p.av] || '' })), pid => T.etat.valides.has(pid), 'test');
    emettreSuivi({ cle: 'tf', tot: S2.total(ls, 'test'), l: S2.pourProjection(ls) });
    $q('#tfn').textContent = l.filter(x => x.fini).length + ' test(s) terminé(s) sur ' + l.length;
    e.innerHTML = l.map(x => `<tr><td>${AVS[x.p.av] || ''} ${esc((x.p.prenom + ' ' + x.p.nom).trim() || '—')}</td><td>${esc(x.p.n)}</td><td>${x.fini ? '✓ terminé' : '● en cours'}</td><td>${x.n} / ${N}</td></tr>`).join('') || '<tr><td colspan="4"><i>En attente des étudiants…</i></td></tr>';
  }
  function vueTDC() {
    A.innerHTML = `<h1>Test final · Jour ${T.j}</h1><div class="card"><p><b>${N} questions</b>, sans minuteur. Barème : +1, −1/3, « Je ne sais pas » 0. Seuil 10 / 20. ${T.e === 'clos' ? '<b>■ Test clos.</b>' : '<b>● Test ouvert.</b>'}</p>
      <p>${cle ? '✓ Clé de correction chargée' : '✗ Clé de correction absente : rouvrez la tour avec le lien du document enseignant'}</p><h2 id="tfn"></h2>
      <table><thead><tr><th>Étudiant</th><th>Pseudo</th><th>État</th><th>Réponses</th></tr></thead><tbody id="tfl"></tbody></table></div>
      <div class="row">${T.e === 'clos' ? '<button class="s" onclick="TF24.rouvrir()">Rouvrir le test</button>' : '<button onclick="TF24.cloturer()">Clore le test</button>'}
      <button onclick="TF24.exporter()">Exporter le test (ZIP Excel)</button><button class="s" onclick="TF24.quitter()">Retour à l’accueil de la tour</button><button class="s" onclick="askNew()">Nouvelle partie</button></div>`;
    majListe(); slideBanner();
  }
  function quitter() { G.phase = 'lobby'; pubState(); lobby(); }
  const aTest = () => !!(T || [1, 2].some(j => relire(j)));
  async function exporter() {
    if (!(await charger())) return;
    if (!T) T = relire(2) || relire(1);
    if (!T) return;
    inscrire();
    const pool = banque.filter(q => q.jour === T.j);
    const joueurs = [...T.etat.joueurs.values()].map(p => {
      const fini = T.etat.valides.has(p.pid);
      return Object.assign({}, p, { statut: fini ? 'terminé' : 'en cours', rep: (fini ? T.etat.valides.get(p.pid) : T.etat.enCours.get(p.pid)) || {} });
    });
    const d = new Date(), jour = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const sea = paquetSeance(), dc = donneesCours();
    const k = window.JeuxLiveExport.paquetTestFinal({ cours: dc.cours, extras: sea.fichiers, numero: '24', titre: 'MITRE · test final jour ' + T.j, date: jour, seuil: TE().SEUIL,
      qs: tirage(T), banque: pool, cle, joueurs, tirageDe: pid => choix(T, pid),
      corriger: j => {
        const c = BI().corrigerEtudiant({ rep: j.rep, tirage: choix(T, j.pid), cle, banque: pool });
        return { erreurs: c.erreurs, score: c.r && { note: c.r.note, b: c.r.bonnes, m: c.r.mauvaises, s: c.r.blanches } };
      } });
    if (k.erreur) { alert('✗ ' + k.erreur); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([k.zip], { type: 'application/zip' })); a.download = k.nomZip; a.click();
    T.exporte = true; garder();
  }
  const aExporter = () => [1, 2].some(j => { const s = relire(j); return s && !s.exporte && (s.etat.valides.size || s.etat.enCours.size); });
  function effacer() { [1, 2].forEach(j => { try { localStorage.removeItem(cleLS(j)); } catch (e) {} }); T = null; }
  /* Le test ne s'ouvre et ne se clôt que par les boutons de la tour, jamais par une diapo. */
  const ouvert = () => !!(G && G.phase === 'test' && T && T.e !== 'clos');
  function demanderOuvrir(j) {
    if (G.phase === 'test' && T && T.j === j) return vueTDC();
    const deja = relire(j), autre = ouvert() ? T.j : 0;
    MOD = 'tfo';
    $q('#mod').innerHTML = `<div class="modal"><div role="dialog" aria-label="Test final jour ${j}"><h2>Test final jour ${j}</h2>
      <p>${deja && deja.e === 'clos' ? '■ Ce test est déjà clos : il s’affiche avec ses réponses, sans se rouvrir.' : '⚠ Les ' + N + ' questions vont s’afficher sur tous les écrans joueurs connectés.'}</p>
      ${autre ? `<p>▲ Le test du jour ${autre} est encore ouvert : ses réponses sont gardées, mais les joueurs passent au jour ${j}.</p>` : ''}
      <div class="row"><button onclick="closeMod();TF24.ouvrir(${j})">Oui, afficher le test du jour ${j}</button><button class="s" onclick="closeMod()">Annuler</button></div></div></div>`;
  }
  function banniere() {
    const g = G.slide && G.slide.g;
    if (ouvert()) return `<b>▲ Test final · Jour ${T.j} ouvert</b> <span style="color:var(--m)">les diapos n’ouvrent plus rien tant que le test n’est pas clos</span>`;
    if (g === 'TEST') return '<b>▲ Page du test final</b> <span>rien ne s’ouvre seul : utilisez « Test final jour 1 » ou « jour 2 » en haut</span>';
    if (g === 'TEST:c') return '<b>▲ Page de résultats du test</b> <span>pour clore : « Clore le test »</span>';
    return '';
  }

  /* ---------- Écran projeté ---------- */
  function vueProjection(t, code) {
    const fin = t.st.filter(x => x[1]).length;
    A.innerHTML = `<div class="row" style="justify-content:space-between"><h1 style="margin:0">Test final · Jour ${t.j}</h1><span class="chip">code ${esc(code)}</span></div>
      <div class="card"><h2>${fin} terminé(s) sur ${t.st.length} · ${t.e === 'clos' ? '■ test clos' : '● test ouvert'}</h2><p>${N} questions, sans minuteur, sur votre PC.</p>
      ${t.st.map(x => `<span class="chip" style="font-size:22px">${AVS[x[2]] || ''} ${esc(x[0])} · ${x[1] ? '✓ terminé' : '● en cours'}</span>`).join(' ')}</div>`;
  }

  /* ---------- Joueur ---------- */
  let J = null, envoiT = null, vu = '';
  const cleJ = () => 'qz_ans_' + S.code + '_' + S.key + '_tf_' + J.g;
  const sauver = () => lsSet(cleJ(), { rep: J.rep, fini: J.fini, i: J.i });
  function envoyer() {
    if (APERCU || !J || !C) return;
    J.envoi = Date.now();
    C.pub('qz' + S.code + 'u', { t: 'tf', nom: S.nom, g: J.g, rep: J.rep, v: J.fini ? 1 : 0 });
  }
  function joueur(t) {
    if (!banque) { st('<div class="card"><h2>Test final</h2><p>Chargement des questions…</p></div>'); charger().then(b => { if (b && S.st && S.st.tf) joueur(S.st.tf); else if (!b) st('<div class="card"><p>✗ Questions non chargées.</p><button onclick="render()">Réessayer</button></div>'); }); return; }
    if (!J || J.g !== t.g || J.k !== S.key) {
      J = { g: t.g, j: t.j, k: S.key, rep: {}, fini: false, i: 0, envoi: 0 };
      const s = lsGet(cleJ(), null); if (s) Object.assign(J, s);
      J.ch = choix(t, S.key); vu = '';
      if (Object.keys(J.rep).length || J.fini) envoyer();
    }
    // La tour n'a pas encore noté la validation : on la renvoie (au plus toutes les 5 s).
    const moi = t.st.find(x => x[3] === S.key);
    if (J.fini && t.e === 'ouvert' && !(moi && moi[1]) && Date.now() - J.envoi > 5000) envoyer();
    const sig = [J.g, J.i, J.fini, t.e].join('|');
    if (sig === vu && $q('#tfj')) return;
    vu = sig;
    const n = J.ch.length, faites = Object.keys(J.rep).length;
    if (J.fini || t.e === 'clos') return st(`<div id="tfj" class="ban n">✓ ${J.fini ? 'Test validé' : 'Test clos'}<small>${faites} réponse(s) sur ${n}. Vos résultats seront communiqués par l’enseignant.</small></div>`);
    const q = J.ch[J.i], r = J.rep[q.num];
    const opt = (v, lettre, texte) => `<button class="opt ${r === v ? 'sel' : ''}" onclick="TF24.choisir(${v === 'nsp' ? "'nsp'" : v})"><div class="lt">${lettre}</div><div class="tx">${r === v ? '● ' : ''}${esc(texte)}</div></button>`;
    st(`<div id="tfj"><div class="qbn">Test final · Jour ${J.j} · question ${J.i + 1} / ${n}</div><div class="pb"><i style="width:${100 * faites / n}%"></i></div>
      <div style="color:var(--m)">+1 bonne réponse · −1/3 mauvaise · « Je ne sais pas » 0 · pas de minuteur</div>
      <div class="q" style="font-size:24px">${esc(q.enonce)}</div>${q.perm.map((p, i) => opt(i, 'ABCD'[i], q.propositions[p])).join('')}${opt('nsp', '?', 'Je ne sais pas')}
      <div class="row" style="margin-top:10px"><button class="s" onclick="TF24.aller(${J.i - 1})" ${J.i ? '' : 'disabled'}>◀ Précédente</button><button class="s" onclick="TF24.aller(${J.i + 1})" ${J.i < n - 1 ? '' : 'disabled'}>Suivante ▶</button></div>
      <div class="card"><p>${faites} / ${n} répondues (✓)</p><div class="row">${J.ch.map((c, i) => `<button class="${i === J.i ? '' : 's'} sm" style="min-width:56px" onclick="TF24.aller(${i})">${i + 1}${J.rep[c.num] === undefined ? '' : ' ✓'}</button>`).join('')}</div>
      <p><button onclick="TF24.demander()">Valider le test</button></p></div></div>`);
  }
  function redessiner() { vu = ''; joueur(S.st.tf); }
  function choisir(v) {
    if (APERCU || !J || J.fini) return;
    J.rep[J.ch[J.i].num] = v; sauver(); redessiner();
    clearTimeout(envoiT); envoiT = setTimeout(envoyer, 1200);
  }
  function aller(i) { if (!J || i < 0 || i >= J.ch.length) return; J.i = i; sauver(); redessiner(); window.scrollTo(0, 0); }
  function demander() {
    const reste = J.ch.map((c, i) => J.rep[c.num] === undefined ? i + 1 : 0).filter(Boolean);
    MOD = 'tf';
    $q('#mod').innerHTML = `<div class="modal"><div role="dialog" aria-label="Valider le test"><h2>Valider le test</h2><p>⚠ La validation est <b>définitive</b>.</p>
      <p>${reste.length ? '▲ ' + reste.length + ' question(s) sans réponse : ' + reste.join(', ') : '✓ Toutes les questions ont une réponse.'}</p>
      <div class="row"><button onclick="TF24.valider()">Oui, valider définitivement</button><button class="s" onclick="closeMod()">Revenir au test</button></div></div></div>`;
  }
  function valider() { closeMod(); if (APERCU || !J) return; clearTimeout(envoiT); J.fini = true; sauver(); envoyer(); redessiner(); }
  /* Après « Nouvelle partie », l'état local du joueur repart de zéro. */
  function oublier() { J = null; vu = ''; }

  return { aTest, chargerCle, ouvrir, cloturer, rouvrir, recevoir, publier, inscrire, majListe, quitter, exporter, aExporter, effacer, banniere, ouvert, demanderOuvrir,
    vueTDC, vueProjection, joueur, choisir, aller, demander, valider, oublier };
})();
