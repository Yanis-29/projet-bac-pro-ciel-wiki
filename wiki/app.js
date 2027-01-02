(() => {
  const $ = s => document.querySelector(s);
  const nav = $('#nav'), doc = $('#doc'), pager = $('#pager'), banner = $('#banner'), side = $('#side'), root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Stockage du navigateur, avec repli en mémoire s'il est indisponible
  const area = a => {
    const m = {};
    return {
      get: k => { try { return window[a].getItem(k); } catch (e) { return m[k] === undefined ? null : m[k]; } },
      set: (k, v) => { try { window[a].setItem(k, v); } catch (e) { m[k] = v; } }
    };
  };
  const ls = area('localStorage'), ss = area('sessionStorage');
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const date = s => new Date(s * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const heure = s => new Date(s * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const pad = n => String(n).padStart(2, '0');
  const NIVS = ['debutant', 'intermediaire', 'avance'], NIVN = ['Débutant', 'Intermédiaire', 'Avancé'];
  // Une couleur par cours : choisie dans l'administration, déduite de l'identifiant pour les anciens cours
  const PAL = ['#3f8fd2', '#2a9d8f', '#e9a23b', '#e76f51', '#7b6cc4', '#5aa469', '#c75b7a'];
  const hash = s => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const idx = c => (Number.isInteger(c.couleur) ? c.couleur : hash(c.id)) % PAL.length;
  const col = c => PAL[idx(c)];
  const copy = t => (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).catch(() => {
    const a = document.createElement('textarea');
    a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
  });
  const lireFichier = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsText(f); });
  const toast = t => {
    const e = document.createElement('div');
    e.className = 'toast'; e.textContent = t;
    document.body.append(e);
    if (calm) { setTimeout(() => e.remove(), 2200); return; }
    e.animate([{ opacity: 0, transform: 'translate(-50%,12px)' }, { opacity: 1, transform: 'translate(-50%,0)' }], { duration: 250, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => { e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).onfinish = () => e.remove(); }, 2000);
  };

  // Boîte de dialogue intégrée : les fenêtres natives alert et prompt sont bloquées dans certains contextes.
  // champs: [{ champ, defaut, secret, multi, max }] renvoie la liste des valeurs ; l'ancienne forme (champ, defaut, secret, multi) renvoie un texte.
  // boutons: [[valeur, libellé]] : « true » renvoie les champs, null correspond à l'annulation.
  const dlg = (titre, o = {}) => new Promise(res => {
    const e = document.createElement('div'), avant = document.activeElement;
    e.className = 'dlg';
    e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', titre);
    const champs = o.choix ? [] : o.champs || (o.multi ? [{ champ: o.champ || '', defaut: o.defaut, multi: true }] : o.champ ? [{ champ: o.champ, defaut: o.defaut, secret: o.secret }] : []);
    const champ = c => c.multi
      ? '<textarea maxlength="' + (c.max || 1000) + '" placeholder="' + esc(c.champ || '') + '" aria-label="' + esc(c.champ || titre) + '">' + esc(c.defaut || '') + '</textarea>'
      : '<input' + (c.secret ? ' type="password"' : '') + (c.max ? ' maxlength="' + c.max + '"' : '') + ' value="' + esc(c.defaut || '') + '" placeholder="' + esc(c.champ) + '" aria-label="' + esc(c.champ) + '" autocomplete="off">';
    const boutons = o.boutons || [[true, o.ok || 'Valider']].concat(o.annuler === false ? [] : [[null, 'Annuler']]);
    e.innerHTML = '<div class="frm"><p>' + esc(titre) + '</p>' + (o.texte ? '<p class="sous">' + esc(o.texte) + '</p>' : '') +
      (o.choix ? '<select aria-label="' + esc(titre) + '">' + o.choix.map(x => '<option value="' + esc(x[0]) + '">' + esc(x[1]) + '</option>').join('') + '</select>' : champs.map(champ).join('')) +
      '<div class="actions">' + boutons.map((b, k) => '<button type="button" data-b="' + k + '"' + (k === 0 ? ' class="pri"' : '') + '>' + esc(b[1]) + '</button>').join('') + '</div></div>';
    document.body.append(e);
    const zones = [...e.querySelectorAll('input,select,textarea')];
    const valeur = () => o.champs ? zones.map(z => z.value) : zones[0] ? zones[0].value : true;
    const fin = v => { e.remove(); if (avant && avant.focus) avant.focus(); res(v); };
    (zones[0] || e.querySelector('button')).focus();
    e.querySelectorAll('[data-b]').forEach(bt => { bt.onclick = () => { const b = boutons[+bt.dataset.b]; fin(b[0] === true ? valeur() : b[0]); }; });
    e.onkeydown = ev => {
      if (ev.key === 'Escape') fin(null);
      else if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') {
        ev.preventDefault();
        const k = zones.indexOf(ev.target);
        if (k < zones.length - 1) zones[k + 1].focus(); else fin(valeur());
      } else if (ev.key === 'Tab') {   // le focus reste dans la boîte
        const f = [...e.querySelectorAll('input,select,textarea,button')], k = f.indexOf(document.activeElement);
        if (ev.shiftKey && k <= 0) { ev.preventDefault(); f[f.length - 1].focus(); }
        else if (!ev.shiftKey && k === f.length - 1) { ev.preventDefault(); f[0].focus(); }
      }
    };
  });
  const info = t => dlg(t, { annuler: false, ok: 'Fermer' });

  // Coloration syntaxique légère : commentaires, chaînes, nombres et mots-clés courants
  const hl = (s, lang) => {
    if (/^(markdown|md|text|txt)$/.test(lang || '')) return esc(s);   // ces blocs montrent du texte brut : pas de coloration
    const re = /(#.*|\/\/.*|\/\*[\s\S]*?\*\/|--\s.*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(\d+(?:\.\d+)?)\b|\b(def|class|return|if|elif|else|for|while|in|not|and|or|is|import|from|as|try|except|finally|with|lambda|pass|break|continue|function|const|let|var|new|this|echo|public|private|static|void|int|float|string|bool|char|switch|case|do|then|fi|done|SELECT|FROM|WHERE|INSERT|INTO|UPDATE|DELETE|JOIN|ORDER|BY|GROUP|CREATE|TABLE|VALUES|AND|OR|NOT|None|True|False|true|false|null|NULL)\b/g;
    let out = '', last = 0, m;
    while ((m = re.exec(s))) {
      out += esc(s.slice(last, m.index)) + '<span class="' + (m[1] ? 'tc' : m[2] ? 'ts' : m[3] ? 'tn' : 'tk') + '">' + esc(m[0]) + '</span>';
      last = re.lastIndex;
    }
    return out + esc(s.slice(last));
  };
  // Mise en forme des leçons : tout le texte est échappé avant d'être interprété, seules des classes prévues sont possibles
  const STY = ['petit', 'grand', 'tres-grand', 'sans', 'serif', 'arrondie', 'manuscrit', 'mono', 'rouge', 'orange', 'jaune', 'vert', 'bleu', 'violet', 'rose', 'gris', 'fond-jaune', 'fond-vert', 'fond-rose', 'fond-bleu', 'fond-orange'];
  const inline = s => {
    const codes = [], liens = [];
    let t = esc(s).replace(/`([^`]+)`/g, (m, c) => { codes.push(c); return '\uE000' + (codes.length - 1) + '\uE001'; })
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, x, u) => { liens.push('<a href="' + u + '" target="_blank" rel="noopener">' + x + '</a>'); return '\uE002' + (liens.length - 1) + '\uE003'; });
    for (let k = 0, av = ''; k < 5 && av !== t; k++) {   // {{police,taille,couleur|texte}}, imbriquable
      av = t;
      t = t.replace(/\{\{([a-z,-]+)\|([^{}]+)\}\}/g, (m, o, x) => { const c = o.split(',').filter(v => STY.includes(v)).map(v => 'x-' + v); return c.length ? '<span class="' + c.join(' ') + '">' + x + '</span>' : x; });
    }
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/~~([^~]+)~~/g, '<s>$1</s>').replace(/__([^_]+)__/g, '<u>$1</u>');
    return t.replace(/\uE002(\d+)\uE003/g, (m, i) => liens[+i] || '').replace(/\uE000(\d+)\uE001/g, (m, i) => '<code>' + (codes[+i] || '') + '</code>');
  };
  const IMG = /^!\[([^\]]*)\]\(((?:https?:\/\/|uploads\/)[^\s)]+|data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+\/=]+)\)$/;
  const SEP = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
  const TERM = ['bash', 'sh', 'shell', 'cmd', 'powershell', 'terminal'];
  const cases = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const copieBtn = '<button type="button" class="copy" data-cp>Copier</button>';
  const md = src => {
    const L = src.replace(/\r/g, '').split('\n'), out = [];
    let i = 0;
    const take = re => { const b = []; while (i < L.length && re.test(L[i])) b.push(L[i++].replace(re, '')); return b; };
    while (i < L.length) {
      const l = L[i], f = l.match(/^```(\S*)[ \t]*(.*)$/);
      if (f) {
        // Bloc de code : "```langage titre" ; en-tête avec bouton Copier
        const b = []; i++;
        while (i < L.length && !/^```\s*$/.test(L[i])) b.push(L[i++]);
        i++;
        const lang = f[1].toLowerCase().slice(0, 20), nom = f[2].trim().slice(0, 60);
        out.push('<div class="cb"><div class="cb-h"><span>' + esc(TERM.includes(lang) ? 'Terminal' : lang || 'Code') + '</span>' + (nom ? '<b>' + esc(nom) + '</b>' : '') + copieBtn + '</div><pre><code>' + hl(b.join('\n'), lang) + '</code></pre></div>');
      } else if (/^#{1,3} /.test(l)) { const h = /^### /.test(l) ? 3 : 2; out.push('<h' + h + '>' + inline(l.replace(/^#+ /, '')) + '</h' + h + '>'); i++; }
      else if (IMG.test(l)) {
        const m = l.match(IMG);
        out.push('<figure><img src="' + esc(m[2]) + '" alt="' + esc(m[1]) + '" loading="lazy">' + (m[1] ? '<figcaption>' + esc(m[1]) + '</figcaption>' : '') + '</figure>'); i++;
      } else if (/^@@ /.test(l)) { out.push('<div class="cp"><code class="cp-t">' + esc(l.slice(3)) + '</code>' + copieBtn + '</div>'); i++; }
      else if (/^-{3,}\s*$/.test(l)) { out.push('<hr>'); i++; }
      else if (/^\|/.test(l)) {
        const rows = [];
        while (i < L.length && /^\|/.test(L[i])) rows.push(L[i++]);
        if (rows.length >= 2 && SEP.test(rows[1])) out.push('<div class="tbl"><table><thead><tr>' + cases(rows[0]).map(c => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' +
          rows.slice(2).map(r => '<tr>' + cases(r).map(c => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
        else out.push('<p>' + inline(rows.join(' ')) + '</p>');
      } else if (/^\?\? /.test(l)) {
        // Quiz : "?? Question" suivi d'options "- [x] bonne réponse" / "- [ ] mauvaise réponse"
        const q = l.slice(3), opts = []; i++;
        while (i < L.length && /^[-*] \[[ xX]\] /.test(L[i])) { opts.push([/^[-*] \[[xX]\]/.test(L[i]), L[i].slice(6)]); i++; }
        const bon = opts.findIndex(o => o[0]);
        if (opts.length < 2 || bon < 0) out.push('<p>' + inline(q) + '</p>' + (opts.length ? '<ul>' + opts.map(o => '<li>' + inline(o[1]) + '</li>').join('') + '</ul>' : ''));
        else out.push('<div class="quiz" data-b="' + bon + '"><p><strong>' + inline(q) + '</strong></p>' + opts.map((o, k) => '<button type="button" data-q="' + k + '">' + inline(o[1]) + '</button>').join('') + '<p class="qr" aria-live="polite"></p></div>');
      }
      else if (/^[-*] /.test(l)) out.push('<ul>' + take(/^[-*] /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ul>');
      else if (/^\d+\. /.test(l)) out.push('<ol>' + take(/^\d+\. /).map(x => '<li>' + inline(x) + '</li>').join('') + '</ol>');
      else if (/^> /.test(l)) {
        // Encadré : "> [astuce] texte" (note, info, astuce, attention ou danger)
        const q = take(/^> /), t = (q[0].match(/^\[(note|info|astuce|attention|danger)\]\s*/i) || [])[1];
        if (t) q[0] = q[0].replace(/^\[\w+\]\s*/, '');
        out.push('<blockquote' + (t && t.toLowerCase() !== 'note' ? ' class="n-' + t.toLowerCase() + '"' : '') + '><p>' + q.map(x => inline(x)).join(' ') + '</p></blockquote>');
      }
      else if (!l.trim()) i++;
      else {
        const b = [];
        while (i < L.length && L[i].trim() && !/^(```|#{1,3} |[-*] |\d+\. |> |\?\? |@@ |\||-{3,}\s*$)/.test(L[i]) && !IMG.test(L[i])) b.push(L[i++]);
        if (!b.length) b.push(L[i++]);   // garantit toujours la progression
        out.push('<p>' + inline(b.join(' ')) + '</p>');
      }
    }
    return out.join('');
  };

  // Le nom n'est conservé qu'en mémoire, le temps de la page : ni cookie ni stockage, il se retape après un rechargement.
  let D = { cours: [] }, cur = null, first = true, route = location.hash, onglet = 'vue', progEdit = null, nomMem = '', decal = 0;
  const role = () => ss.get('role');
  const ferme = () => !!D.ferme_actif;
  const masque = () => ferme() && role() !== 'admin';   // visiteur devant un wiki fermé
  const relecture = () => !!(D.reglages && D.reglages.relecture);
  const flat = () => D.cours.flatMap(c => c.lecons.map(l => ({ c, l })));
  const site = () => D.site || {};
  const nomSite = () => site().nom || 'Cours d\u2019informatique';
  const badge = () => { $('#login').textContent = role() === 'admin' ? 'Propriétaire' : 'Espace propriétaire'; $('#login').classList.toggle('on', role() === 'admin'); };
  const maintenant = () => Math.floor(Date.now() / 1000) + decal;
  // « il y a 5 min », calculé avec l'heure du serveur (l'horloge d'un poste peut être décalée)
  const depuis = t => {
    const n = Math.max(0, maintenant() - t);
    if (n < 60) return 'à l\u2019instant';
    if (n < 3600) return 'il y a ' + Math.floor(n / 60) + ' min';
    if (n < 86400) return 'il y a ' + Math.floor(n / 3600) + ' h';
    if (n < 172800) return 'hier';
    if (n < 604800) return 'il y a ' + Math.floor(n / 86400) + ' jours';
    return date(t);
  };
  const demanderNom = async titre => {
    const v = ((await dlg(titre, { champ: 'Ton nom', defaut: nomMem, max: 30 })) || '').trim();
    if (v) nomMem = v;
    return v;
  };
  const admBtn = () => {
    const b = $('#adm'), n = (D.attente || []).length;
    b.hidden = role() !== 'admin';
    b.textContent = 'Administration' + (n ? ' (' + n + ')' : '');
  };
  // Personnalisation choisie dans l'administration : nom, couleurs, largeur du menu
  function appliquerSite() {
    const s = site();
    [['--stu', s.st], ['--ambu', s.amb], ['--sdu', s.sd]].forEach(([k, v]) => { if (v) root.style.setProperty(k, v); else root.style.removeProperty(k); });
    root.style.setProperty('--w', (s.largeur || 272) + 'px');
    $('#brand').textContent = nomSite();
  }
  const majD = (d, menu) => { D = d; if (d.maintenant) decal = d.maintenant - Math.floor(Date.now() / 1000); appliquerSite(); if (menu) drawNav(); };

  // Appel au serveur. Écrire une leçon, créer un cours, poser une question ou restaurer une version ne demande aucun code
  // (le nom suffit) ; l'administration demande le code propriétaire, une fois par session.
  const PUB = ['lecon', 'cours', 'question', 'restaurer'];
  async function api(action, body, fichier) {
    const pub = PUB.includes(action);
    for (let t = 0; t < 2; t++) {
      let code = ss.get('code');
      if (!code && !pub) code = await dlg('Code propriétaire', { champ: 'Code', secret: true });
      if (!code && !pub) return null;
      let r, j;
      try {
        let corps;
        if (fichier) { corps = new FormData(); if (code) corps.append('code', code); corps.append('fichier', fichier); }
        else corps = JSON.stringify(Object.assign({}, body, code ? { code } : {}));
        r = await fetch('api.php?action=' + action, { method: 'POST', body: corps });
        j = await r.json();
      } catch (e) { await info('Serveur injoignable.'); return null; }
      if (r.status === 403 && j.erreur === 'Code incorrect') { ss.set('code', ''); ss.set('role', ''); badge(); continue; }
      if (r.status === 409 && j.erreur === 'conflit') return { conflit: j.actuelle || {} };
      if (!r.ok) { await info(j.erreur || 'Erreur'); return null; }
      if (code) ss.set('code', code);
      ss.set('role', code ? j.role : '');
      badge();
      if (j.data) majD(j.data, true);
      return j;
    }
    await info('Code incorrect.');
    return null;
  }

  // Lecture des données : avec le code de la session si on en a un (le propriétaire voit un wiki fermé)
  async function charger() {
    try {
      const code = ss.get('code');
      if (code) {
        const r = await fetch('api.php?action=lire', { method: 'POST', body: JSON.stringify({ code }) });
        if (r.ok) { const j = await r.json(); ss.set('role', j.role); return j.data; }
        ss.set('code', ''); ss.set('role', '');
      }
      const r = await fetch('api.php?action=data');
      return r.ok ? await r.json() : null;
    } catch (e) { return null; }
  }

  // Menu de gauche : un groupe repliable par cours (l'état est mémorisé)
  let fermes = [];
  try { fermes = JSON.parse(ls.get('shut') || '[]'); } catch (e) {}
  const shut = new Set(fermes);
  function drawNav() {
    if (masque()) { nav.innerHTML = ''; return; }
    if (cur) shut.delete(cur.c.id);
    nav.innerHTML = D.cours.map((c, k) => '<div class="grp' + (shut.has(c.id) ? ' shut' : '') + '" style="--c:' + col(c) + '"><button class="gh" type="button" data-g="' + c.id + '" aria-expanded="' + !shut.has(c.id) + '"><em>' + pad(k + 1) + '</em>' + esc(c.titre) + '<i></i></button><div class="gl"><div>' +
      c.lecons.map(l => '<a href="#/' + c.id + '/' + l.id + '"' + (cur && cur.l.id === l.id ? ' class="on"' : '') + '>' + esc(l.titre) + '</a>').join('') +
      '<a href="#" class="add" data-add="' + c.id + '">Ajouter une leçon</a></div></div></div>').join('') || '<p class="none">Aucun cours pour le moment.</p>';
    if (first && D.cours.length && !calm) [...nav.querySelectorAll('.grp')].forEach((el, i) =>
      el.animate([{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: Math.min(i * 70, 420), easing: 'ease-out', fill: 'backwards' }));
    if (D.cours.length) first = false;
  }

  // Accueil : barre de recherche compacte sous la barre du haut, derniers ajouts, résultats en direct
  const titreAccueil = () => {
    const w = (site().titre || 'Que veux-tu apprendre ?').split(' ');
    let k = w.length - 1;
    while (k > 0 && w[k].replace(/[^\p{L}\p{N}]/gu, '').length < 4) k--;
    const fin = (w[k].match(/[?!.…]+$/) || [''])[0];
    return w.map((x, i) => i === k ? '<span class="mk">' + esc(x.slice(0, x.length - fin.length)) + '</span>' + esc(fin) : esc(x)).join(' ');
  };
  const extrait = (texte, w) => {
    const t = texte.replace(/```\w*|[#*`>_]/g, ' ').replace(/\s+/g, ' ').trim(), i = Math.max(0, norm(t).indexOf(w[0]) - 30);
    return esc((i ? '…' : '') + t.slice(i, i + 120) + (t.length > i + 120 ? '…' : ''));
  };
  // Derniers ajouts : les 6 leçons les plus récentes, et les cours créés mais encore vides
  const recents = () => flat().filter(x => x.l.cree || x.l.date).map(x => ({ t: x.l.cree || x.l.date, x }))
    .concat(D.cours.filter(c => c.date && !c.lecons.length).map(c => ({ t: c.date, c })))
    .sort((a, b) => b.t - a.t).slice(0, 6);
  // Première phrase de la leçon, sans code ni mise en forme
  const resume = t => {
    let code = false;
    const l = t.split('\n').map(x => x.trim()).find(x => {
      if (/^```/.test(x)) { code = !code; return false; }
      return !code && x && !/^(#{1,3} |\||@@ |\?\? |> |[-*] |\d+\. |-{3,}$|!\[)/.test(x);
    }) || '';
    const n = l.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\{\{[a-z,-]+\||\}\}|[*`~_]/g, '');
    return n ? esc(n.length > 120 ? n.slice(0, 120).trimEnd() + '…' : n) : extrait(t, ['']);
  };
  const carte = r => {
    const neuf = maintenant() - r.t < 172800 ? '<i class="nv">Nouveau</i>' : '';
    if (r.x) {
      const { c, l } = r.x, qui = l.auteur || l.par;
      return '<a style="--c:' + col(c) + '" href="#/' + c.id + '/' + l.id + '"><div><b>' + esc(l.titre) + '</b><span>' + esc(c.titre) + (qui ? ' \u00b7 par ' + esc(qui) : '') + ' \u00b7 ' + depuis(r.t) + '</span><em>' + resume(l.texte) + '</em></div>' + neuf + '</a>';
    }
    return '<a style="--c:' + col(r.c) + '" href="#" data-add="' + r.c.id + '"><div><b>' + esc(r.c.titre) + '</b><span>Nouveau cours' + (r.c.par ? ' \u00b7 par ' + esc(r.c.par) : '') + ' \u00b7 ' + depuis(r.t) + '</span><em>Aucune leçon pour l\u2019instant : clique pour écrire la première.</em></div>' + neuf + '</a>';
  };
  function resultats(texte) {
    const w = norm(texte).split(/\s+/).filter(Boolean), out = $('#res');
    let h;
    if (!w.length) {
      const R = recents();
      h = !D.cours.length ? '<p class="none">Aucun cours pour le moment.</p>' : R.length ? '<h2 class="rh">Derniers ajouts</h2>' + R.map(carte).join('') : '';
    } else {
      const l = flat().map(x => ({ x, t: norm(x.l.titre), c: norm(x.c.titre), b: norm(x.l.texte) }))
        .filter(r => w.every(k => (r.t + ' ' + r.c + ' ' + r.b).includes(k)))
        .map(r => Object.assign(r, { s: w.reduce((n, k) => n + (r.t.includes(k) ? 3 : r.c.includes(k) ? 2 : 1), 0) }))
        .sort((a, b) => b.s - a.s);
      h = l.map(r => '<a style="--c:' + col(r.x.c) + '" href="#/' + r.x.c.id + '/' + r.x.l.id + '"><div><b>' + esc(r.x.l.titre) + '</b><span>' + esc(r.x.c.titre) + '</span><em>' + extrait(r.x.l.texte, w) + '</em></div></a>').join('') ||
        '<p class="none">Aucun résultat pour cette recherche.</p>';
    }
    if (out.dataset.h === h) return;   // rien n'a changé : on ne redessine pas (évite le clignotement toutes les 30 s)
    out.dataset.h = h; out.innerHTML = h;
    if (!calm) [...out.querySelectorAll('a')].slice(0, 8).forEach((el, i) =>
      el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 250, delay: i * 30, easing: 'ease-out', fill: 'backwards' }));
  }
  function accueil() {
    document.body.classList.add('home'); doc.classList.add('home');
    let dernier = null;
    try { dernier = JSON.parse(ls.get('dernier') || 'null'); } catch (e) {}
    const rep = dernier && flat().find(x => x.c.id === dernier.c && x.l.id === dernier.l);
    doc.innerHTML = '<h1>' + titreAccueil() + '</h1><div class="sbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input id="q" type="search" placeholder="' + esc(site().recherche || 'Rechercher un cours ou une leçon') + '" autocomplete="off" aria-label="Rechercher un cours"><kbd>/</kbd></div>' +
      '<p class="hint"><kbd>&uarr;</kbd><kbd>&darr;</kbd>naviguer<kbd>Entrée</kbd>ouvrir<kbd>Échap</kbd>effacer</p>' +
      (rep ? '<p class="reprendre">Reprendre : <a href="#/' + rep.c.id + '/' + rep.l.id + '">' + esc(rep.l.titre) + '</a></p>' : '') + '<div class="res" id="res"></div>';
    document.title = nomSite();
    const q = $('#q'), res = $('#res'), maj = () => resultats(q.value);
    q.oninput = maj;
    q.onkeydown = e => {
      const a = res.querySelector('a');
      if (e.key === 'Enter' && a && q.value.trim()) go(a.getAttribute('href'));
      if (e.key === 'ArrowDown' && a) { e.preventDefault(); a.focus(); }
      if (e.key === 'Escape') { q.value = ''; maj(); }
    };
    res.onkeydown = e => {
      const l = [...res.querySelectorAll('a')], i = l.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && l[i + 1]) { e.preventDefault(); l[i + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (l[i - 1] || q).focus(); }
    };
    maj();
  }
  const chercher = () => {
    if (!$('#q')) go('');
    const q = $('#q');
    if (q) { q.focus(); q.select(); }
  };

  const btn = (t, a, v, cls) => '<button type="button" class="' + (cls === undefined ? 'mini' : cls) + '" data-' + a + '="' + v + '">' + t + '</button>';
  // Questions des lecteurs sous chaque leçon (réponses et suppression réservées au propriétaire)
  const qaHtml = (l, adm) => {
    const qs = (D.questions || {})[l.id] || [];
    return '<section class="qa"><h2>Questions (' + qs.length + ')</h2>' + qs.map(q => '<div class="q"><small>' + esc(q.par) + ', ' + date(q.date) + '</small><p>' + esc(q.texte) + '</p>' +
      (q.rep ? '<div class="rep"><small>Réponse du propriétaire</small><br>' + esc(q.rep) + '</div>' : '') +
      (adm ? '<div class="actions">' + btn(q.rep ? 'Modifier la réponse' : 'Répondre', 'qa', l.id + '|' + q.id) + btn('Supprimer', 'dq', l.id + '|' + q.id, 'mini danger') + '</div>' : '') + '</div>').join('') +
      '<div class="actions">' + btn('Poser une question', 'ask', l.id, '') + '</div></section>';
  };

  // « Créée par X, le … · Dernière modification par Y, le … » (les anciennes leçons n'ont que la dernière modification)
  const auteurs = l => {
    const modif = l.par ? 'Dernière modification par ' + esc(l.par) + (l.date ? ', le ' + date(l.date) : '') : '';
    if (l.auteur && l.cree) return '<p class="meta">Créée par ' + esc(l.auteur) + ', le ' + date(l.cree) + ((l.rev || 0) > 1 && modif ? ' \u00b7 ' + modif : '') + '</p>';
    return modif ? '<p class="meta">' + modif + '</p>' : '';
  };
  // La version précédente est lisible par tous ; sa restauration est réservée au propriétaire.
  async function versionPrec(x) {
    let v;
    try {
      const r = await fetch('api.php?action=precedente&id=' + encodeURIComponent(x.l.id));
      v = await r.json();
      if (!r.ok) { await info(v.erreur || 'Version introuvable.'); return; }
    } catch (e) { await info('Serveur injoignable.'); return; }
    doc.innerHTML = '<div class="prop warn" role="status"><p><strong>Version précédente</strong>' + (v.par ? ', écrite par ' + esc(v.par) : '') + (v.date ? ', le ' + date(v.date) + ' à ' + heure(v.date) : '') + '</p>' +
      '<p>Ce n\u2019est pas la version en ligne. Si tu la restaures, la version actuelle devient à son tour la version précédente : tu peux toujours revenir en arrière.</p>' +
      '<div class="actions"><button type="button" id="pret">Voir la version actuelle</button>' + (role() === 'admin' ? '<button type="button" id="prest" class="pri">Restaurer cette version</button>' : '') + '</div></div>' +
      '<h1>' + esc(v.titre) + '</h1><div class="corps' + classesCorps(x.l) + '">' + md(v.texte) + '</div>';
    pager.innerHTML = '';
    scrollTo(0, 0);
    $('#pret').onclick = () => show();
    if (role() === 'admin') {
      $('#prest').onclick = async () => {
        const nom = await demanderNom('Pour restaurer cette version, écris ton nom');
        if (nom && await api('restaurer', { cours: x.c.id, id: x.l.id, v: v.v, par: nom })) { toast('Version restaurée'); go('#/' + x.c.id + '/' + x.l.id); }
      };
    }
  }

  function show(garder) {
    const [ci, li] = route.slice(2).split('/');
    const f = flat(), hit = f.find(x => x.c.id === ci && x.l.id === li) || null;
    const adm = role() === 'admin';
    document.body.classList.toggle('ferme', masque());
    document.body.classList.remove('home'); doc.classList.remove('home');
    root.style.removeProperty('--c');
    $('#close').hidden = !adm;
    $('#close').textContent = ferme() ? 'Rouvrir le wiki' : 'Fermer le wiki';
    admBtn();
    banner.hidden = !(ferme() && adm);
    if (!banner.hidden) banner.textContent = 'Wiki fermé pour les visiteurs' + (D.ferme.fin ? ', réouverture automatique à ' + heure(D.ferme.fin) : '') + '.';
    side.classList.remove('open');
    if (!garder) scrollTo(0, 0);
    if (masque()) {
      cur = null; pager.innerHTML = '';
      doc.innerHTML = '<h1>Wiki fermé</h1><p>' + esc(D.ferme.message) + '</p>' + (D.ferme.fin ? '<p class="aide">Réouverture prévue à ' + heure(D.ferme.fin) + '.</p>' : '');
      document.title = 'Wiki fermé';
    } else if (adm && route === '#/admin') {
      cur = null; pager.innerHTML = '';
      admin();
      document.title = 'Administration';
    } else if (!hit) {
      cur = null; pager.innerHTML = '';
      accueil();
    } else {
      cur = hit; root.style.setProperty('--c', col(hit.c));
      ls.set('dernier', JSON.stringify({ c: hit.c.id, l: hit.l.id }));
      if (!adm && !ss.get('vu:' + hit.l.id)) {
        ss.set('vu:' + hit.l.id, '1');
        fetch('api.php?action=vue', { method: 'POST', body: JSON.stringify({ id: hit.l.id }) }).catch(() => {});
      }
      const i = f.indexOf(hit), p = f[i - 1], n = f[i + 1];
      const nv = hit.l.nv != null ? hit.l.nv : ((D.versions || {})[hit.l.id] || []).length, pos = hit.c.lecons.indexOf(hit.l) + 1, ni = NIVS.indexOf(hit.l.niveau);
      const mn = Math.max(1, Math.round(hit.l.texte.split(/\s+/).filter(Boolean).length / 200));
      doc.innerHTML = '<header class="tkt"><div class="tk-top"><span>Cours</span><b>' + esc(hit.c.titre) + '</b><span>Leçon ' + pad(pos) + '/' + pad(hit.c.lecons.length) + '</span><span>' + mn + ' min</span>' +
        (ni >= 0 ? '<i class="niv n' + (ni + 1) + '">' + NIVN[ni] + '</i>' : '') + '<em>Publié</em></div><h1>' + esc(hit.l.titre) + '</h1>' +
        auteurs(hit.l) + '</header><div class="corps' + classesCorps(hit.l) + '">' + md(hit.l.texte) + '</div>' + qaHtml(hit.l, adm) +
        '<div class="actions"><button id="mod" type="button">Modifier cette leçon</button><button id="prt" type="button">Imprimer / PDF</button>' +
        (adm ? (nv ? '<button id="hist" type="button">Historique (' + nv + ')</button>' : '') + '<button id="sup" class="danger" type="button">Supprimer</button>' : nv ? '<button id="prec" type="button">Version précédente</button>' : '') + '</div>';
      $('#mod').onclick = () => editor(hit.c, hit.l);
      if (adm && nv) $('#hist').onclick = () => historique(hit);
      if (!adm && nv) $('#prec').onclick = () => versionPrec(hit);
      const hs = [...doc.querySelectorAll('h2')].filter(h => !h.closest('.qa'));
      if (hs.length > 1) {
        hs.forEach((h, k) => { h.id = 's' + k; });
        const t = document.createElement('nav');
        t.className = 'toc';
        t.innerHTML = '<b>Sommaire</b>' + hs.map((h, k) => '<a href="#" data-s="s' + k + '">' + h.innerHTML + '</a>').join('');
        doc.querySelector('.tkt').after(t);
      }
      if (adm) $('#sup').onclick = async () => {
        if (await dlg('Supprimer cette leçon ?', { ok: 'Supprimer' }) && await api('suppr', { cours: hit.c.id, id: hit.l.id })) go('');
      };
      const link = (x, cls, lab) => '<a style="--c:' + col(x.c) + '" ' + cls + 'href="#/' + x.c.id + '/' + x.l.id + '"><small>' + lab + '</small>' + esc(x.l.titre) + '</a>';
      pager.innerHTML = (p ? link(p, '', 'Précédent') : '<span></span>') + (n ? link(n, 'class="r" ', 'Suivant') : '');
      document.title = hit.l.titre + ' - ' + nomSite();
    }
    drawNav();
    if (!calm && !garder) doc.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }

  // Navigation interne : fonctionne aussi dans une page intégrée (iframe)
  const go = h => { route = h; try { location.hash = h; } catch (e) {} show(); };

  // ---- Éditeur de leçon : barre de mise en forme, aperçu en direct, brouillon automatique ----
  const POLS = [['sans', 'Plex Sans'], ['serif', 'Lora (empattements)'], ['arrondie', 'Nunito (arrondie)'], ['manuscrit', 'Caveat (manuscrite)'], ['mono', 'Plex Mono (code)']];
  const TAILS = [['petit', 'Petit'], ['grand', 'Grand'], ['tres-grand', 'Très grand']];
  const COULS = [['rouge', 'Rouge'], ['orange', 'Orange'], ['jaune', 'Jaune'], ['vert', 'Vert'], ['bleu', 'Bleu'], ['violet', 'Violet'], ['rose', 'Rose'], ['gris', 'Gris']];
  const FONDS = [['fond-jaune', 'Jaune'], ['fond-vert', 'Vert'], ['fond-rose', 'Rose'], ['fond-bleu', 'Bleu'], ['fond-orange', 'Orange']];
  const LANGS = [['python', 'Python'], ['javascript', 'JavaScript'], ['php', 'PHP'], ['bash', 'Terminal (Bash)'], ['sql', 'SQL'], ['html', 'HTML'], ['css', 'CSS'], ['x', 'Autre langage']];
  const NOTES = [['note', 'Note'], ['info', 'Info'], ['astuce', 'Astuce'], ['attention', 'Attention'], ['danger', 'Danger']];
  const opts = (liste, ph) => '<option value="">' + ph + '</option>' + liste.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
  const sel = (nom, liste, ph) => '<select data-sel="' + nom + '" aria-label="' + ph + '">' + opts(liste, ph) + '</select>';
  const classesCorps = l => (POLS.some(p => p[0] === l.police) ? ' f-' + l.police : '') + (TAILS.some(t => t[0] === l.taille) ? ' s-' + l.taille : '');
  const BARRE = [['gras', '<b>G</b>', 'Gras (Ctrl+B)'], ['italique', '<i>I</i>', 'Italique (Ctrl+I)'], ['barre', '<s>S</s>', 'Barré'], ['souligne', '<u>U</u>', 'Souligné'], ['code', '&lt;/&gt;', 'Code dans le texte'], 0,
    ['titre', 'Titre', 'Titre de section'], ['sous', 'Sous-titre', 'Sous-titre'], ['liste', '• Liste', 'Liste à puces'], ['numero', '1. Liste', 'Liste numérotée'], ['lien', 'Lien', 'Lien'], ['image', 'Image', 'Image (adresse)'], ['tableau', 'Tableau', 'Tableau'], ['trait', '―', 'Ligne de séparation'], 0,
    ['copie', 'Case à copier', 'Ligne de commande avec bouton Copier'], ['quiz', 'Quiz', 'Question à choix']]
    .map(a => a ? '<button type="button" data-f="' + a[0] + '" title="' + a[2] + '">' + a[1] + '</button>' : '<span class="tbs"></span>').join('') +
    sel('bloc', LANGS, 'Bloc de code…') + sel('note', NOTES, 'Encadré…') + '<span class="tbs"></span>' + sel('style', POLS, 'Police…') + sel('style', TAILS, 'Taille…') + sel('style', COULS, 'Couleur…') + sel('style', FONDS, 'Surligner…');
  const ta = () => $('#ex');
  const ecrire = (a, b, texte) => {
    const t = ta();
    t.focus(); t.setSelectionRange(a, b);
    let ok = false;
    try { ok = !!document.execCommand('insertText', false, texte); } catch (e) {}
    if (!ok) t.setRangeText(texte, a, b, 'end');   // repli : sans historique d'annulation
  };
  const maj = () => { const t = ta(); t.focus(); t.dispatchEvent(new Event('input', { bubbles: true })); };
  const entourer = (a, z, ph, bascule) => {
    const t = ta(), v = t.value, s = t.selectionStart, e = t.selectionEnd, x = v.slice(s, e), long = a.length > 1;
    // Texte déjà mis en forme : un second clic retire la mise en forme (le texte sélectionné contient les symboles, ou les entoure)
    if (bascule && x.length >= a.length + z.length && x.startsWith(a) && x.endsWith(z) && (long || (x[1] !== a && x[x.length - 2] !== z))) {
      const dedans = x.slice(a.length, x.length - z.length);
      ecrire(s, e, dedans); t.setSelectionRange(s, s + dedans.length); maj(); return;
    }
    if (bascule && x && s >= a.length && v.slice(s - a.length, s) === a && v.slice(e, e + z.length) === z && (long || (v[s - 2] !== a && v[e + 1] !== z))) {
      ecrire(s - a.length, e + z.length, x); t.setSelectionRange(s - a.length, s - a.length + x.length); maj(); return;
    }
    const y = x || ph;
    ecrire(s, e, a + y + z);
    t.setSelectionRange(s + a.length, s + a.length + y.length);
    maj();
  };
  const lignes = (p, ph) => {
    const t = ta(), v = t.value, s = t.selectionStart, e = t.selectionEnd;
    const a = s === 0 ? 0 : v.lastIndexOf('\n', s - 1) + 1, bi = v.indexOf('\n', e), b = bi < 0 ? v.length : bi;
    const L = (v.slice(a, b) || ph).split('\n'), deja = L.every(l => l.startsWith(p));   // un second clic retire la mise en forme
    const out = L.map(l => deja ? l.slice(p.length) : p + l.replace(/^(#{1,3} |[-*] |\d+\. |> (\[\w+\] )?)/, '')).join('\n');
    ecrire(a, b, out);
    t.setSelectionRange(a, a + out.length);
    maj();
  };
  const inserer = txt => {
    const t = ta(), v = t.value, p = t.selectionEnd;   // insère après la sélection, sans jamais la remplacer
    ecrire(p, p, (p > 0 && v[p - 1] !== '\n' ? '\n\n' : p > 1 && v[p - 2] !== '\n' ? '\n' : '') + txt + '\n');
    maj();
  };
  const FMT = {
    gras: () => entourer('**', '**', 'texte en gras', 1), italique: () => entourer('*', '*', 'texte en italique', 1),
    barre: () => entourer('~~', '~~', 'texte barré', 1), souligne: () => entourer('__', '__', 'texte souligné', 1), code: () => entourer('`', '`', 'code', 1),
    titre: () => lignes('## ', 'Titre de section'), sous: () => lignes('### ', 'Sous-titre'), liste: () => lignes('- ', 'élément'), numero: () => lignes('1. ', 'élément'),
    lien: () => entourer('[', '](https://)', 'texte du lien'), image: () => inserer('![légende](https://)'),
    tableau: () => inserer('| Colonne 1 | Colonne 2 |\n| --- | --- |\n| a | b |'), trait: () => inserer('---'),
    copie: () => inserer('@@ commande à copier'), quiz: () => inserer('?? Ta question ?\n- [ ] Mauvaise réponse\n- [x] Bonne réponse\n- [ ] Autre mauvaise réponse')
  };
  const SEL = {
    bloc: v => inserer('```' + (v === 'x' ? '' : v) + '\nton code ici\n```'),
    note: v => lignes('> [' + v + '] ', 'texte de l\u2019encadré'),
    style: v => entourer('{{' + v + '|', '}}', 'texte')
  };
  // Éditeur : le brouillon est enregistré automatiquement dans le navigateur
  function editor(c, l) {
    side.classList.remove('open');
    const kb = 'brouillon:' + c.id + ':' + (l ? l.id : 'nouvelle');
    let br = null;
    try { br = JSON.parse(ls.get(kb) || 'null'); } catch (e) {}
    const rest = !!br && (br.titre !== (l ? l.titre : '') || br.texte !== (l ? l.texte : ''));
    doc.innerHTML = '<h1>' + (l ? 'Modifier la leçon' : 'Nouvelle leçon : ' + esc(c.titre)) + '</h1>' +
      '<input id="et" placeholder="Titre de la leçon" aria-label="Titre de la leçon" maxlength="120" value="' + esc(rest ? br.titre : l ? l.titre : '') + '">' +
      '<input id="ep" placeholder="Ton nom (obligatoire, affiché avec la leçon)" aria-label="Ton nom" maxlength="30" autocomplete="off" value="' + esc(nomMem) + '">' +
      '<div class="reg"><label>Niveau<select id="en">' + opts(NIVS.map((v, k) => [v, NIVN[k]]), 'Non précisé') + '</select></label>' +
      '<label>Police du cours<select id="ef">' + opts(POLS, 'Par défaut (Plex Sans)') + '</select></label>' +
      '<label>Taille du texte<select id="es">' + opts(TAILS, 'Normale') + '</select></label></div>' +
      '<div class="mode"><button type="button" data-mode="ecrire" class="on">Écrire</button><button type="button" data-mode="apercu">Aperçu</button></div>' +
      '<div class="tb" id="tb">' + BARRE + '</div>' +
      '<textarea id="ex" placeholder="Contenu de la leçon" aria-label="Contenu de la leçon">' + esc(rest ? br.texte : l ? l.texte : '') + '</textarea><div id="ap" class="corps" hidden></div>' +
      '<p class="aide">La barre d\u2019outils écrit la syntaxe pour toi (Ctrl+B gras, Ctrl+I italique). Un bloc de code s\u2019écrit entre triples accents graves, avec le langage et un titre facultatif ; une ligne commençant par @@ devient une case à copier.' +
      (role() === 'admin' || !relecture() ? '' : ' Ta modification sera visible après validation par le propriétaire.') + ' Rien n\u2019est écrasé : l\u2019ancienne version reste consultable avec le bouton « Version précédente ».' + (rest ? ' Brouillon restauré.' : ' Le brouillon s\u2019enregistre automatiquement sur ce poste.') + '</p>' +
      '<div class="actions"><button id="ok" class="pri" type="button">Enregistrer</button><button id="no" type="button">Annuler</button></div>';
    $('#en').value = (l && l.niveau) || ''; $('#ef').value = (l && l.police) || ''; $('#es').value = (l && l.taille) || '';
    pager.innerHTML = '';
    scrollTo(0, 0);
    const sauve = () => ls.set(kb, JSON.stringify({ titre: $('#et').value, texte: ta().value }));
    const apercu = () => { const a = $('#ap'); a.className = 'corps' + classesCorps({ police: $('#ef').value, taille: $('#es').value }); a.innerHTML = md(ta().value); };
    $('#et').oninput = sauve;
    ta().oninput = () => { sauve(); if (!$('#ap').hidden) apercu(); };
    $('#ef').onchange = $('#es').onchange = () => { if (!$('#ap').hidden) apercu(); };
    ta().onkeydown = e => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); FMT[e.key === 'b' ? 'gras' : 'italique'](); }
    };
    doc.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => {
      const ap = b.dataset.mode === 'apercu';
      doc.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b));
      ta().hidden = ap; $('#tb').hidden = ap; $('#ap').hidden = !ap;
      if (ap) apercu();
    }; });
    $('#no').onclick = () => { ls.set(kb, ''); show(); };
    const base = l ? (l.rev || 0) : null;   // révision de la leçon au moment où l'éditeur s'est ouvert
    $('#ok').onclick = async () => {
      const titre = $('#et').value.trim(), par = $('#ep').value.trim();
      if (!titre || !par) { toast(titre ? 'Écris ton nom pour enregistrer.' : 'Indique un titre.'); return (titre ? $('#ep') : $('#et')).focus(); }
      nomMem = par;
      const corps = { cours: c.id, id: l && l.id, titre, par, niveau: $('#en').value, police: $('#ef').value, taille: $('#es').value, texte: ta().value };
      if (l) corps.base = base;
      let j = await api('lecon', corps);
      if (!j) return;
      let choix = '';
      if (j.conflit) {
        // Quelqu'un a enregistré la leçon pendant que tu écrivais : on ne remplace rien sans que tu le décides
        const x = j.conflit;
        choix = await dlg('Quelqu\u2019un a modifié cette leçon pendant que tu écrivais', {
          texte: (x.par || 'Une autre personne') + ' a enregistré sa version' + (x.date ? ' le ' + date(x.date) + ' à ' + heure(x.date) : '') + '. Garder les deux : ta version devient une leçon à côté, celle de ' + (x.par || 'l\u2019autre personne') + ' ne bouge pas. Remplacer : la sienne reste consultable dans « Version précédente ».',
          boutons: [['deux', 'Garder les deux versions'], ['forcer', 'Remplacer la sienne par la mienne'], [null, 'Revenir à mon texte']]
        });
        if (!choix) return;
        j = choix === 'forcer' ? await api('lecon', Object.assign({}, corps, { force: true }))
          : await api('lecon', Object.assign({}, corps, { id: undefined, base: undefined, titre: (titre + ' (version de ' + par + ')').slice(0, 120) }));
        if (!j || j.conflit) return;
      }
      ls.set(kb, '');
      if (j.attente) { await info('Proposition envoyée : elle sera visible après validation par le propriétaire.'); show(); }
      else {
        go('#/' + c.id + '/' + j.id);
        if (choix === 'deux') toast('Ta version est enregistrée à côté de l\u2019autre');
      }
    };
  }

  // ---- Administration ----
  const compter = (el, n) => {
    if (calm || n < 2) { el.textContent = n; return; }
    const t0 = performance.now();
    const pas = t => { const k = Math.min(1, (t - t0) / 700); el.textContent = Math.round(n * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(pas); };
    requestAnimationFrame(pas);
  };
  // Sélecteur de fichier au style du site (le bouton natif est en anglais et ne suit pas le thème)
  const fichier = (id, accept, libelle) => '<label class="fic"><input type="file" id="' + id + '" accept="' + accept + '"><span class="fb">' + libelle + '</span><span class="fn">Aucun fichier choisi</span></label>';
  const ONGLETS = [['vue', 'Vue d\u2019ensemble'], ['contenu', 'Contenu'], ['medias', 'Médias'], ['reglages', 'Réglages'], ['securite', 'Sécurité']];
  const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  // Flèches de tri : nommées pour les lecteurs d'écran, inactives aux extrémités
  const fleche = (sens, val, off, nom) => '<button type="button" class="mini" data-o="' + val + '" aria-label="' + (sens < 0 ? 'Monter ' : 'Descendre ') + esc(nom) + '" title="' + (sens < 0 ? 'Monter' : 'Descendre') + '"' + (off ? ' disabled' : '') + '>' + (sens < 0 ? '&uarr;' : '&darr;') + '</button>';
  const mots = x => x.l.texte.split(/\s+/).filter(Boolean).length;
  function tabVue() {
    const L = flat(), att = D.attente || [], vues = D.vues || {}, qa = D.questions || {};
    const n = [D.cours.length, L.length, att.length, new Set(L.map(x => x.l.par).filter(Boolean)).size, L.reduce((s, x) => s + mots(x), 0), Object.values(vues).reduce((s, v) => s + v, 0)];
    const lab = ['Cours', 'Leçons', 'En attente', 'Auteurs', 'Mots', 'Lectures'], cc = [1, 0, 2, 4, 5, 3];
    const rec = L.filter(x => x.l.date).sort((a, b) => b.l.date - a.l.date).slice(0, 6);
    const top = L.filter(x => vues[x.l.id]).sort((a, b) => vues[b.l.id] - vues[a.l.id]).slice(0, 5);
    const qs = L.flatMap(x => (qa[x.l.id] || []).filter(q => !q.rep).map(q => ({ x, q })));
    const lien = x => '<a href="#/' + x.c.id + '/' + x.l.id + '">' + esc(x.l.titre) + '</a> <small>' + esc(x.c.titre) + '</small>';
    return '<div class="stats">' + n.map((v, i) => '<div class="stat" style="--c:' + PAL[cc[i]] + ';--i:' + i + '"><b data-n="' + v + '">0</b><span>' + lab[i] + '</span></div>').join('') + '</div>' +
      '<h2>Questions à traiter (' + qs.length + ')</h2>' + (qs.slice(0, 6).map(o => '<div class="ev"><time>' + date(o.q.date) + '</time><span>' + lien(o.x) + '<br>' + esc(o.q.texte.slice(0, 140)) + ' <small>' + esc(o.q.par) + '</small></span></div>').join('') || '<p class="none">Aucune question en attente de réponse.</p>') +
      '<h2>Leçons les plus lues</h2>' + (top.map(x => '<div class="ev"><time>' + vues[x.l.id] + ' vue' + (vues[x.l.id] > 1 ? 's' : '') + '</time><span>' + lien(x) + '</span></div>').join('') || '<p class="none">Pas encore de lectures enregistrées.</p>') +
      '<h2>Activité récente</h2>' + (rec.map(x => '<div class="ev"><time>' + date(x.l.date) + '</time><span>' + lien(x) + (x.l.par ? ' <small>par ' + esc(x.l.par) + '</small>' : '') + '</span></div>').join('') || '<p class="none">Aucune activité datée.</p>');
  }
  function tabContenu() {
    const att = D.attente || [];
    return '<h2>À valider (' + att.length + ')</h2>' + (att.map(p => {
      const c = D.cours.find(x => x.id === p.cours);
      return '<div class="prop"><p><strong>' + esc(p.titre) + '</strong><br><small>' + (p.lecon ? 'Correction' : 'Nouvelle leçon') + ' dans ' + esc(c ? c.titre : '?') + ', par ' + esc(p.par) + ', le ' + date(p.date) + '</small></p>' + md(p.texte) +
        '<div class="actions">' + '<button type="button" class="pri" data-v="' + p.pid + '" data-a="1">Accepter</button><button type="button" data-v="' + p.pid + '">Refuser</button></div></div>';
    }).join('') || '<p class="none">' + (relecture() ? 'Aucune proposition en attente.' : 'La relecture est désactivée : les contributions sont publiées directement. Tu peux l’activer dans l’onglet Réglages.') + '</p>') +
    '<h2>Cours et leçons</h2>' + (D.cours.map((c, k) => '<div class="crs" style="--c:' + col(c) + '"><div class="row head"><button type="button" class="sw" data-cl="' + c.id + '" title="Changer la couleur"></button><strong class="t">' + esc(c.titre) + '</strong><small>' + c.lecons.length + ' leçon' + (c.lecons.length > 1 ? 's' : '') + (c.par ? ' \u00b7 par ' + esc(c.par) : '') + '</small>' +
      fleche(-1, 'c|' + c.id + '|-1', k === 0, c.titre) + fleche(1, 'c|' + c.id + '|1', k === D.cours.length - 1, c.titre) + btn('Renommer', 'rn', 'c|' + c.id) + btn('Ajouter', 'add', c.id) + btn('Supprimer', 'd', 'c|' + c.id, 'mini danger') + '</div>' +
      c.lecons.map((l, k2) => '<div class="row sub"><span class="ix">' + pad(k2 + 1) + '</span><a class="t" href="#/' + c.id + '/' + l.id + '">' + esc(l.titre) + '</a><small>' + (l.par ? esc(l.par) : '') + '</small>' +
        fleche(-1, 'l|' + c.id + '|' + l.id + '|-1', k2 === 0, l.titre) + fleche(1, 'l|' + c.id + '|' + l.id + '|1', k2 === c.lecons.length - 1, l.titre) + btn('Modifier', 'ed', c.id + '|' + l.id) + btn('Renommer', 'rn', 'l|' + c.id + '|' + l.id) + btn('Déplacer', 'mv', c.id + '|' + l.id) + btn('Supprimer', 'd', 'l|' + c.id + '|' + l.id, 'mini danger') + '</div>').join('') + '</div>').join('') || '<p class="none">Aucun cours.</p>');
  }
  function tabMedias() {
    return '<p class="aide">Les images sont envoyées sur le serveur (PNG, JPEG, GIF ou WebP, 2 Mo maximum). Pour en afficher une dans une leçon, copie son code et colle-le sur une ligne seule.</p>' +
      '<div class="actions">' + fichier('fic', 'image/png,image/jpeg,image/gif,image/webp', 'Choisir une image') + btn('Envoyer l\u2019image', 'env', '1', 'pri') + '</div>' +
      '<div class="imgs">' + ((D.images || []).map(i => '<div class="im"><img src="' + esc(i.url) + '" alt="" loading="lazy"><div>' + Math.max(1, Math.round(i.taille / 1024)) + ' Ko</div><div class="actions">' + btn('Copier le code', 'ci', i.nom, '') + btn('Supprimer', 'si', i.nom, 'danger') + '</div></div>').join('') || '<p class="none">Aucune image.</p>') + '</div>';
  }
  const progHtml = () => progEdit.map((r, i) => '<div class="rule"><div class="jours">' + JOURS.map((j, k) => '<label><input type="checkbox" data-pj="' + i + '|' + (k + 1) + '"' + (r.jours.includes(k + 1) ? ' checked' : '') + '>' + j + '</label>').join('') + '</div>' +
    '<div class="heures"><input type="time" data-pt="' + i + '|debut" value="' + esc(r.debut) + '"> à <input type="time" data-pt="' + i + '|fin" value="' + esc(r.fin) + '"><input type="text" data-pm="' + i + '" maxlength="200" value="' + esc(r.message) + '" placeholder="Message affiché">' + btn('Supprimer', 'px', i, 'mini danger') + '</div></div>').join('') || '<p class="none">Aucune règle.</p>';
  const lireProg = () => [...doc.querySelectorAll('.rule')].map(r => ({
    jours: [...r.querySelectorAll('[data-pj]:checked')].map(c => +c.dataset.pj.split('|')[1]),
    debut: r.querySelector('[data-pt$="|debut"]').value, fin: r.querySelector('[data-pt$="|fin"]').value, message: r.querySelector('[data-pm]').value
  }));
  function tabReglages() {
    const s = site();
    if (!progEdit) progEdit = JSON.parse(JSON.stringify((D.reglages || {}).programme || []));
    return '<h2>Publication</h2><label class="opt"><input type="checkbox" id="rel"' + (relecture() ? ' checked' : '') + '> Relecture : les contributions attendent ta validation</label>' +
      '<p class="aide">Désactivée (par défaut) : chaque élève publie directement sous son nom et l\u2019ancienne version reste toujours consultable. Activée : tu valides chaque contribution avant sa publication.</p>' +
      '<h2>Fermeture du wiki</h2><div class="actions">' + btn(ferme() ? 'Rouvrir le wiki' : 'Fermer le wiki maintenant', 'fm', '1', '') + '</div>' +
      '<h3>Fermeture programmée</h3><p class="aide">Le wiki se ferme et rouvre tout seul aux horaires choisis (heure de Paris, sans passage à minuit).</p><div id="prog">' + progHtml() + '</div>' +
      '<div class="actions">' + btn('Ajouter une règle', 'pa', '1', '') + btn('Enregistrer la programmation', 'ps', '1', 'pri') + '</div>' +
      '<h2>Personnalisation</h2><div class="form">' +
      '<label>Nom du site<input id="s-nom" maxlength="40" value="' + esc(s.nom || '') + '" placeholder="Cours d\u2019informatique"></label>' +
      '<label>Titre de l\u2019accueil<input id="s-titre" maxlength="80" value="' + esc(s.titre || '') + '" placeholder="Que veux-tu apprendre ?"></label>' +
      '<label>Texte de la recherche<input id="s-rech" maxlength="80" value="' + esc(s.recherche || '') + '" placeholder="Rechercher un cours ou une leçon"></label>' +
      '<label>Couleur principale<input type="color" id="s-st" value="' + esc(s.st || '#3f6f9b') + '"></label>' +
      '<label>Couleur d\u2019accent<input type="color" id="s-amb" value="' + esc(s.amb || '#ffb020') + '"></label>' +
      '<label>Couleur du menu<input type="color" id="s-sd" value="' + esc(s.sd || '#0f2438') + '"></label>' +
      '<label>Largeur du menu<select id="s-w">' + [[248, 'Étroit'], [272, 'Normal'], [316, 'Large']].map(o => '<option value="' + o[0] + '"' + ((s.largeur || 272) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label></div>' +
      '<p class="aide">Pour le menu, choisis une couleur foncée : le texte du menu est clair.</p><div class="actions">' + btn('Enregistrer', 'ss', '1', 'pri') + btn('Valeurs par défaut', 'sr', '1', '') + '</div>';
  }
  function tabSecurite() {
    const l = (D.reglages || {}).limites || {};
    const champs = [['essais', 'Codes erronés avant blocage', 5, 3, 20], ['fenetre', 'Durée du blocage (minutes)', 10, 1, 120], ['versions', 'Versions gardées par leçon', 10, 3, 30], ['historique', 'Sauvegardes automatiques gardées', 60, 10, 300], ['attente', 'Propositions en attente (maximum)', 200, 20, 1000], ['rythme', 'Envois par poste (10 min)', 60, 10, 300]];
    return '<h2>Limites</h2><p class="aide">Elles protègent le serveur de la classe contre les erreurs et les abus ; les valeurs par défaut conviennent dans la plupart des cas. « Envois » : leçons, cours et questions enregistrés depuis un même poste.</p><div class="form">' + champs.map(o => '<label>' + o[1] + '<input type="number" data-lim="' + o[0] + '" min="' + o[3] + '" max="' + o[4] + '" value="' + (l[o[0]] || o[2]) + '"></label>').join('') + '</div>' +
      '<div class="actions">' + btn('Enregistrer les limites', 'sl', '1', 'pri') + '</div>' +
      '<h2>Code propriétaire</h2><p class="aide">Entre 8 et 72 caractères. Les élèves n\u2019ont pas de code : ils écrivent seulement leur nom.</p>' +
      '<div class="form"><label>Nouveau code propriétaire<input type="password" id="c-a" autocomplete="new-password" maxlength="72"></label><label>Confirmer le nouveau code<input type="password" id="c-b" autocomplete="new-password" maxlength="72"></label></div>' +
      '<div class="actions">' + btn('Changer le code', 'sc', '1', 'pri') + '</div>' +
      '<h2>Sauvegarde</h2><p class="aide">La sauvegarde contient les cours, les leçons, les versions, les questions et la personnalisation. L\u2019importer remplace le contenu actuel ; l\u2019état précédent reste dans l\u2019historique du serveur.</p>' +
      '<div class="actions"><button type="button" id="exp">Télécharger la sauvegarde (JSON)</button></div>' +
      '<div class="actions">' + fichier('imp-f', 'application/json,.json', 'Choisir une sauvegarde') + '<button type="button" id="imp-b">Importer</button></div>';
  }
  function admin() {
    const att = D.attente || [];
    const http = location.protocol === 'http:' && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
    const T = { vue: tabVue, contenu: tabContenu, medias: tabMedias, reglages: tabReglages, securite: tabSecurite };
    doc.innerHTML = '<h1>Administration</h1>' +
      (D.code_test ? '<div class="prop warn" role="alert"><p><strong>Le code de test est encore actif.</strong> Il est écrit dans le guide d’installation, donc connu de quiconque l’a lu. Change-le avant d’ouvrir le wiki aux élèves.</p><div class="actions">' + btn('Changer le code maintenant', 'gs', '1', 'pri') + '</div></div>' : '') +
      (http ? '<div class="prop warn">Site en HTTP : le code propriétaire circule en clair sur le réseau. Acceptable sur le réseau de la classe, à éviter sur Internet.</div>' : '') +
      '<div class="tabs">' + ONGLETS.map(o => '<button type="button" data-tab="' + o[0] + '"' + (o[0] === onglet ? ' class="on"' : '') + '>' + o[1] + (o[0] === 'contenu' && att.length ? ' (' + att.length + ')' : '') + '</button>').join('') + '</div>' +
      (T[onglet] || tabVue)();
    doc.querySelectorAll('[data-n]').forEach(el => compter(el, +el.dataset.n));
  }
  function historique(x) {
    const vs = (D.versions || {})[x.l.id] || [];
    doc.innerHTML = '<h1>Historique : ' + esc(x.l.titre) + '</h1>' + vs.map((v, i) =>
      '<div class="prop"><p><strong>' + (v.date ? date(v.date) : 'Version antérieure') + '</strong>' + (v.par ? ', ' + esc(v.par) : '') + '</p><p>' + esc(v.texte.slice(0, 200)) + (v.texte.length > 200 ? '…' : '') + '</p>' +
      '<div class="actions"><button type="button" data-r="' + x.c.id + '|' + x.l.id + '|' + i + '">Restaurer cette version</button></div></div>').reverse().join('') +
      '<div class="actions"><button type="button" id="ret">Retour</button></div>';
    $('#ret').onclick = () => show();
    scrollTo(0, 0);
  }
  // Fermeture du wiki : le serveur ne renvoie plus aucun cours aux visiteurs
  async function basculer() {
    if (ferme()) { if (await api('fermer', { actif: false })) show(true); return; }
    const message = await dlg('Message affiché aux visiteurs', { champ: 'Message', defaut: 'Le wiki est fermé pendant le contrôle.' });
    if (message === null) return;
    const min = await dlg('Durée de la fermeture en minutes (vide : jusqu\u2019à la réouverture manuelle)', { champ: 'Minutes' });
    if (min === null) return;
    if (await api('fermer', { actif: true, message, minutes: parseInt(min, 10) || 0 })) show(true);
  }
  // Boutons créés dynamiquement : quiz, sommaire, questions, administration, historique
  doc.addEventListener('click', async e => {
    const cp = e.target.closest('[data-cp]');
    if (cp) {
      const t = cp.closest('.cb,.cp').querySelector('code').textContent;
      copy(t).then(() => { cp.textContent = 'Copié'; setTimeout(() => { cp.textContent = 'Copier'; }, 1500); });
      return;
    }
    const fm = e.target.closest('[data-f]');
    if (fm) { FMT[fm.dataset.f](); return; }
    const qb = e.target.closest('[data-q]');
    if (qb) {
      const z = qb.closest('.quiz');
      if (!z.classList.contains('done')) {
        const bon = +z.dataset.b, k = +qb.dataset.q, bs = z.querySelectorAll('[data-q]');
        z.classList.add('done');
        bs[bon].classList.add('ok');
        if (k !== bon) qb.classList.add('ko');
        z.querySelector('.qr').textContent = k === bon ? 'Bonne réponse.' : 'Raté : la bonne réponse est « ' + bs[bon].textContent + ' ».';
      }
      return;
    }
    const ad = e.target.closest('[data-add]');
    if (ad) { e.preventDefault(); editor(D.cours.find(c => c.id === ad.dataset.add)); return; }
    const s = e.target.closest('[data-s]');
    if (s) { e.preventDefault(); document.getElementById(s.dataset.s).scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); return; }
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (b.id === 'prt') { print(); return; }
    if (d.tab) { onglet = d.tab; progEdit = null; admin(); if (!calm) doc.animate([{ opacity: .4 }, { opacity: 1 }], { duration: 200 }); }
    else if (d.v) { if (await api('valider', { pid: d.v, accepter: !!d.a })) show(true); }
    else if (d.o) {
      const p = d.o.split('|'), dir = +p.pop();
      if (await api('ordre', p[0] === 'c' ? { cours: p[1], dir } : { cours: p[1], id: p[2], dir })) show(true);
    } else if (d.d) {
      const [k, c, l] = d.d.split('|');
      const cc = D.cours.find(x => x.id === c), ll = cc && l ? cc.lecons.find(x => x.id === l) : null, nl = cc ? cc.lecons.length : 0;
      const quoi = k === 'c' ? 'le cours « ' + (cc ? cc.titre : '') + ' »' : 'la leçon « ' + (ll ? ll.titre : '') + ' »';
      const plus = k === 'c' && nl ? (nl > 1 ? 'Ses ' + nl + ' leçons seront supprimées avec lui. ' : 'Sa leçon sera supprimée avec lui. ') : '';
      if (await dlg('Supprimer ' + quoi + ' ?', { ok: 'Supprimer', texte: plus + 'Les sauvegardes automatiques du serveur (dossier data/historique) gardent une trace de l\u2019état précédent.' }) && await api('suppr', k === 'c' ? { cours: c } : { cours: c, id: l })) show(true);
    } else if (d.r) {
      const [c, l, i] = d.r.split('|');
      if (await api('restaurer', { cours: c, id: l, v: +i })) go('#/' + c + '/' + l);
    } else if (d.cl) {
      const c = D.cours.find(x => x.id === d.cl);
      if (await api('couleur', { cours: c.id, couleur: (idx(c) + 1) % PAL.length })) show(true);
    } else if (d.rn) {
      const [k, c, l] = d.rn.split('|'), cc = D.cours.find(x => x.id === c), cible = k === 'c' ? cc : cc.lecons.find(x => x.id === l);
      const t = await dlg('Nouveau titre', { champ: 'Titre', defaut: cible.titre });
      if (t && t.trim() && await api('renommer', k === 'c' ? { cours: c, titre: t } : { cours: c, id: l, titre: t })) show(true);
    } else if (d.mv) {
      const [c, l] = d.mv.split('|'), autres = D.cours.filter(x => x.id !== c);
      if (!autres.length) { await info('Crée d\u2019abord un deuxième cours.'); return; }
      const vers = await dlg('Déplacer la leçon vers', { choix: autres.map(x => [x.id, x.titre]), ok: 'Déplacer' });
      if (vers && await api('deplacer', { cours: c, id: l, vers })) show(true);
    } else if (d.ed) {
      const [c, l] = d.ed.split('|'), cc = D.cours.find(x => x.id === c);
      editor(cc, cc.lecons.find(x => x.id === l));
    } else if (d.fm) basculer();
    else if (d.ask) {
      const v = await dlg('Poser une question', { champs: [{ champ: 'Ton nom', defaut: nomMem, max: 30 }, { champ: 'Écris ta question (500 caractères maximum)', multi: true, max: 500 }], ok: 'Publier' });
      if (!v) return;
      const par = v[0].trim(), t = v[1].trim();
      if (!par || !t) { await info('Indique ton nom et ta question.'); return; }
      nomMem = par;
      if (await api('question', { id: d.ask, texte: t, par })) { toast('Question publiée'); show(true); }
    } else if (d.qa) {
      const [lid, qid] = d.qa.split('|'), q = ((D.questions || {})[lid] || []).find(x => x.id === qid);
      const t = await dlg('Réponse à la question', { multi: true, champ: 'Ta réponse', defaut: q ? q.rep : '', ok: 'Publier' });
      if (t !== null && await api('reponse', { id: lid, qid, texte: t })) show(true);
    } else if (d.dq) {
      const [lid, qid] = d.dq.split('|');
      if (await dlg('Supprimer cette question ?', { ok: 'Supprimer' }) && await api('supprq', { id: lid, qid })) show(true);
    } else if (d.pa) {
      progEdit = lireProg();
      progEdit.push({ jours: [1, 2, 3, 4, 5], debut: '08:00', fin: '10:00', message: 'Le wiki est fermé pendant le contrôle.' });
      $('#prog').innerHTML = progHtml();
    } else if (d.px) {
      progEdit = lireProg(); progEdit.splice(+d.px, 1);
      $('#prog').innerHTML = progHtml();
    } else if (d.ps) {
      if (await api('parametres', { programme: lireProg() })) { progEdit = null; toast('Programmation enregistrée'); admin(); }
    } else if (d.ss) {
      const v = id => $(id).value.trim();
      if (await api('parametres', { site: { nom: v('#s-nom'), titre: v('#s-titre'), recherche: v('#s-rech'), st: $('#s-st').value, amb: $('#s-amb').value, sd: $('#s-sd').value, largeur: +$('#s-w').value } })) { toast('Personnalisation enregistrée'); admin(); }
    } else if (d.sr) {
      if (await api('parametres', { site: {} })) { toast('Valeurs par défaut rétablies'); admin(); }
    } else if (d.sl) {
      const lim = {};
      doc.querySelectorAll('[data-lim]').forEach(i => { lim[i.dataset.lim] = +i.value; });
      if (await api('parametres', { limites: lim })) { toast('Limites enregistrées'); admin(); }
    } else if (d.sc) {
      const na = $('#c-a').value, nb = $('#c-b').value;
      if (!na) { await info('Saisis le nouveau code.'); return; }
      if (na.length < 8 || na.length > 72) { await info('Le code doit faire entre 8 et 72 caractères.'); return; }
      if (na !== nb) { await info('Les deux codes ne sont pas identiques : recopie-les avec soin.'); return; }
      if (await api('codes', { nouveau_admin: na })) { ss.set('code', na); toast('Code modifié'); admin(); }
    } else if (d.gs) {
      onglet = 'securite'; admin(); scrollTo(0, 0); const z = $('#c-a'); if (z) z.focus();
    } else if (d.ci) {
      const i = (D.images || []).find(x => x.nom === d.ci);
      if (i) copy('![](' + i.url + ')').then(() => toast('Code copié : colle-le dans une leçon'));
    } else if (d.si) {
      if (await dlg('Supprimer cette image ?', { ok: 'Supprimer' }) && await api('supprimg', { nom: d.si })) { toast('Image supprimée'); admin(); }
    } else if (d.env) {
      const f = $('#fic').files[0];
      if (!f) { await info('Choisis d\u2019abord une image.'); return; }
      if (await api('televerser', {}, f)) { toast('Image envoyée'); admin(); }
    } else if (b.id === 'exp') {
      const { images, vues, ferme_actif, ferme: fm, maintenant: mt, code_test: ct, ...reste } = D;
      reste.cours = reste.cours.map(c => Object.assign({}, c, { lecons: c.lecons.map(({ nv, ...x }) => x) }));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(reste, null, 1)], { type: 'application/json' }));
      a.download = 'wiki-' + new Date().toISOString().slice(0, 10) + '.json';
      a.click();
    } else if (b.id === 'imp-b') {
      const f = $('#imp-f').files[0];
      if (!f) { await info('Choisis d\u2019abord un fichier de sauvegarde (.json).'); return; }
      let obj;
      try { obj = JSON.parse(await lireFichier(f)); } catch (e) { await info('Ce fichier n\u2019est pas une sauvegarde valide.'); return; }
      if (await dlg('Remplacer tout le contenu actuel par cette sauvegarde ?', { ok: 'Remplacer' }) && await api('importer', { donnees: obj })) { toast('Sauvegarde importée'); admin(); }
    }
  });
  doc.addEventListener('change', async e => {
    if (e.target.type === 'file') { const n = e.target.parentNode.querySelector('.fn'); if (n) n.textContent = e.target.files[0] ? e.target.files[0].name : 'Aucun fichier choisi'; return; }
    const sl = e.target.dataset && e.target.dataset.sel;
    if (sl) { const v = e.target.value; e.target.value = ''; if (v) SEL[sl](v); return; }
    if (e.target.id !== 'rel') return;
    if (await api('parametres', { relecture: e.target.checked })) toast(e.target.checked ? 'Relecture activée' : 'Publication directe activée'); else e.target.checked = !e.target.checked;
  });

  nav.addEventListener('click', e => {
    const g = e.target.closest('[data-g]');
    if (g) {
      const id = g.dataset.g;
      if (shut.has(id)) shut.delete(id); else shut.add(id);
      ls.set('shut', JSON.stringify([...shut]));
      g.parentNode.classList.toggle('shut');
      g.setAttribute('aria-expanded', !shut.has(id));
      return;
    }
    const a = e.target.closest('[data-add]');
    if (!a) return;
    e.preventDefault();
    editor(D.cours.find(c => c.id === a.dataset.add));
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (a && !(e.metaKey || e.ctrlKey || e.shiftKey || e.button)) { e.preventDefault(); go(a.getAttribute('href')); }
  });
  $('#newc').onclick = async () => {
    let titre = '', par = nomMem;
    for (;;) {
      const v = await dlg('Nouveau cours', { champs: [{ champ: 'Nom du cours (ex. Réseaux)', defaut: titre, max: 80 }, { champ: 'Ton nom', defaut: par, max: 30 }], ok: 'Créer' });
      if (!v) return;
      titre = v[0].trim(); par = v[1].trim();
      if (titre && par) break;
      await info(titre ? 'Écris ton nom pour créer le cours.' : 'Indique le nom du cours.');
    }
    nomMem = par;
    if (await api('cours', { titre, par })) { drawNav(); if (!cur) show(); }
  };
  $('#login').onclick = async () => {
    ss.set('code', ''); ss.set('role', ''); badge();
    if (!await api('lire', {})) { const x = await charger(); if (x) majD(x); }
    show();
  };
  $('#close').onclick = basculer;
  $('#adm').onclick = () => go('#/admin');
  $('#find').onclick = chercher;

  // "/" ou Ctrl+K : retour à l'accueil, curseur dans la recherche (hors zones de saisie)
  addEventListener('keydown', e => {
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && (e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey)))) {
      e.preventDefault(); chercher();
    }
  });
  addEventListener('hashchange', () => { if (location.hash !== route) { route = location.hash; show(); } });
  addEventListener('scroll', () => {
    $('#progress').style.transform = 'scaleX(' + root.scrollTop / ((root.scrollHeight - root.clientHeight) || 1) + ')';
  }, { passive: true });

  // Menu de gauche : ouvert par défaut, tiroir sur téléphone, masquable ailleurs (choix mémorisé)
  const mobile = () => matchMedia('(max-width:640px)').matches;
  const ouvert = () => mobile() ? side.classList.contains('open') : !document.body.classList.contains('nosb');
  const majMenu = () => $('#menu').setAttribute('aria-expanded', ouvert());
  $('#menu').onclick = () => {
    if (mobile()) side.classList.toggle('open');
    else { document.body.classList.toggle('nosb'); ls.set('sb2', document.body.classList.contains('nosb') ? '0' : '1'); }
    majMenu();
  };
  $('#scrim').onclick = () => { side.classList.remove('open'); majMenu(); };
  if (ls.get('sb2') === '0') document.body.classList.add('nosb');
  majMenu();

  const setTheme = t => { root.dataset.theme = t; ls.set('t', t); $('#theme').textContent = t === 'dark' ? 'Clair' : 'Sombre'; };
  $('#theme').onclick = () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  setTheme(root.dataset.theme || ls.get('t') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  badge();
  charger().then(d => {
    if (!d) { doc.innerHTML = '<h1>Serveur injoignable</h1><p>Vérifie que le serveur exécute PHP en ouvrant <code>test.php</code>.</p>'; return; }
    majD(d); badge(); show();
  });
  // Les pages déjà ouvertes se mettent à jour quand le wiki ferme ou rouvre
  setInterval(async () => {
    if (document.hidden || document.getElementById('et') || document.querySelector('.dlg') || document.querySelector('.rule')) return;
    const d = await charger();
    if (!d) return;
    const change = !!d.ferme_actif !== ferme();
    majD(d);
    if (change) show(); else { drawNav(); admBtn(); if ($('#q')) resultats($('#q').value); }
  }, 30000);
})();
