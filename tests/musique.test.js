import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { accordsDuTon, arpege, convient, nomTon, noteSuivante, notesDe, phrase, RYTHMES } from '../app/musique.js';
import { enMesures, suiteDepuis, valider } from '../app/morceaux.js';
import { STANDARDS } from '../app/standards.js';
import { sceller } from '../outils/sceller.js';
import { SONS } from '../app/sons.js';
import { adapterNote } from '../app/enregistrement.js';
import { rendreNote, battement, freq, DEBUT_BOUCLE, BOUCLE } from '../app/synthese.js';

const noms = (ton, mode) => accordsDuTon(ton, mode).map(a => a.nom);

test('les accords portent leur nom usuel', () => {
  assert.deepEqual(noms(0, 'majeur'), ['Fa', 'Do', 'Sol7', 'Rém', 'Lam', 'Mim', 'Ré7', 'La7', 'Do7']);
  assert.deepEqual(noms(9, 'mineur'), ['Rém', 'Lam', 'Mi7', 'Fa', 'Do', 'Sol', 'Si7', 'Sol7', 'La7']);
  assert.deepEqual(noms(3, 'majeur').slice(0, 3), ['La♭', 'Mi♭', 'Si♭7']);
  for (const mode of ['majeur', 'mineur']) for (let t = 0; t < 12; t++) {
    assert.ok(!/♭♭|♯♯/.test(noms(t, mode).join() + nomTon(t, mode)), `${t} ${mode} : ${noms(t, mode)}`);
  }
});

test('les notes restent dans les tessitures du brief', () => {
  for (const mode of ['majeur', 'mineur']) for (let t = 0; t < 12; t++) for (const a of accordsDuTon(t, mode)) {
    const n = notesDe(a);
    for (const m of [n.fondamentale, n.quinte]) assert.ok(m >= 35 && m <= 46);
    assert.equal(n.accord.length, 3);
    for (const m of n.accord) assert.ok(m >= 55 && m <= 66);
    assert.ok(n.tenue >= 69 && n.tenue <= 81);
  }
});

test('chaque rythme est ordonné et tient dans son motif', () => {
  for (const r of Object.values(RYTHMES)) {
    assert.equal(r.coups[0].joue, 'F');
    assert.equal(r.longueur % r.mesure, 0);
    r.coups.forEach((c, i) => assert.ok(c.t < r.longueur && (!i || c.t >= r.coups[i - 1].t)));
    assert.ok(r.min < r.tempo && r.tempo < r.max);
  }
});

test('la note tenue se raccorde sans saut et ne sature pas', () => {
  const sr = 44100;
  for (const m of [69, 76, 81]) {
    const s = rendreNote('droite', m, sr), a = DEBUT_BOUCLE * sr;
    assert.equal(s.length, (DEBUT_BOUCLE + BOUCLE) * sr);
    let pas = 0, crete = 0;
    for (let i = a; i < s.length; i++) { pas = Math.max(pas, Math.abs(s[i] - s[i - 1])); crete = Math.max(crete, Math.abs(s[i])); }
    assert.ok(Math.abs(s[a] - s[s.length - 1]) <= pas, 'saut au raccord');
    assert.ok(crete < 1.05, `crête ${crete}`);
  }
});

test('le battement du La4 vaut environ 5 Hz', () => {
  // Énergie de la fondamentale autour de 440 Hz : trois raies espacées de b(f).
  const sr = 44100, s = rendreNote('droite', 69, sr).subarray(sr), n = sr * BOUCLE;
  const raie = f => { let c = 0, d = 0; for (let i = 0; i < n; i++) { c += s[i] * Math.cos(2 * Math.PI * f * i / sr); d += s[i] * Math.sin(2 * Math.PI * f * i / sr); } return Math.hypot(c, d); };
  const pres = (bas, haut) => { let best = 0, fb = 0; for (let f = bas; f <= haut; f += .25) { const e = raie(f); if (e > best) { best = e; fb = f; } } return fb; };
  const haute = pres(443, 448) - pres(438, 442);
  assert.ok(Math.abs(haute - battement(freq(69))) < .8, `battement ${haute}`);
});

test('la gamme suit l’accord et garde sept notes', () => {
  for (const mode of ['majeur', 'mineur']) for (let t = 0; t < 12; t++) for (const a of accordsDuTon(t, mode)) {
    assert.equal(a.gamme.length, 7, `${a.nom} en ${nomTon(t, mode)} ${mode}`);
    assert.equal(a.gamme.filter(h => convient(h, a)).length, a.nature === '7' ? 4 : 3);
  }
});

test('mélodie et arpège restent justes, dans l’étendue, sans répéter une note', () => {
  for (const style of ['melodie', 'arpege']) for (const mode of ['majeur', 'mineur']) for (let t = 0; t < 12; t++) {
    const accords = accordsDuTon(t, mode), ligne = { midi: null, sens: 1 };
    for (let i = 0; i < 400; i++) {
      const a = accords[Math.floor(i / 5) % 9], appuyee = i % 3 === 0, avant = ligne.midi;
      const m = noteSuivante(style, a, ligne, appuyee);
      assert.ok(m >= 69 && m <= 81 && m !== avant);
      assert.ok(a.gamme.includes(m % 12));
      if (appuyee || style === 'arpege') assert.ok(convient(m, a));
    }
  }
});

test('les notes de main droite tiennent dans la mesure', () => {
  for (const r of Object.values(RYTHMES)) for (let i = 0; i < 50; i++) {
    for (const cellule of [...phrase(r), arpege(r)]) {
      cellule.forEach(([t, d], k) => assert.ok(t + d <= (cellule[k + 1]?.[0] ?? r.mesure)));
    }
  }
});

test('un enregistrement court devient une note tenue, sans saut ni trou', () => {
  const sr = 44100, x = Float32Array.from({ length: 1.5 * sr }, (_, i) => i < 2000 ? 0 : .1 * Math.sin(2 * Math.PI * 440.3 * i / sr));
  const y = adapterNote({ type: 'droite', sr, x, vitesse: 1, a: Math.round(.5 * sr), b: Math.round(1.4 * sr) });
  assert.equal(y.length, (DEBUT_BOUCLE + BOUCLE) * sr);
  let pas = 0;
  for (let i = 1; i < y.length; i++) pas = Math.max(pas, Math.abs(y[i] - y[i - 1]));
  assert.ok(pas < .03, `pas ${pas}`);
  assert.ok(Math.abs(y[DEBUT_BOUCLE * sr] - y[y.length - 1]) < .03);
  for (let i = sr; i + 441 < y.length; i += 441) assert.ok(Math.max(...y.subarray(i, i + 441)) > .1, `trou à ${i}`);
});

test('chaque son du menu a ses fichiers', () => {
  for (const cle of Object.keys(SONS)) {
    if (cle === 'musette') continue;
    const lire = f => JSON.parse(readFileSync(new URL(`../app/sons/${f}`, import.meta.url)));
    if (cle === 'hohner') { assert.equal(lire('hohner/notes.json').length, 17); continue; }
    const banque = lire(`${cle}.json`);
    for (const [bas, haut] of [[35, 46], [55, 66], [69, 81]]) for (let m = bas; m <= haut; m++) assert.ok(banque[m], `${cle} ${m}`);
  }
});

test('la copie hors connexion est à jour (sinon : npm run sceller)', () => {
  const { avant, apres } = sceller();
  assert.equal(avant.replaceAll('\r\n', '\n'), apres.replaceAll('\r\n', '\n'));
});

test('un morceau joué librement devient une suite d’accords en mesures', () => {
  const trace = [{ place: 1, position: 0 }, { place: 2, position: 4 }, { place: 2, position: 6 }, { place: 1, position: 7.1 }];
  assert.deepEqual(suiteDepuis(trace, 7.4), [[1, 4], [2, 3], [1, 1]]);
});

test('des données abîmées ne bloquent pas l’app', () => {
  const bon = { id: 'a', nom: 'A', rythme: 'valse', ton: 0, mode: 'majeur', tempo: 150, suite: [[1, 2]] };
  assert.deepEqual(valider({ morceaux: [bon, { id: 'b' }, null, { ...bon, suite: [[12, 1]] }] }).morceaux, [bon]);
  assert.deepEqual(valider(null).listes, []);
});

test('un accord corrigé aussitôt n’entre pas dans le morceau, une demi-mesure si', () => {
  const trace = [{ place: 1, position: 0 }, { place: 3, position: 2 }, { place: 2, position: 2 }, { place: 1, position: 2.5 }];
  assert.deepEqual(suiteDepuis(trace, 4.5), [[1, 2], [2, .5], [1, 2]]);
  assert.deepEqual([.5, 1, 1.5, 3].map(enMesures), ['½', '1', '1½', '3']);
});

test('les standards sont jouables et font leur nombre de temps', () => {
  assert.equal(valider({ morceaux: STANDARDS }).morceaux.length, STANDARDS.length);
  assert.equal(new Set(STANDARDS.map(m => m.id)).size, STANDARDS.length);
  // Nombre de mesures de l'app attendu d'après les partitions.
  const attendu = {
    's-bon-tabac': 24, 's-clair-lune': 32, 's-blonde': 20, 's-table-ronde': 26, 's-douce-nuit': 24, 's-petit-navire': 29,
    's-cerises': 30, 's-plaisir': 16, 's-avignon': 12, 's-vive-le-vent': 32,
  };
  for (const m of STANDARDS) {
    assert.equal(m.suite.reduce((s, [, n]) => s + n, 0), attendu[m.id], m.nom);
    assert.ok(m.suite.every(([place], i) => place !== m.suite[i - 1]?.[0]), `${m.nom} : accord répété`);
    const r = RYTHMES[m.rythme];
    assert.ok(m.tempo >= r.min && m.tempo <= r.max);
  }
});
