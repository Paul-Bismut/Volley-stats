/* VolleyStats — noyau : référentiels, matchs, rejeu (score / rotations), stats, stats adverses déduites */
(function () {
  'use strict';
  const VS = (window.VS = {});
  const PREFIX = 'vs2_';

  /* ================= Référentiels ================= */
  VS.POSITIONS = { P: 'Passeur', R4: 'Réceptionneur-attaquant', C: 'Central', PT: 'Pointu', L: 'Libéro' };
  VS.DEFAULT_ROSTER = [
    { num: 1, name: 'Camille', pos: 'P' }, { num: 3, name: 'Dominique', pos: 'L' }, { num: 4, name: 'Sacha', pos: 'R4' },
    { num: 5, name: 'Lou', pos: 'L' }, { num: 6, name: 'Noa', pos: 'P' }, { num: 7, name: 'Alex', pos: 'R4' },
    { num: 8, name: 'Yaël', pos: 'R4' }, { num: 9, name: 'Charlie', pos: 'PT' }, { num: 10, name: 'Morgan', pos: 'C' },
    { num: 11, name: 'Andrea', pos: 'C' }, { num: 12, name: 'Eden', pos: 'C' }, { num: 15, name: 'Louison', pos: 'PT' },
  ];
  const DEFAULT_LINEUP = [1, 7, 10, 9, 4, 12];
  const DEFAULT_LIBERO = 5;

  VS.SKILLS = {
    S: { label: 'Service', key: 'S' }, R: { label: 'Réception', key: 'R' }, E: { label: 'Passe', key: 'P' },
    A: { label: 'Attaque', key: 'A' }, B: { label: 'Contre', key: 'C' }, D: { label: 'Défense', key: 'D' },
    X: { label: 'Relance', key: 'L' },
    F: { label: 'Faute diverse', key: 'F' },
  };
  VS.SKILL_ORDER = ['S', 'R', 'E', 'A', 'B', 'D', 'X'];
  VS.GRADES = {
    '#': { label: 'Parfait / point', color: '#16a34a', cls: 'g-hash' },
    '+': { label: 'Positif', color: '#65a30d', cls: 'g-plus' },
    '!': { label: 'Moyen', color: '#ca8a04', cls: 'g-excl' },
    '-': { label: 'Négatif', color: '#ea580c', cls: 'g-minus' },
    '/': { label: 'Contré / renvoyé', color: '#9333ea', cls: 'g-slash' },
    '=': { label: 'Faute', color: '#dc2626', cls: 'g-eq' },
  };
  VS.GRADE_ORDER = ['#', '+', '!', '-', '/', '='];
  VS.HINTS = {
    S: { '#': 'Ace', '+': 'Réception adverse en difficulté', '!': 'Réception adverse moyenne', '-': 'Réception adverse parfaite', '/': 'Retour direct adverse', '=': 'Faute de service' },
    R: { '#': 'Parfaite', '+': 'Positive', '!': 'Moyenne', '-': 'Négative', '/': 'Renvoyée chez l\'adversaire', '=': 'Ace subi' },
    E: { '#': 'Parfaite', '+': 'Bonne', '!': 'Moyenne', '-': 'Difficile', '/': 'Renvoyée', '=': 'Faute de passe' },
    A: { '#': 'Point', '+': 'Défense adverse en difficulté', '!': 'Remise en jeu', '-': 'Défendue facilement', '/': 'Contrée', '=': 'Faute (filet, dehors)' },
    B: { '#': 'Point de contre', '+': 'Touche positive', '!': 'Touche neutre', '-': 'Touche négative', '/': 'Contre-out', '=': 'Faute (filet)' },
    D: { '#': 'Parfaite', '+': 'Positive', '!': 'Moyenne', '-': 'Difficile', '/': 'Renvoi direct', '=': 'Balle tombée' },
    X: { '#': 'Parfaite / balle contrôlée', '+': 'Bonne relance', '!': 'Relance moyenne', '-': 'Relance difficile', '/': 'Contrée / renvoyée', '=': 'Faute de relance' },
    F: { '=': 'Faute (filet, 4 touches, pied…)' },
  };
  VS.hint = (s, g) => (VS.HINTS[s] && VS.HINTS[s][g]) || (VS.GRADES[g] ? VS.GRADES[g].label : '');

  /** Zones cibles de la passe (disposition terrain : avant 4-3-2, arrière 5-6-1) */
  VS.TARGETS = { 4: 'Aile gauche', 3: 'Centre', 2: 'Aile droite', 5: 'Arrière gauche', 6: 'Pipe (arrière centre)', 1: 'Arrière droite' };
  VS.TARGET_ORDER = [4, 3, 2, 5, 6, 1];
  VS.TARGET_COLORS = { 4: '#3b82f6', 3: '#22c55e', 2: '#f59e0b', 5: '#06b6d4', 6: '#a855f7', 1: '#ec4899' };

  /** Actions directes de l'adversaire (le reste est déduit de nos actions) */
  VS.OPP_ACTIONS = [
    { id: 'S#', skill: 'S', grade: '#', label: 'Ace adverse (sans touche)', cls: 'pt-them' },
    { id: 'A#', skill: 'A', grade: '#', label: 'Attaque adverse gagnante (sans touche)', cls: 'pt-them' },
    { id: 'S=', skill: 'S', grade: '=', label: 'Faute de service adverse', cls: 'pt-us' },
    { id: 'A=', skill: 'A', grade: '=', label: 'Faute d\'attaque adverse', cls: 'pt-us' },
    { id: 'F=', skill: 'F', grade: '=', label: 'Autre faute adverse (filet, 4 touches…)', cls: 'pt-us' },
  ];

  /** Qui marque suite à une action (du point de vue de l'équipe qui l'exécute) */
  VS.outcome = function (skill, grade) {
    if (grade === '=') return 'them';
    if (grade === '#' && (skill === 'S' || skill === 'A' || skill === 'B')) return 'us';
    if (grade === '/' && (skill === 'A' || skill === 'B')) return 'them';
    return null;
  };
  VS.flip = (o) => (o === 'us' ? 'them' : o === 'them' ? 'us' : null);
  VS.teamOf = (e) => e.team || 'us';
  VS.isAction = (e) => !e.kind || e.kind === 'action';
  VS.evOutcome = function (e) {
    if (e.kind === 'point') return e.winner;
    if (!VS.isAction(e)) return null;
    const o = VS.outcome(e.skill, e.grade);
    return VS.teamOf(e) === 'them' ? VS.flip(o) : o;
  };
  VS.isSetOver = function (set, us, them) {
    const target = set >= 5 ? 15 : 25;
    return (us >= target || them >= target) && Math.abs(us - them) >= 2;
  };

  /* ================= Utilitaires ================= */
  VS.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  VS.uid = () => Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 8);
  VS.fmt = function (t) {
    if (!isFinite(t) || t < 0) t = 0;
    t = Math.floor(t);
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60, p = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
  };
  VS.pct = (v) => (v == null || !isFinite(v) ? '–' : Math.round(v * 100) + ' %');
  VS.fmtDate = (d) => { if (!d) return ''; const [y, m, j] = d.split('-'); return j ? `${j}/${m}/${y}` : d; };
  VS.load = function (key, fallback) { try { const v = localStorage.getItem(PREFIX + key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } };
  VS.save = function (key, val) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(val)); return true; } catch (e) { VS.toast('Stockage du navigateur plein : exportez puis supprimez d\'anciens matchs.', 'error'); return false; }
  };
  VS.remove = function (key) { try { localStorage.removeItem(PREFIX + key); } catch (e) { /* */ } };

  /* ================= Effectif ================= */
  let rosterContext = null;
  VS.baseRoster = function () {
    const r = VS.load('roster', null);
    return (Array.isArray(r) && r.length >= 6 ? r : VS.DEFAULT_ROSTER).slice().sort((a, b) => a.num - b.num);
  };
  VS.getRoster = function (match) {
    const snapshot = match && Array.isArray(match.roster) ? match.roster : rosterContext;
    if (Array.isArray(snapshot) && snapshot.length >= 6) return snapshot.slice().sort((a, b) => a.num - b.num);
    return VS.baseRoster();
  };
  VS.useMatchRoster = function (match) {
    if (!Array.isArray(match.roster) || match.roster.length < 6) { match.roster = VS.baseRoster(); VS.save('m_' + match.id, match); }
    rosterContext = match.roster;
    return VS.getRoster(match);
  };
  VS.player = function (num, roster) { return VS.getRoster(roster && { roster }).find((p) => p.num === num) || { num, name: 'n°' + num, pos: '' }; };
  VS.pname = (num, roster) => '#' + num + ' ' + VS.player(num, roster).name;
  VS.rosterText = (roster) => (roster || VS.getRoster()).map((p) => `${p.num};${p.name};${p.pos}`).join('\n');
  VS.parseRoster = function (text) {
    const out = [], seen = new Set();
    (text || '').split(/\r?\n/).forEach((l) => {
      const parts = l.split(/[;,\t]/).map((s) => (s || '').trim());
      const num = parseInt(parts[0], 10);
      if (!num || seen.has(num)) return;
      seen.add(num);
      const pos = (parts[2] || '').toUpperCase();
      out.push({ num, name: parts[1] || 'Joueur ' + num, pos: VS.POSITIONS[pos] ? pos : 'R4' });
    });
    return out.sort((a, b) => a.num - b.num);
  };
  VS.defaultLineup = function (roster) {
    roster = roster || VS.baseRoster();
    const nums = roster.map((p) => p.num);
    if (DEFAULT_LINEUP.every((n) => nums.includes(n))) return DEFAULT_LINEUP.slice();
    const used = new Set();
    const take = (pos) => { const p = roster.find((x) => x.pos === pos && !used.has(x.num)); if (p) { used.add(p.num); return p.num; } return null; };
    let lu = ['P', 'R4', 'C', 'PT', 'R4', 'C'].map(take);
    const rest = roster.filter((p) => !used.has(p.num) && p.pos !== 'L').concat(roster.filter((p) => !used.has(p.num) && p.pos === 'L'));
    lu = lu.map((n) => { if (n != null) return n; const p = rest.shift(); return p ? p.num : null; });
    return lu.every((n) => n != null) ? lu : roster.slice(0, 6).map((p) => p.num);
  };
  VS.defaultLibero = function (roster) {
    roster = roster || VS.baseRoster();
    const l = roster.find((p) => p.num === DEFAULT_LIBERO && p.pos === 'L') || roster.find((p) => p.pos === 'L');
    return l ? l.num : null;
  };

  /* ================= Matchs ================= */
  /* Mode statique (GitHub Pages) : les matchs viennent de window.VS_STATIC, en lecture seule. */
  VS.STATIC = window.VS_STATIC || null;
  if (VS.STATIC) {
    VS.STATIC.matches.forEach((m) => { if (!Array.isArray(m.roster) || m.roster.length < 6) m.roster = VS.baseRoster(); });
    VS.load = (key, fallback) => (key === 'index' ? VS.STATIC.matches.map((m) => m.id) : key.startsWith('m_') ? (VS.STATIC.matches.find((m) => 'm_' + m.id === key) || fallback) : key === 'current' ? (VS.STATIC.current || VS.STATIC.matches[0].id) : fallback);
    VS.save = () => true; VS.remove = () => {};
  }
  VS.listMatches = function () {
    return VS.load('index', []).map((id) => {
      const m = VS.load('m_' + id, null);
      if (m && (!Array.isArray(m.roster) || m.roster.length < 6)) { m.roster = VS.baseRoster(); VS.save('m_' + id, m); }
      return m;
    }).filter(Boolean)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);
  };
  VS.getMatch = (id) => (id ? VS.load('m_' + id, null) : null);
  VS.saveMatch = function (m) {
    if (!Array.isArray(m.roster) || m.roster.length < 6) m.roster = VS.baseRoster();
    m.updatedAt = Date.now();
    const ok = VS.save('m_' + m.id, m);
    const idx = VS.load('index', []);
    if (!idx.includes(m.id)) { idx.push(m.id); VS.save('index', idx); }
    VS.save('current', m.id);
    return ok;
  };
  VS.deleteMatch = function (id) { VS.remove('m_' + id); VS.save('index', VS.load('index', []).filter((x) => x !== id)); if (VS.load('current') === id) VS.remove('current'); };
  VS.currentMatch = function () {
    const q = new URLSearchParams(location.search).get('match');
    return VS.getMatch(q) || VS.getMatch(VS.load('current', null)) || VS.listMatches()[0] || null;
  };
  VS.newMatch = function (info) {
    const roster = (info.roster || VS.getRoster()).map((p) => Object.assign({}, p));
    return { id: VS.uid(), opp: info.opp || 'Adversaire', date: info.date || new Date().toISOString().slice(0, 10), comp: info.comp || '', createdAt: Date.now(), roster, sets: [info.set1], events: [] };
  };

  /* ================= Rejeu : score, sets, rotations, service =================
     Les événements sont rejoués dans l'ordre de saisie ; le set, le score, la rotation
     et « qui sert » sont recalculés à chaque fois (une annulation corrige donc tout). */
  /* Match importe d'anciennes statistiques (totaux par joueur, sans ordre des actions) :
     pas de score ni de rotation reconstitues ; chaque action forme son propre echange. */
  function replayAggregate(m, roster) {
    const ag = m.aggregate || {};
    const st = { set: 1, us: 0, them: 0, setsUs: 0, setsThem: 0, setScores: [], over: false, rally: 1, needsConfig: false, aggregate: true };
    (ag.setScores || []).forEach((s, i) => { st.setScores.push({ set: i + 1, us: s.us, them: s.them }); if (s.us > s.them) st.setsUs++; else if (s.them > s.us) st.setsThem++; });
    const out = m.events.map((ev, i) => {
      const a = Object.assign({}, ev, { set: ev.set || 1, rally: i + 1, rot: 1, srot: 1, weServed: 'weServed' in ev ? ev.weServed : undefined, us: 0, them: 0 });
      const w = VS.evOutcome(ev); if (w) a.winner = w;
      return a;
    });
    st.cfg = (m.sets && m.sets[0]) || { lineup: roster.slice(0, 6).map((p) => p.num), libero: null, weServeFirst: true };
    st.base = st.cfg.lineup.slice(); st.lineup = st.base.slice(); st.libero = st.cfg.libero || null; st.rot = 0; st.weServe = true; st.setterPos = null;
    return { events: out, state: st };
  }
  VS.replay = function (m) {
    const roster = VS.getRoster(m);
    rosterContext = roster;
    if (m.aggregate) return replayAggregate(m, roster);
    const out = [];
    const st = { set: 1, us: 0, them: 0, setsUs: 0, setsThem: 0, setScores: [], over: false, rally: 1, needsConfig: false };
    let cfg = m.sets[0];
    let base = cfg.lineup.slice(), rot = 0, weServe = !!cfg.weServeFirst, lib = cfg.libero || null;
    const setterPos = () => { const si = base.findIndex((n) => VS.player(n, roster).pos === 'P'); return si >= 0 ? (((si - rot) % 6) + 6) % 6 + 1 : null; };
    function closeSet() {
      st.setScores.push({ set: st.set, us: st.us, them: st.them });
      if (st.us > st.them) st.setsUs++; else if (st.them > st.us) st.setsThem++;
      if (st.setsUs === 3 || st.setsThem === 3) { st.over = true; return; }
      const prev = cfg;
      st.set++; st.us = 0; st.them = 0; st.rally = 1; rot = 0;
      cfg = m.sets[st.set - 1];
      st.needsConfig = !cfg;
      if (!cfg) cfg = { lineup: prev.lineup.slice(), libero: prev.libero, weServeFirst: !prev.weServeFirst };
      base = cfg.lineup.slice(); weServe = !!cfg.weServeFirst; lib = cfg.libero || null;
    }
    for (const ev of m.events) {
      const a = Object.assign({}, ev, { set: st.set, rally: st.rally, rot: rot + 1, srot: setterPos() || rot + 1, weServed: weServe, us: st.us, them: st.them });
      if (st.over) { a.ignored = true; out.push(a); continue; }
      if (ev.kind === 'sub') { const k = base.indexOf(ev.out); if (k >= 0) base[k] = ev.in; out.push(a); continue; }
      if (ev.kind === 'lineup') { /* correction manuelle des positions (P1..P6 actuelles) */
        if (Array.isArray(ev.lineup) && ev.lineup.length === 6) { base = []; ev.lineup.forEach((n, i) => { base[(i + rot) % 6] = n; }); }
        if ('libero' in ev) lib = ev.libero || null;
        if (typeof ev.weServe === 'boolean') weServe = ev.weServe;
        out.push(a); continue;
      }
      if (ev.kind === 'setend') { out.push(a); a.setEnd = true; closeSet(); continue; }
      const w = VS.evOutcome(ev);
      if (w === 'us') { st.us++; if (!weServe) { rot = (rot + 1) % 6; weServe = true; } }
      else if (w === 'them') { st.them++; weServe = false; }
      a.us = st.us; a.them = st.them;
      out.push(a);
      if (w) {
        a.winner = w; st.rally++;
        if (VS.isSetOver(st.set, st.us, st.them)) { a.setEnd = true; closeSet(); }
      }
    }
    st.cfg = cfg; st.rot = rot; st.weServe = weServe; st.base = base;
    st.lineup = base.map((_, i) => base[(i + rot) % 6]);
    st.libero = lib;
    st.setterPos = setterPos();
    return { events: out, state: st };
  };

  /* ================= Stats adverses déduites (« l'inverse » de nos actions) =================
     Notre réception → service adverse ; notre service → réception adverse ;
     notre attaque → contre / défense adverse ; nos contres et défenses → attaque adverse.
     + les actions adverses saisies directement (aces, fautes, attaques gagnantes sans touche). */
  const MAP_R_TO_S = { '#': '-', '+': '-', '!': '!', '-': '+', '/': '/', '=': '#' };
  const MAP_S_TO_R = { '#': '=', '+': '-', '!': '!', '-': '#', '/': '/' };
  const MAP_A_TO_D = { '#': '=', '+': '-', '!': '!', '-': '+' };
  const MAP_D_TO_A = { '#': '-', '+': '-', '!': '!', '-': '+', '/': '+', '=': '#' };
  const MAP_B_TO_A = { '#': '/', '/': '#', '+': '-', '!': '!', '-': '+' };
  VS.deriveOpp = function (events) {
    const out = [];
    const mk = (src, skill, grade) => ({ id: src.id + '_o', set: src.set, rally: src.rally, team: 'them', player: null, skill, grade, derived: true, us: src.us, them: src.them, weServed: src.weServed, srot: src.srot, src: src.id });
    let key = null, def = null;
    const flush = () => {
      if (!def) return;
      let g = null, src = def.d || def.b;
      if (def.d) g = MAP_D_TO_A[def.d.grade]; else if (def.b) g = MAP_B_TO_A[def.b.grade];
      if (g) out.push(mk(src, 'A', g));
      def = null;
    };
    for (const e of events) {
      if (!VS.isAction(e) || e.ignored) continue;
      const k = e.set + ':' + e.rally;
      if (k !== key) { flush(); key = k; }
      if (VS.teamOf(e) === 'them') { flush(); out.push(e); continue; }
      if (e.skill === 'B') {
        if (def && def.d) flush();
        if (!def) def = {};
        if (!def.b) def.b = e; // double contre : une seule attaque adverse
        if (e.grade === '#' || e.grade === '/' || e.grade === '=') flush();
        continue;
      }
      if (e.skill === 'D') {
        if (def && def.d) flush();
        if (!def) def = {};
        def.d = e;
        continue;
      }
      flush();
      if (e.skill === 'R' && MAP_R_TO_S[e.grade]) out.push(mk(e, 'S', MAP_R_TO_S[e.grade]));
      else if (e.skill === 'S' && MAP_S_TO_R[e.grade]) out.push(mk(e, 'R', MAP_S_TO_R[e.grade]));
      else if (e.skill === 'A') {
        if (e.grade === '/') out.push(mk(e, 'B', '#'));
        else if (MAP_A_TO_D[e.grade]) out.push(mk(e, 'D', MAP_A_TO_D[e.grade]));
      }
    }
    flush();
    return out;
  };

  /* ================= Statistiques ================= */
  VS.computeStats = function (events, team) {
    team = team || 'us';
    const roster = rosterContext || VS.getRoster();
    const mk = () => { const c = { misc: 0, total: 0 }; VS.SKILL_ORDER.forEach((s) => { c[s] = { '#': 0, '+': 0, '!': 0, '-': 0, '/': 0, '=': 0, tot: 0 }; }); return c; };
    const T = mk();
    const map = new Map();
    const getP = (num) => { if (!map.has(num)) { const info = VS.player(num, roster); map.set(num, Object.assign({ num, name: info.name, pos: info.pos }, mk())); } return map.get(num); };
    for (const e of events || []) {
      if (!VS.isAction(e) || e.ignored || VS.teamOf(e) !== team) continue;
      if (e.skill === 'F') { T.misc++; T.total++; if (e.player) { const p = getP(e.player); p.misc++; p.total++; } continue; }
      if (!T[e.skill]) continue;
      // Une passe (E) est désormais sans qualité : compter le geste, sans remplir de case qualité.
      if (e.skill !== 'E' && !VS.GRADES[e.grade]) continue;
      if (VS.GRADES[e.grade]) T[e.skill][e.grade]++;
      T[e.skill].tot++; T.total++;
      if (e.player && team === 'us') { const p = getP(e.player); if (VS.GRADES[e.grade]) p[e.skill][e.grade]++; p[e.skill].tot++; p.total++; }
    }
    const ratio = (a, b) => (b ? a / b : null);
    const derive = (c) => {
      const S = c.S, R = c.R, A = c.A, B = c.B, D = c.D, E = c.E, X = c.X;
      return {
        srvTot: S.tot, ace: S['#'], srvErr: S['='], srvEff: ratio(S['#'] - S['='], S.tot),
        recTot: R.tot, recPerf: R['#'], recPos: R['#'] + R['+'], recErr: R['='], recPosPct: ratio(R['#'] + R['+'], R.tot), recPerfPct: ratio(R['#'], R.tot),
        attTot: A.tot, kill: A['#'], attErr: A['='], attBlk: A['/'], killPct: ratio(A['#'], A.tot), attEff: ratio(A['#'] - A['='] - A['/'], A.tot),
        blkTot: B.tot, blkPts: B['#'],
        digTot: D.tot, digPos: D['#'] + D['+'], digErr: D['='], digPosPct: ratio(D['#'] + D['+'], D.tot),
        setTot: E.tot, setErr: E['='],
        relanceTot: X.tot, relancePts: X['#'], relanceErr: X['='], relancePosPct: ratio(X['#'] + X['+'], X.tot),
        pts: S['#'] + A['#'] + B['#'],
        // fautes directes : service, ace subi, attaque (faute / contrée), filet au contre, passe, fautes diverses
        // (une défense « balle tombée » ou un contre-out ne sont pas comptés : ce sont des points d'attaque adverses)
        errs: S['='] + R['='] + A['='] + A['/'] + B['='] + E['='] + X['='] + c.misc,
      };
    };
    const players = [...map.values()].sort((a, b) => a.num - b.num);
    players.forEach((p) => (p.d = derive(p)));
    T.d = derive(T);
    return { players, team: T };
  };

  /** Catégorie d'un point (pour « d'où viennent les points ») */
  VS.pointReason = function (e) {
    if (e.kind === 'point') return 'Point non détaillé';
    const us = VS.teamOf(e) === 'us';
    if (e.winner === 'us') {
      if (us) return { A: 'Attaque', B: 'Contre', S: 'Ace' }[e.skill] || 'Autre';
      return { S: 'Faute de service adverse', A: 'Faute d\'attaque adverse' }[e.skill] || 'Autre faute adverse';
    }
    if (!us) return { A: 'Attaque adverse', S: 'Ace adverse' }[e.skill] || 'Point adverse';
    if (e.skill === 'D' || (e.skill === 'B' && e.grade === '/')) return 'Attaque adverse';
    if (e.skill === 'R') return 'Ace adverse';
    if (e.skill === 'S') return 'Faute de service';
    if (e.skill === 'A') return e.grade === '/' ? 'Attaque contrée' : 'Faute d\'attaque';
    return 'Autre faute';
  };

  /** Passes : contexte (qualité de la réception précédente) et attaque qui suit */
  VS.setsAnalysis = function (events) {
    const roster = rosterContext || VS.getRoster();
    const list = [];
    let key = null, prev = null, pendingSet = null;
    for (const e of events) {
      if (!VS.isAction(e) || e.ignored) continue;
      const k = e.set + ':' + e.rally;
      if (k !== key) { key = k; prev = null; pendingSet = null; }
      if (VS.teamOf(e) !== 'us') { prev = null; pendingSet = null; continue; }
      if (pendingSet) { if (e.skill === 'A') pendingSet.attack = e; pendingSet = null; }
      if (e.skill === 'E') {
        const ctx = prev && prev.skill === 'R' ? 'R' + prev.grade : prev && (prev.skill === 'D' || prev.skill === 'B') ? 'T' : 'X';
        const item = { set: e, ctx, attack: null };
        list.push(item); pendingSet = item;
      }
      prev = e;
    }
    return list;
  };

  /* ================= UI : icônes, en-tête, toast, modale ================= */
  VS.icons = {
    play: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z"/></svg>',
    fwd: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z"/></svg>',
    upload: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M5 20h14v-2H5v2zm7-18l-6 6h4v6h4V8h4l-6-6z"/></svg>',
    ball: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="10"/><path d="M12 2c3 3 4 7 3 10M3.5 8c4-1 8 0 11 3M5 18.5c1-4 4-7 8-8.5M12 12c2 3 5 5 9 5"/></svg>',
  };
  VS.header = function (active, match) {
    if (!match) rosterContext = null;
    if (match) VS.useMatchRoster(match);
    const q = match ? '?match=' + encodeURIComponent(match.id) : '';
    const pages = [['home', 'index.html', 'Matchs'], ['entry', 'saisie.html' + q, 'Saisie'], ['dash', 'tableau-de-bord.html' + q, 'Tableau de bord'], ['global', 'statistiques.html', 'Statistiques globales']];
    if (VS.STATIC) pages.splice(1, 2, ...(match ? [['dash', VS.STATIC.files[match.id], 'Tableau de bord']] : []));
    const h = document.createElement('header');
    h.className = 'vs-header';
    h.innerHTML = `<a class="vs-brand" href="index.html"><span class="vs-logo">${VS.icons.ball}</span>VolleyStats</a>
      <nav>${pages.map(([id, href, label]) => `<a href="${href}" class="${id === active ? 'active' : ''}">${label}</a>`).join('')}</nav>
      ${match ? `<span class="muted small">${VS.esc(VS.fmtDate(match.date))} · vs <b style="color:var(--text)">${VS.esc(match.opp)}</b></span>` : ''}
      <button class="vs-btn ghost sm" id="vs-roster-btn" title="${match ? 'Modifier l’effectif associé à ce match' : 'Modifier l’effectif proposé aux nouveaux matchs'}">${match ? 'Effectif du match' : 'Modèle effectif'}</button>`;
    document.body.prepend(h);
      if (VS.STATIC) h.querySelector('#vs-roster-btn').remove(); else h.querySelector('#vs-roster-btn').addEventListener('click', () => VS.openRosterEditor(match || null));
  };
  VS.toast = function (msg, type) {
    let box = document.getElementById('vs-toasts');
    if (!box) { box = document.createElement('div'); box.id = 'vs-toasts'; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'vs-toast ' + (type || '');
    el.textContent = msg;
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 2200);
    setTimeout(() => el.remove(), 2700);
  };
  VS.modal = function (title, html, buttons, opts) {
    const wrap = document.createElement('div');
    wrap.className = 'vs-modal-wrap';
    wrap.innerHTML = `<div class="vs-modal"><h3>${title}</h3><div class="vs-modal-body">${html}</div><div class="vs-modal-actions"></div></div>`;
    const actions = wrap.querySelector('.vs-modal-actions');
    const close = () => wrap.remove();
    (buttons || [{ label: 'Fermer' }]).forEach((b) => {
      const btn = document.createElement('button');
      btn.className = 'vs-btn ' + (b.cls || '');
      btn.textContent = b.label;
      btn.onclick = () => { if (b.onClick && b.onClick(wrap) === false) return; close(); };
      actions.appendChild(btn);
    });
    if (!(opts && opts.locked)) wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    document.body.appendChild(wrap);
    return { el: wrap, close };
  };
  VS.openRosterEditor = function (match) {
    const roster = match ? VS.getRoster(match) : VS.baseRoster();
    const txt = VS.rosterText(roster);
    VS.modal(match ? `Effectif du match contre ${VS.esc(match.opp)}` : 'Effectif proposé aux nouveaux matchs', `
      <p class="muted">Une ligne par joueur : <code>numéro;nom;poste</code><br>Postes : P (passeur), R4 (réceptionneur-attaquant), C (central), PT (pointu), L (libéro). ${match ? 'Cette liste est enregistrée uniquement sur ce match.' : 'Cette liste sert de modèle aux nouveaux matchs ; chaque match conserve ensuite sa propre copie.'}</p>
      <textarea id="vs-roster-txt" rows="15" spellcheck="false">${VS.esc(txt)}</textarea>`, [
      { label: 'Annuler', cls: 'ghost' },
      { label: 'Enregistrer', cls: 'primary', onClick: (w) => {
        const out = VS.parseRoster(w.querySelector('#vs-roster-txt').value);
        if (out.length < 6) { VS.toast('Il faut au moins 6 joueurs', 'error'); return false; }
        if (match) {
          const keep = new Set(match.events.flatMap((e) => [e.player, e.in, e.out]).filter((n) => n != null));
          match.sets.forEach((s) => { if (s) { (s.lineup || []).forEach((n) => keep.add(n)); if (s.libero != null) keep.add(s.libero); } });
          const missing = [...keep].filter((n) => !out.some((p) => p.num === n));
          if (missing.length) { VS.toast(`Gardez les numéros déjà utilisés dans ce match : ${missing.join(', ')}`, 'error'); return false; }
          match.roster = out; VS.saveMatch(match);
        }
        else {
          // Fig­er l'effectif actuellement utilisé dans chaque ancien match avant de changer le modèle.
          const previous = VS.baseRoster();
          VS.load('index', []).forEach((id) => {
            const old = VS.load('m_' + id, null);
            if (old && (!Array.isArray(old.roster) || old.roster.length < 6)) { old.roster = previous.map((p) => Object.assign({}, p)); VS.save('m_' + id, old); }
          });
          VS.save('roster', out);
        }
        location.reload();
      } },
    ]);
  };

  /** Formulaire de composition d'un set (6 positions + libéro + premier service) */
  VS.lineupForm = function (cfg, roster, title) {
    roster = roster || VS.getRoster();
    const opts = (v, withNone) => (withNone ? '<option value="">— aucun —</option>' : '') + roster.map((p) => `<option value="${p.num}" ${p.num === v ? 'selected' : ''}>#${p.num} ${VS.esc(p.name)} (${p.pos})</option>`).join('');
    return `<p class="muted small" style="margin:10px 0 6px">${title || 'Composition au premier service (filet en haut, P1 = serveur)'}</p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[3, 2, 1, 4, 5, 0].map((i) => `<label class="muted small">P${i + 1}<select data-pos="${i}">${opts(cfg.lineup[i])}</select></label>`).join('')}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;align-items:end">
        <label class="muted small">Libéro<select data-lib>${opts(cfg.libero, true)}</select></label>
        <div><div class="muted small">Premier service</div><div style="display:flex;gap:14px;margin-top:6px"><label class="check"><input type="radio" name="lfSrv" value="us" ${cfg.weServeFirst ? 'checked' : ''}> Nous</label><label class="check"><input type="radio" name="lfSrv" value="them" ${cfg.weServeFirst ? '' : 'checked'}> Adversaire</label></div></div>
      </div>`;
  };
  VS.readLineupForm = function (root, roster) {
    roster = roster || VS.getRoster();
    const lineup = [0, 1, 2, 3, 4, 5].map((i) => +root.querySelector(`[data-pos="${i}"]`).value);
    const nums = new Set(roster.map((p) => p.num));
    if (lineup.some((n) => !nums.has(n))) { VS.toast('La composition doit utiliser les joueurs de l’effectif du match', 'error'); return null; }
    if (new Set(lineup).size !== 6) { VS.toast('Un joueur ne peut occuper qu\'une position', 'error'); return null; }
    const lib = root.querySelector('[data-lib]').value;
    if (lib && lineup.includes(+lib)) { VS.toast('Le libéro ne peut pas être dans les 6 de départ', 'error'); return null; }
    return { lineup, libero: lib ? +lib : null, weServeFirst: root.querySelector('input[name=lfSrv]:checked').value === 'us' };
  };

  /* ================= Lecteur vidéo (mp4 local, ou horloge démo) ================= */
  const COURT_SVG = '<svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid meet"><rect x="10" y="10" width="180" height="80" fill="none" stroke="#fff" stroke-width="1.2"/><line x1="100" y1="4" x2="100" y2="96" stroke="#fff" stroke-width="2.4"/><line x1="70" y1="10" x2="70" y2="90" stroke="#fff" stroke-width=".8"/><line x1="130" y1="10" x2="130" y2="90" stroke="#fff" stroke-width=".8"/></svg>';
  VS.createPlayer = function (mount, opts) {
    opts = opts || {};
    const DEMO = opts.demoDuration || 5400;
    const root = document.createElement('div');
    root.className = 'vs-player';
    root.innerHTML = `
      <div class="vs-stage"><video playsinline preload="metadata"></video>
        <div class="vs-empty">${COURT_SVG}<div class="vs-empty-txt"><strong>Aucune vidéo chargée</strong>
          <span>Glissez le fichier .mp4 du match ici ou cliquez sur « Charger une vidéo ». Sans vidéo, une horloge simulée permet quand même de saisir.</span>
          <span class="vs-hint-file"></span><span class="vs-empty-clock">00:00</span></div></div>
      </div>
      <div class="vs-controls">
        <label class="vs-btn sm" title="La vidéo est lue localement, rien n'est envoyé">${VS.icons.upload}<span>Charger une vidéo</span><input type="file" accept="video/*,.mp4,.mov,.m4v" hidden></label>
        <button class="vs-btn sm icon" data-act="back" title="−5 s (←) · Maj+← : −1 s">${VS.icons.back}</button>
        <button class="vs-btn sm icon primary" data-act="toggle" title="Lecture / pause (Espace)">${VS.icons.play}</button>
        <button class="vs-btn sm icon" data-act="fwd" title="+5 s (→) · Maj+→ : +1 s">${VS.icons.fwd}</button>
        <span class="vs-time">00:00 / 00:00</span>
        <select class="vs-rate" title="Vitesse"><option value="0.5">x0.5</option><option value="1" selected>x1</option><option value="1.5">x1.5</option><option value="2">x2</option><option value="4">x4</option></select>
      </div>
      <div class="vs-track" title="Cliquez pour vous déplacer — repères = actions saisies"><div class="vs-track-segs"></div><div class="vs-track-fill"></div><div class="vs-track-marks"></div><div class="vs-track-head"></div></div>
      <div class="vs-filename muted"></div>`;
    mount.appendChild(root);
    const q = (s) => root.querySelector(s);
    const video = q('video'), stage = q('.vs-stage'), clock = q('.vs-empty-clock');
    const btnToggle = q('[data-act="toggle"]'), timeEl = q('.vs-time'), rateSel = q('.vs-rate');
    const track = q('.vs-track'), fill = q('.vs-track-fill'), head = q('.vs-track-head'), marks = q('.vs-track-marks'), fileName = q('.vs-filename'), fileInput = q('input[type=file]');
    const listeners = { time: [], loaded: [], state: [] };
    const emit = (ev, arg) => listeners[ev].forEach((cb) => cb(arg));
    let hasVideo = false, demoT = 0, demoPlaying = false, rate = 1, lastTick = 0, raf = 0, objectUrl = null, lastEmit = -1, lastPaused = null, markList = [];
    function demoLoop(ts) {
      if (!demoPlaying) return;
      if (lastTick) demoT = Math.min(DEMO, demoT + ((ts - lastTick) / 1000) * rate);
      lastTick = ts;
      if (demoT >= DEMO) demoPlaying = false;
      update(); raf = requestAnimationFrame(demoLoop);
    }
    function update(force) {
      const t = api.time(), d = api.duration();
      timeEl.textContent = VS.fmt(t) + ' / ' + VS.fmt(d);
      clock.textContent = VS.fmt(t);
      const p = d ? Math.min(100, (t / d) * 100) : 0;
      fill.style.width = p + '%'; head.style.left = p + '%';
      const paused = api.isPaused();
      if (paused !== lastPaused) { lastPaused = paused; btnToggle.innerHTML = paused ? VS.icons.play : VS.icons.pause; emit('state', paused); }
      if (force || Math.abs(t - lastEmit) >= 0.1) { lastEmit = t; emit('time', t); }
    }
    function renderMarks() {
      const d = api.duration();
      marks.innerHTML = d ? markList.map((m, i) => (m.t <= d ? `<span class="vs-mark" data-i="${i}" style="left:${(m.t / d) * 100}%;background:${m.color || '#fff'}" title="${VS.esc(m.title || '')}"></span>` : '')).join('') : '';
    }
    const api = {
      el: root, video,
      hasVideo: () => hasVideo,
      time: () => (hasVideo ? video.currentTime : demoT),
      duration: () => (hasVideo ? video.duration || 0 : DEMO),
      isPaused: () => (hasVideo ? video.paused : !demoPlaying),
      play() { if (hasVideo) video.play().catch(() => {}); else if (!demoPlaying) { if (demoT >= DEMO) demoT = 0; demoPlaying = true; lastTick = 0; raf = requestAnimationFrame(demoLoop); } update(true); },
      pause() { if (hasVideo) video.pause(); else { demoPlaying = false; cancelAnimationFrame(raf); } update(true); },
      toggle() { api.isPaused() ? api.play() : api.pause(); },
      seek(t) { const d = api.duration(); t = Math.max(0, Math.min(d || 0, t)); if (hasVideo) video.currentTime = t; else demoT = t; update(true); },
      skip(dt) { api.seek(api.time() + dt); },
      setRate(r) { rate = r; video.playbackRate = r; rateSel.value = String(r); },
      on(ev, cb) { listeners[ev].push(cb); return api; },
      setMarkers(list) { markList = list || []; renderMarks(); },
      setFileHint(name) { q('.vs-hint-file').textContent = name ? 'Vidéo utilisée la dernière fois : ' + name : ''; },
      loadFile,
    };
    function loadFile(file) {
      if (!file) return;
      if (!/^video\//.test(file.type) && !/\.(mp4|mov|m4v|webm|mkv)$/i.test(file.name)) { VS.toast('Ce fichier ne semble pas être une vidéo', 'error'); return; }
      demoPlaying = false; cancelAnimationFrame(raf);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(file);
      video.src = objectUrl;
      fileName.textContent = 'Vidéo : ' + file.name;
      if (opts.onFile) opts.onFile(file);
    }
    video.addEventListener('loadedmetadata', () => { hasVideo = true; stage.classList.add('has-video'); video.playbackRate = rate; update(true); renderMarks(); emit('loaded', api.duration()); });
    ['timeupdate', 'play', 'pause', 'seeked'].forEach((ev) => video.addEventListener(ev, () => update(ev !== 'timeupdate')));
    video.addEventListener('error', () => { if (objectUrl) VS.toast('Vidéo illisible dans ce navigateur (codec HEVC d\'iPhone ?). Essayez Edge ou convertissez en H.264.', 'error'); });
    fileInput.addEventListener('change', () => loadFile(fileInput.files[0]));
    stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drag'); });
    stage.addEventListener('dragleave', () => stage.classList.remove('drag'));
    stage.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('drag'); loadFile(e.dataTransfer.files[0]); });
    stage.addEventListener('click', () => api.toggle());
    q('[data-act="back"]').addEventListener('click', () => api.skip(-5));
    q('[data-act="fwd"]').addEventListener('click', () => api.skip(5));
    btnToggle.addEventListener('click', () => api.toggle());
    rateSel.addEventListener('change', () => api.setRate(parseFloat(rateSel.value)));
    track.addEventListener('click', (e) => {
      const mk = e.target.closest('.vs-mark');
      if (mk) { const m = markList[+mk.dataset.i]; if (m) api.seek(Math.max(0, m.t - (opts.preroll == null ? 3 : opts.preroll))); return; }
      const r = track.getBoundingClientRect();
      api.seek(((e.clientX - r.left) / r.width) * api.duration());
    });
    update(true);
    return api;
  };

  /* ================= Affichage ================= */
  VS.gchip = (g) => (VS.GRADES[g] ? `<span class="g ${VS.GRADES[g].cls}" title="${VS.esc(VS.GRADES[g].label)}">${VS.esc(g)}</span>` : '');
  VS.describe = function (e, roster) {
    if (e.kind === 'point') return `Point ${e.winner === 'us' ? '<span class="tag-us">pour nous</span>' : '<span class="tag-them">pour l\'adversaire</span>'} <span class="muted">(non détaillé)</span>`;
    if (e.kind === 'sub') return `<span class="muted">Remplacement : ${VS.esc(VS.pname(e.in, roster))} entre pour ${VS.esc(VS.pname(e.out, roster))}</span>`;
    if (e.kind === 'lineup') return '<span class="muted">Positions corrigées : ' + (e.lineup || []).map((n, i) => 'P' + (i + 1) + ' ' + VS.esc(VS.pname(n, roster))).join(' · ') + '</span>';
    if (e.kind === 'setend') return '<span class="muted">Fin de set (manuelle)</span>';
    const them = VS.teamOf(e) === 'them';
    const tag = `<span class="team-tag ${them ? 'them' : 'us'}">${them ? 'ADV' : 'NOUS'}</span>`;
    if (them) { const o = VS.OPP_ACTIONS.find((x) => x.skill === e.skill && x.grade === e.grade); return `${tag}${VS.esc(o ? o.label : VS.SKILLS[e.skill].label + ' ' + e.grade)}`; }
    const who = e.player ? `<b>${VS.esc(VS.pname(e.player, roster))}</b> ` : '';
    const tgt = e.target ? ` <span class="muted">→ zone ${e.target} (${VS.esc(VS.TARGETS[e.target] || '')})</span>` : '';
    if (e.skill === 'E' && !e.grade) return `${tag}${who}Passe${tgt}`;
    return `${tag}${who}${VS.esc(VS.SKILLS[e.skill] ? VS.SKILLS[e.skill].label : e.skill)} ${VS.gchip(e.grade)} <span class="muted">${VS.esc(VS.hint(e.skill, e.grade))}</span>${tgt}`;
  };
  VS.describeText = (e, roster) => VS.describe(e, roster).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

  /* ================= Exports ================= */
  VS.downloadFile = function (filename, content, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
  VS.downloadCSV = function (filename, header, rows) {
    const esc = (v) => { v = v == null ? '' : String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    VS.downloadFile(filename, '\ufeff' + [header].concat(rows).map((r) => r.map(esc).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  };
  VS.exportCSV = function (m, events) {
    const roster = VS.getRoster(m);
    const rows = events.filter((e) => !e.ignored).map((e, i) => [i + 1, e.set, e.us, e.them,
      e.kind === 'point' ? 'Point' : e.kind === 'sub' ? 'Remplacement' : e.kind === 'lineup' ? 'Positions' : e.kind === 'setend' ? 'Fin de set' : 'Action',
      e.kind === 'point' ? (e.winner === 'us' ? 'Nous' : 'Adversaire') : VS.teamOf(e) === 'us' ? 'Nous' : 'Adversaire',
      e.player || (e.kind === 'sub' ? e.in : ''), e.player ? VS.player(e.player, roster).name : '', e.skill ? VS.SKILLS[e.skill].label : '', e.grade || '',
      e.skill ? VS.hint(e.skill, e.grade) : '', e.target || '', e.winner ? (e.winner === 'us' ? 'Nous' : 'Adversaire') : '', 'P' + e.srot, e.weServed ? 'Nous' : 'Adversaire']);
    VS.downloadCSV(`stats-${m.date}-${(m.opp || 'match').replace(/[^\w-]+/g, '_')}.csv`,
      ['Ordre', 'Set', 'Score nous', 'Score adv.', 'Type', 'Équipe', 'N°', 'Joueur', 'Action', 'Qualité', 'Détail', 'Zone cible passe', 'Point pour', 'Rotation (passeur en)', 'Service'], rows);
  };

  /* ================= Match d'exemple ================= */
  VS.rng = function (seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  VS.generateDemo = function (seed) {
    const rnd = VS.rng(seed);
    const roster = VS.baseRoster();
    const posOf = (n) => (roster.find((p) => p.num === n) || {}).pos;
    const start = VS.defaultLineup(roster), lib = VS.defaultLibero(roster);
    const pickW = (items) => { let tot = 0; items.forEach((i) => (tot += i[1])); let r = rnd() * tot; for (const i of items) { r -= i[1]; if (r <= 0) return i[0]; } return items[items.length - 1][0]; };
    const G = (w) => pickW(Object.entries(w));
    const events = [], sets = [], setScores = [];
    let set = 1, us = 0, them = 0, setsUs = 0, setsThem = 0, rot = 0, weServe = true;
    sets.push({ lineup: start.slice(), libero: lib, weServeFirst: true });
    while (setsUs < 3 && setsThem < 3) {
      const lineup = start.map((_, i) => start[(i + rot) % 6]);
      const front = [lineup[1], lineup[2], lineup[3]], back = [lineup[0], lineup[4], lineup[5]];
      const setter = lineup.find((n) => posOf(n) === 'P') || lineup[0];
      let winner = null;
      const add = (team, player, skill, grade, target) => { const e = { id: 'x' + events.length, kind: 'action', team, player, skill, grade }; if (target) e.target = target; events.push(e); };
      const safe = (l) => { l = l.filter((x) => x[0] != null && x[1] > 0); return l.length ? l : lineup.map((n) => [n, 1]); };
      const receivers = safe([[lib, 3]].concat(lineup.map((n) => [n, posOf(n) === 'R4' ? 2.2 : posOf(n) === 'PT' ? 0.3 : 0])));
      const diggers = safe([[lib, 3]].concat(back.map((n) => [n, ['R4', 'PT'].includes(posOf(n)) ? 1.5 : 0.4]), front.map((n) => [n, 0.3])));
      const attackers = (q) => safe(front.filter((n) => n !== setter).map((n) => [n, { R4: q === '-' ? 4 : 3, PT: 3, C: q === '#' ? 2.6 : q === '+' ? 1.8 : q === '!' ? 0.8 : 0.2 }[posOf(n)] || 0]).concat(back.filter((n) => n !== setter).map((n) => [n, ['R4', 'PT'].includes(posOf(n)) ? (q === '#' ? 0.9 : q === '+' ? 0.5 : 0.15) : 0])));
      const blockers = safe(front.map((n) => [n, posOf(n) === 'C' ? 3 : posOf(n) === 'P' ? 0.8 : 1.6]));
      const targetOf = (n) => (front.includes(n) ? ({ R4: 4, PT: 2, C: 3 }[posOf(n)] || 4) : posOf(n) === 'PT' ? 1 : 6);
      let phase = null, q = null;
      if (weServe) {
        const g = G({ '#': 7, '+': 18, '!': 38, '-': 24, '=': 13 });
        add('us', lineup[0], 'S', g);
        if (g === '#') winner = 'us'; else if (g === '=') winner = 'them'; else phase = 'opp';
      } else if (rnd() < 0.09) { add('them', null, 'S', '='); winner = 'us'; }
      else {
        const g = G({ '#': 22, '+': 30, '!': 24, '-': 14, '/': 3, '=': 7 });
        add('us', pickW(receivers), 'R', g);
        if (g === '=') winner = 'them'; else if (g === '/') phase = 'opp'; else { phase = 'att'; q = g; }
      }
      let guard = 0;
      while (!winner && guard++ < 12) {
        if (phase === 'att') {
          const atk = pickW(attackers(q));
          const sg = q === '#' ? G({ '#': 55, '+': 35, '!': 9, '=': 1 }) : q === '+' ? G({ '#': 35, '+': 45, '!': 17, '=': 3 }) : G({ '#': 10, '+': 35, '!': 40, '-': 12, '=': 3 });
          const setterPlayer = q === '-' && rnd() < 0.25 ? pickW(safe(lineup.filter((n) => n !== setter).map((n) => [n, 1]))) : setter;
          if (sg === '=') { add('us', setterPlayer, 'F', '='); winner = 'them'; break; }
          // La cible de passe est conservée, mais aucune qualité de passe n'est enregistrée.
          add('us', setterPlayer, 'E', null, targetOf(atk));
          const kp = { '#': 0.52, '+': 0.45, '!': 0.36, '-': 0.28 }[sg] || 0.3;
          const r = rnd();
          const ag = r < kp ? '#' : r < kp + 0.09 ? '=' : r < kp + 0.17 ? '/' : G({ '+': 3, '!': 4, '-': 3 });
          add('us', atk, 'A', ag);
          if (ag === '#') winner = 'us'; else if (ag === '=' || ag === '/') winner = 'them'; else phase = ag === '-' || rnd() < 0.6 ? 'opp' : 'free';
        } else if (phase === 'free') {
          const g = G({ '#': 40, '+': 40, '!': 15, '=': 5 });
          add('us', pickW(diggers), 'D', g);
          if (g === '=') winner = 'them'; else { phase = 'att'; q = g; }
        } else {
          const r = rnd();
          if (r < 0.11) { add('them', null, rnd() < 0.75 ? 'A' : 'F', '='); winner = 'us'; }
          else if (r < 0.19) { add('us', pickW(blockers), 'B', '#'); winner = 'us'; }
          else if (r < 0.46) { if (rnd() < 0.45) add('us', pickW(diggers), 'D', '='); else add('them', null, 'A', '#'); winner = 'them'; }
          else {
            if (rnd() < 0.35) add('us', pickW(blockers), 'B', G({ '+': 5, '!': 3, '-': 2 }));
            const g = G({ '#': 14, '+': 30, '!': 30, '-': 18, '/': 4, '=': 4 });
            add('us', pickW(diggers), 'D', g);
            if (g === '=') winner = 'them'; else if (g === '/') phase = 'opp'; else { phase = 'att'; q = g === '#' ? '+' : g; }
          }
        }
      }
      if (!winner) { winner = rnd() < 0.5 ? 'us' : 'them'; add('them', null, winner === 'us' ? 'F' : 'A', winner === 'us' ? '=' : '#'); }
      if (winner === 'us') { us++; if (!weServe) { rot = (rot + 1) % 6; weServe = true; } } else { them++; weServe = false; }
      if (VS.isSetOver(set, us, them)) {
        setScores.push({ us, them });
        if (us > them) setsUs++; else setsThem++;
        set++; us = 0; them = 0; rot = 0; weServe = set % 2 === 1;
        if (setsUs < 3 && setsThem < 3) sets.push({ lineup: start.slice(), libero: lib, weServeFirst: weServe });
      }
    }
    return { events, sets, setScores, setsUs, setsThem };
  };
  VS.createDemoMatch = function () {
    const roster = VS.baseRoster();
    let g = null;
    for (let s = 1; s < 200; s++) {
      g = VS.generateDemo(s);
      if (g.setsUs === 3 && g.setsThem === 1 && g.setScores.every((x) => Math.abs(x.us - x.them) <= 6)) break;
    }
    const m = VS.newMatch({ opp: 'AS Exemple', comp: 'Match d\'exemple', set1: g.sets[0], roster });
    m.sets = g.sets; m.events = g.events;
    return m;
  };
})();
