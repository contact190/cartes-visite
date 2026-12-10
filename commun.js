/* Cartes de visite QR : code partagé par les 3 pages (admin, écran du client, page publique). */
window.CV = (() => {
  const CONFIG = {
    url: 'https://aqvxyutpzjvtblqycyoc.supabase.co',
    cle: 'sb_publishable_HmKmgzbS3uKupw7OBGAx8Q_HfnCfMt1',
    site: 'https://contact190.github.io/cartes-visite/'
  };
  const sb = window.supabase.createClient(CONFIG.url, CONFIG.cle);

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nomComplet = c => [c.prenom, c.nom].filter(Boolean).join(' ');
  const chiffres = s => String(s || '').replace(/[^\d+]/g, '');
  // Numéro international sans + (Algérie par défaut : 0550... -> 213550...)
  const telInt = s => {
    let t = chiffres(s).replace(/^\+/, '').replace(/^00/, '');
    if (/^0\d{8,9}$/.test(t)) t = '213' + t.slice(1);
    return t;
  };
  const lum = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return 0; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };

  const lienPublic = slug => CONFIG.site + 'c.html?s=' + encodeURIComponent(slug);
  const lienScan = slug => lienPublic(slug) + '&q=1';
  const lienClient = (slug, cle) => CONFIG.site + 'e.html?s=' + encodeURIComponent(slug) + '&k=' + encodeURIComponent(cle);

  const ve = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  function vcard(c) {
    const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${ve(c.nom)};${ve(c.prenom)};;;`, `FN:${ve(nomComplet(c) || c.societe)}`];
    if (c.societe) L.push('ORG:' + ve(c.societe));
    if (c.poste) L.push('TITLE:' + ve(c.poste));
    if (c.telephone) L.push('TEL;TYPE=CELL:+' + telInt(c.telephone));
    if (c.whatsapp && telInt(c.whatsapp) !== telInt(c.telephone)) L.push('TEL;TYPE=CELL:+' + telInt(c.whatsapp));
    if (c.email) L.push('EMAIL;TYPE=INTERNET:' + c.email.trim());
    if (c.adresse) L.push('ADR;TYPE=WORK:;;' + ve(c.adresse) + ';;;;');
    if (c.slug) L.push('URL:' + lienPublic(c.slug));
    if (c.site) L.push('URL:' + c.site.trim());
    L.push('END:VCARD');
    return L.join('\r\n') + '\r\n';
  }
  // Ouvre la fiche contact sur le téléphone (iPhone : fiche « Créer un contact » ; Android : fichier à ouvrir)
  function enregistrerContact(c) {
    const b = new Blob([vcard(c)], { type: 'text/vcard;charset=utf-8' });
    const u = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = u; a.download = (c.slug || 'contact') + '.vcf';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }

  // QR en points ronds, repères carrés (comme la carte modèle)
  function qrSvg(texte, encre) {
    if (!window.qrcode) return '';
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const q = qrcode(0, 'M'); q.addData(texte, 'Byte'); q.make();
    const n = q.getModuleCount();
    const rep = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!rep(r, c) && q.isDark(r, c)) d += `<circle cx="${c + .5}" cy="${r + .5}" r=".42"/>`;
    const fp = (x, y) => `<path fill-rule="evenodd" d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
    return `<svg viewBox="-.5 -.5 ${n + 1} ${n + 1}" role="img" aria-label="QR code"><g fill="${encre}">${d}${fp(0, 0)}${fp(n - 7, 0)}${fp(0, n - 7)}</g></svg>`;
  }

  const ICO = {
    wa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 21l1.6-4.6A9 9 0 1 1 8 19.6z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 .8a5 5 0 0 1-2.3-2.3l.8-1-1-2z"/></svg>',
    tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    lieu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>'
  };

  const PAPIER = '#e9eaec', ENCRE = '#24272b';
  // Carte carrée qui se retourne : face infos + face QR. qr = texte du QR (le lien de scan).
  function carteHTML(c, qr, opts = {}) {
    const surCouleur = lum(c.couleur) > 0.6 ? '#14161a' : '#f4f4f2';
    const lb = c.inverse ? c.couleur : PAPIER, lf = c.inverse ? surCouleur : ENCRE;
    const qb = c.inverse ? PAPIER : c.couleur, qf = c.inverse ? ENCRE : surCouleur;
    const it = [];
    if (c.whatsapp || c.telephone) it.push(['wa', c.whatsapp || c.telephone]);
    if (c.whatsapp && c.telephone && telInt(c.whatsapp) !== telInt(c.telephone)) it.push(['tel', c.telephone]);
    if (c.email) it.push(['mail', c.email]); else if (c.site) it.push(['web', c.site.replace(/^https?:\/\//, '')]);
    const lignes = it.slice(0, 3).map(([k, v]) => `<li>${ICO[k]}${esc(v)}</li>`).join('');
    return `<div class="carte${opts.cls ? ' ' + opts.cls : ''}" style="--lb:${esc(lb)};--lf:${lf};--qb:${esc(qb)}" ${opts.fixe ? '' : 'role="button" tabindex="0" aria-label="Retourner la carte"'}><div class="int">
      <div class="face infos"><div class="haut"><span>${esc(c.poste)}</span>${c.logo ? `<img src="${esc(c.logo)}" alt="">` : ''}</div>
        <div class="qui"><b class="nm">${esc(nomComplet(c) || 'Votre nom')}</b><span class="soc">${esc(c.societe)}</span></div>
        <ul>${lignes}</ul></div>
      ${opts.fixe ? '' : `<div class="face faceqr">${qrSvg(qr || 'https://contact190.github.io', qf)}</div>`}
    </div></div>`;
  }
  // Retournement au toucher, pour toutes les cartes de la page
  function activerRetournement(racine = document) {
    const f = e => {
      const k = e.target.closest('.carte[role=button]'); if (!k) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); k.classList.toggle('retournee');
    };
    racine.addEventListener('click', f); racine.addEventListener('keydown', f);
  }

  const COULEURS = ['#3f4441', '#1a1a1a', '#14213d', '#0b5d4b', '#0d7680', '#b5121b', '#e07a10', '#6b2fb3', '#c9a227'];
  const CHAMPS = [
    ['prenom', 'Prénom'], ['nom', 'Nom'], ['poste', 'Poste'], ['societe', 'Entreprise'],
    ['telephone', 'Téléphone', 'tel'], ['whatsapp', 'WhatsApp (si différent)', 'tel'],
    ['email', 'E-mail', 'email'], ['site', 'Site web', 'url'], ['adresse', 'Adresse']
  ];
  // Formulaire de carte (même formulaire pour l'admin et le client). onChange(c) à chaque modification.
  function formulaireCarte(boite, c, onChange) {
    boite.innerHTML = `
      <div class="ch"><span class="lab">Couleur</span><div class="nuancier">${COULEURS.map(p => `<button type="button" data-col="${p}" style="background:${p}" aria-label="Couleur ${p}"></button>`).join('')}<input type="color" data-colin aria-label="Autre couleur"></div></div>
      <label class="bascule"><input type="checkbox" data-inv> Inverser (infos sur la couleur, QR sur fond clair)</label>
      <div class="ch"><span class="lab">Logo</span><div class="logo"><div class="apercu" data-logoap></div>
        <label class="btn">Choisir une image<input type="file" accept="image/*" data-logoin hidden></label>
        <button type="button" class="btn" data-logodel>Retirer</button></div></div>
      <div class="deux">${CHAMPS.map(([k, l, t]) => `<label class="ch"><span class="lab">${l}</span><input data-f="${k}" ${t ? `type="${t}" inputmode="${t}"` : ''} autocomplete="off"></label>`).join('')}</div>`;
    const maj = () => {
      boite.querySelectorAll('[data-f]').forEach(i => i.value = c[i.dataset.f] || '');
      boite.querySelectorAll('[data-col]').forEach(b => b.setAttribute('aria-pressed', b.dataset.col.toLowerCase() === (c.couleur || '').toLowerCase()));
      boite.querySelector('[data-colin]').value = c.couleur || '#3f4441';
      boite.querySelector('[data-inv]').checked = !!c.inverse;
      boite.querySelector('[data-logoap]').innerHTML = c.logo ? `<img src="${esc(c.logo)}" alt="Logo">` : '<small>Aucun</small>';
      boite.querySelector('[data-logodel]').hidden = !c.logo;
    };
    maj();
    boite.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.f) c[t.dataset.f] = t.value;
      else if (t.hasAttribute('data-colin')) { c.couleur = t.value; }
      else if (t.hasAttribute('data-inv')) c.inverse = t.checked;
      else return;
      if (!t.dataset.f) maj();
      onChange(c);
    });
    boite.addEventListener('click', e => {
      const b = e.target.closest('[data-col]');
      if (b) { c.couleur = b.dataset.col; maj(); onChange(c); }
      if (e.target.closest('[data-logodel]')) { c.logo = ''; maj(); onChange(c); }
    });
    boite.querySelector('[data-logoin]').addEventListener('change', e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { const img = new Image(); img.onload = () => {
        const s = Math.min(1, 320 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        c.logo = cv.toDataURL('image/png'); maj(); onChange(c); e.target.value = '';
      }; img.src = rd.result; };
      rd.readAsDataURL(f);
    });
    return { maj };
  }

  let tt;
  function toast(m) {
    let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400);
  }
  async function copier(txt, ok) {
    try { await navigator.clipboard.writeText(txt); toast(ok || 'Copié'); }
    catch (e) { prompt('Copiez ce lien :', txt); }
  }

  return { CONFIG, sb, $, esc, nomComplet, telInt, lienPublic, lienScan, lienClient, vcard, enregistrerContact, qrSvg, carteHTML, activerRetournement, formulaireCarte, toast, copier, ICO };
})();
