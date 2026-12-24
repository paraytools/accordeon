// Moteur de jeu : relit les notes pré-calculées et enchaîne le rythme.
import { rendreNote, rendreSalle, PRESSION, DEBUT_BOUCLE, BOUCLE } from './synthese.js';
import { enregistrements } from './sons.js';
import { convient, notesDe, noteSuivante, phrase, arpege, RYTHMES } from './musique.js';

const AVANCE = .12; // les coups sont programmés 120 ms à l'avance
const SALLE = .42;
const FORCE = { tenue: .65, arpege: .5, melodie: .7 };

export class Moteur {
  constructor(ctx) {
    this.ctx = ctx;
    this.notes = new Map();
    this.rythme = RYTHMES.valse;
    this.tempo = this.rythme.tempo;
    this.son = 'musette';
    this.droite = 'tenue';
    this.ligne = { midi: null, sens: 1 };
    this.numero = 0; // mesure en cours dans la phrase
    this.debuts = []; // instant où commence chaque mesure depuis le départ
    this.accord = null;
    this.enJeu = false;
    this.coups = []; // coups programmés ou en train de sonner
    this.#monterSortie();
  }

  #gain(valeur, vers) {
    const g = this.ctx.createGain();
    g.gain.value = valeur;
    if (vers) g.connect(vers);
    return g;
  }

  #monterSortie() {
    const c = this.ctx;
    const courbe = Float32Array.from({ length: 2049 }, (_, i) => .891 * Math.tanh(3.6 * (i / 1024 - 1)));
    const satur = c.createWaveShaper();
    satur.curve = courbe;
    satur.connect(c.destination);
    const coupeBas = c.createBiquadFilter();
    coupeBas.type = 'highpass';
    coupeBas.frequency.value = 55;
    coupeBas.connect(this.#gain(.9, satur)); // la courbe borne la crête à -1 dBFS
    const salle = c.createConvolver();
    salle.normalize = false;
    const [g, d] = rendreSalle(c.sampleRate);
    const ri = c.createBuffer(2, g.length, c.sampleRate);
    ri.copyToChannel(g, 0);
    ri.copyToChannel(d, 1);
    salle.buffer = ri;
    salle.connect(this.#gain(SALLE, coupeBas));

    // Le soufflet : une respiration lente commune à toutes les notes.
    const soufflet = this.soufflet = this.#gain(PRESSION ** 1.3);
    soufflet.connect(this.#gain(1 - SALLE, coupeBas));
    soufflet.connect(salle);
    const lent = c.createOscillator();
    lent.frequency.value = .1;
    lent.connect(this.#gain(.08, soufflet.gain));
    lent.start();

    const cote = (gauche, droite, retard, niveau) => {
      const entree = this.#gain(niveau), fusion = c.createChannelMerger(2), delai = c.createDelay(.01);
      delai.delayTime.value = retard;
      const a = this.#gain(gauche), b = this.#gain(droite);
      entree.connect(a).connect(fusion, 0, 0);
      entree.connect(delai).connect(b).connect(fusion, 0, 1);
      fusion.connect(soufflet);
      return entree;
    };
    this.mainDroite = cote(.8, 1, .00025, 1);
    this.mainGauche = cote(1, .72, .00035, .708);
  }

  #ranger(type, midi, son, notes = this.notes) {
    const tampon = this.ctx.createBuffer(1, son.length, this.ctx.sampleRate);
    tampon.copyToChannel(son, 0);
    notes.set(type + midi, tampon);
    return tampon;
  }

  // Note prête, ou calculée sur-le-champ en Musette si on joue avant la fin de la préparation.
  note(type, midi) {
    return this.notes.get(type + midi) ?? this.#ranger(type, midi, rendreNote(type, midi, this.ctx.sampleRate));
  }

  // Prépare toutes les notes d'un son dans un fil séparé, celles des accords affichés en premier.
  // Le son en cours continue de jouer jusqu'à ce que le nouveau soit prêt.
  async preparer(accords, son = this.son, avancement = () => {}) {
    this.fil?.terminate();
    const demande = this.demande = {};
    const file = new Map();
    const ajouter = (type, midi) => file.set(type + midi, { type, midi, sr: this.ctx.sampleRate });
    for (const a of accords) {
      const n = notesDe(a);
      ajouter('basse', n.fondamentale);
      n.accord.forEach(m => ajouter('accord', m));
      ajouter('droite', n.tenue);
    }
    for (let i = 0; i < 12; i++) { ajouter('basse', 35 + i); ajouter('accord', 55 + i); }
    for (let m = 69; m <= 81; m++) ajouter('droite', m);

    const taches = son === 'musette' ? [...file.values()] : await enregistrements(this.ctx, son, [...file.values()]);
    if (demande !== this.demande) return; // un autre son a été choisi entre-temps
    // Au tout premier chargement, les notes de Musette servent dès qu'elles arrivent.
    const notes = son === 'musette' && !this.pret ? this.notes : new Map();
    await new Promise((ok, echec) => {
      const fil = this.fil = new Worker(new URL('./calcul.js', import.meta.url), { type: 'module' });
      let faites = 0;
      fil.onerror = echec;
      fil.onmessage = ({ data: { type, midi, son: echantillons } }) => {
        if (!notes.has(type + midi)) this.#ranger(type, midi, echantillons, notes);
        avancement(++faites / taches.length);
        if (faites < taches.length) return;
        fil.terminate();
        ok();
      };
      taches.forEach(t => fil.postMessage(t));
    });
    const remplace = this.notes !== notes;
    this.pret = true;
    this.notes = notes;
    this.son = son;
    if (remplace) this.#reprendreTenue();
  }

  // `deja` : temps déjà écoulé d'une note reprise en route, sans nouvelle attaque.
  #lancer(type, midi, quand, force, deja = 0) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.note(type, midi);
    if (type === 'droite') {
      source.loop = true;
      source.loopStart = DEBUT_BOUCLE;
      source.loopEnd = DEBUT_BOUCLE + BOUCLE;
    }
    const g = this.#gain(force, type === 'droite' ? this.mainDroite : this.mainGauche);
    source.connect(g);
    source.onended = () => g.disconnect();
    source.start(quand, deja);
    if (deja) {
      g.gain.setValueAtTime(0, quand);
      g.gain.linearRampToValueAtTime(force, quand + .025);
    }
    return { source, g, midi, debut: quand, fin: Infinity };
  }

  #relacher(voix, quand, tau = .05) {
    // Un coup déjà relâché plus tôt garde sa fin.
    if (quand >= voix.fin) return;
    voix.fin = quand;
    const { gain } = voix.g, vitesse = voix.source.playbackRate;
    gain.cancelScheduledValues(quand);
    gain.setTargetAtTime(0, quand, tau);
    vitesse.cancelScheduledValues(quand);
    vitesse.setValueAtTime(1, quand);
    vitesse.linearRampToValueAtTime(2 ** (-6 / 1200), quand + tau);
    voix.source.stop(quand + 7 * tau);
  }

  #frapper(joue, accord, quand, duree, force, deja = 0) {
    const n = notesDe(accord);
    const vivant = 1 + .06 * (Math.random() - .5);
    // D et d : note de main droite, sur un temps appuyé ou de passage.
    const voix = joue === 'D' || joue === 'd'
      ? [this.#lancer('droite', noteSuivante(this.droite, accord, this.ligne, joue === 'D'), quand, force * vivant, deja)]
      : joue === 'A'
      ? n.accord.map((m, i) => this.#lancer('accord', m, quand + i * .002, force * vivant, deja))
      : [this.#lancer('basse', joue === 'F' ? n.fondamentale : n.quinte, quand, force * vivant, deja)];
    voix.forEach(v => this.#relacher(v, quand + duree));
    return voix;
  }

  #tenir(accord, quand, final = false, deja = 0) {
    if (this.tenue && this.tenue.accord === accord) return;
    const midi = accord && (this.droite === 'tenue' || final) ? notesDe(accord, this.tenue?.midi ?? this.ligne.midi ?? undefined).tenue : null;
    if (this.tenue?.midi === midi && this.tenue) { this.tenue.accord = accord; return; }
    if (this.tenue) this.#relacher(this.tenue.voix, quand, .08);
    this.tenue = midi === null ? null : { accord, midi, voix: this.#lancer('droite', midi, quand, FORCE.tenue, deja) };
  }

  // Relance la note tenue après un changement de son ou de main droite.
  #reprendreTenue() {
    const t = this.ctx.currentTime + .01;
    if (this.tenue) { this.#relacher(this.tenue.voix, t, .08); this.tenue = null; }
    if (this.enJeu) this.#tenir(this.accord, t);
  }

  // Notes de main droite entre deux coups de main gauche.
  #accompagner(coup, fin, quand, temps) {
    if (this.droite !== 'arpege' && this.droite !== 'melodie') return;
    const { mesure, ternaire } = this.rythme, position = coup.t % mesure;
    if (this.phrase?.rythme !== this.rythme || (position === 0 && this.numero % 4 === 0)) {
      this.phrase = { rythme: this.rythme, cellules: phrase(this.rythme) };
    }
    const cellule = this.droite === 'arpege'
      ? arpege({ mesure, ternaire, tempo: this.tempo })
      : this.phrase.cellules[this.numero % 4];
    for (const [t, d] of cellule) {
      if (t < position || t >= position + fin - coup.t) continue;
      const appuyee = t === 0 || d >= 1.4;
      this.#ajouterDroite(appuyee ? 'D' : 'd', quand + (t - position) * temps, d * temps, FORCE[this.droite] * (appuyee ? 1 : .85));
    }
  }

  #ajouterDroite(joue, quand, duree, force) {
    this.coups.push({ quand, joue, duree, force, droite: true, voix: this.#frapper(joue, this.accord, quand, duree, force) });
  }

  jouer(accord) {
    const t = this.ctx.currentTime;
    if (!this.enJeu) {
      this.arreter(); // coupe une fin de chanson encore en cours
      this.accord = accord;
      this.enJeu = true;
      this.rang = 0;
      this.numero = 0;
      this.debuts = [];
      this.prochain = t + .01;
      this.neuf = true;
      this.horloge = setInterval(() => this.#avancer(), 25);
      this.#avancer();
      return;
    }
    this.finale = null;
    this.changerAccord(accord);
  }

  // Le nouvel accord répond tout de suite, en glissant : ce qui sonne change de note sans nouvelle attaque.
  changerAccord(accord) {
    if (accord === this.accord) return;
    const t = this.ctx.currentTime;
    this.accord = accord;
    this.neuf = true;
    const suspendues = this.#annulerFuturs(t);
    let entendu = false;
    this.coups.forEach(c => {
      const reste = c.quand + c.duree - t;
      // Une note de main droite qui convient aussi au nouvel accord continue simplement.
      if (reste <= 0 || (c.droite && convient(c.voix[0].midi, accord))) return;
      c.voix.forEach(v => this.#relacher(v, t, .012));
      if (reste < .08) return;
      const joue = c.joue === 'Q' ? 'F' : c.joue;
      if (joue === 'F') this.neuf = false;
      if (!c.droite) entendu = true;
      c.voix = this.#frapper(joue, accord, t, reste, c.force, Math.max(.001, t - c.quand));
    });
    // Doigt posé dans un silence du rythme : l'accord se fait entendre doucement jusqu'au coup suivant.
    const silence = this.prochain - t;
    if (!entendu && silence > .06) {
      this.coups.push({ quand: t, rang: this.rang, numero: this.numero, joue: 'A', duree: silence, force: .55, temps: this.tempsCourant, voix: this.#frapper('A', accord, t, silence, .55, .12) });
    }
    this.#tenir(accord, t, false, .06);
    suspendues.forEach(c => this.#ajouterDroite(c.joue, c.quand, c.duree, c.force));
    this.#avancer();
  }

  // Retire les coups pas encore entendus et reprend le motif à cet endroit.
  // Renvoie les notes de main droite qui précèdent cette reprise, à rejouer si besoin.
  #annulerFuturs(t) {
    const seuil = t + .004;
    const futurs = this.coups.filter(c => c.quand > seuil);
    // L'horloge audio avance par paquets : une note « future » a pu démarrer, d'où un fondu et non une coupe.
    futurs.forEach(c => c.voix.forEach(v => this.#relacher(v, t, .004)));
    this.coups = this.coups.filter(c => c.quand <= seuil);
    this.debuts = this.debuts.filter(d => d <= seuil);
    const premier = futurs.find(c => !c.droite);
    if (premier) ({ rang: this.rang, quand: this.prochain, numero: this.numero } = premier);
    if (this.tenue && this.tenue.voix.debut > seuil) { this.#relacher(this.tenue.voix, t, .004); this.tenue = null; }
    return futurs.filter(c => c.droite && c.quand < this.prochain - .001);
  }

  #avancer() {
    const c = this.ctx, t = c.currentTime;
    this.coups = this.coups.filter(x => x.quand + x.duree > t - .5);
    if (!this.enJeu) return;
    if (this.prochain < t) this.prochain = t + .02; // page mise en veille puis réveillée
    while (this.prochain < t + AVANCE) {
      const { coups, longueur } = this.rythme, coup = coups[this.rang], temps = 60 / this.tempo;
      if (this.finale && coup.t % this.rythme.mesure === 0) return this.#conclure(this.prochain);
      if (coup.t % this.rythme.mesure === 0 && !(this.debuts.at(-1) > this.prochain - .001)) this.debuts.push(this.prochain);
      let joue = coup.joue;
      // Après un changement d'accord, la première basse est toujours la fondamentale.
      if (joue !== 'A' && this.neuf) { joue = 'F'; this.neuf = false; }
      const duree = coup.d * temps;
      this.#tenir(this.accord, this.prochain);
      this.coups.push({
        quand: this.prochain, rang: this.rang, numero: this.numero, joue, duree, force: coup.v, temps: Math.floor(coup.t % this.rythme.mesure),
        voix: this.#frapper(joue, this.accord, this.prochain, duree, coup.v),
      });
      const suivant = this.rang + 1 < coups.length ? coups[this.rang + 1].t : longueur;
      this.#accompagner(coup, suivant, this.prochain, temps);
      if (suivant > coup.t && suivant % this.rythme.mesure === 0) this.numero++;
      this.prochain += (suivant - coup.t) * temps;
      this.rang = (this.rang + 1) % coups.length;
    }
  }

  // Vrai aussi pendant la fin de chanson, une fois le rythme arrêté.
  get enSon() {
    return this.enJeu || this.coups.some(c => c.quand + c.duree > this.ctx.currentTime);
  }

  // Nombre de mesures écoulées depuis le départ, avec sa fraction.
  get position() {
    const t = this.ctx.currentTime, i = this.debuts.findLastIndex(d => d <= t);
    if (i < 0) return 0;
    return i + Math.min(.999, (t - this.debuts[i]) / (this.rythme.mesure * 60 / this.tempo));
  }

  // Position de l'appui où tombe un accord touché maintenant.
  get positionAppui() {
    const parMesure = this.rythme.coups.filter(c => c.joue !== 'A' && c.t < this.rythme.mesure).length;
    return Math.round(this.position * parMesure) / parMesure;
  }

  // Temps de la mesure en cours, pour les voyants.
  get tempsCourant() {
    if (!this.enSon) return -1;
    const passes = this.coups.filter(c => !c.droite && c.quand <= this.ctx.currentTime);
    return passes.length ? passes[passes.length - 1].temps : -1;
  }

  changerRythme(cle, tempo) {
    this.rythme = RYTHMES[cle];
    this.tempo = tempo;
    if (!this.enJeu) return;
    this.#annulerFuturs(this.ctx.currentTime);
    this.rang = 0;
    this.numero = 0;
    this.neuf = true;
  }

  changerDroite(style) {
    this.droite = style;
    // Les notes de l'ancien style déjà programmées se taisent.
    const t = this.ctx.currentTime;
    this.coups.filter(c => c.droite).forEach(c => c.voix.forEach(v => this.#relacher(v, t, .03)));
    this.coups = this.coups.filter(c => !c.droite);
    this.#reprendreTenue();
  }

  #cesser() {
    clearInterval(this.horloge);
    this.enJeu = false;
    this.accord = null;
    this.finale = null;
  }

  arreter() {
    const t = this.ctx.currentTime;
    this.#annulerFuturs(t);
    this.#cesser();
    this.coups.forEach(c => c.voix.forEach(v => this.#relacher(v, t)));
    this.coups = [];
    this.#tenir(null, t + .005);
    if (this.tenueFinale) { this.#relacher(this.tenueFinale, t, .08); this.tenueFinale = null; }
  }

  // Fin de chanson : on va au bout de la mesure sur la tonique, puis basse, accord, coup final.
  finir(tonique) {
    if (!this.enJeu) return;
    this.finale = tonique;
    this.changerAccord(tonique);
  }

  #conclure(debut) {
    const accord = this.finale, temps = 60 / this.tempo;
    const duree = Math.min(1.6, Math.max(.7, temps * 2)), fin = debut + 2 * temps;
    this.#cesser();
    this.coups.filter(c => c.droite).forEach(c => c.voix.forEach(v => this.#relacher(v, debut)));
    this.#tenir(accord, debut, this.droite !== 'aucune');
    const ajouter = (joue, quand, d, force) =>
      this.coups.push({ quand, rang: 0, joue, duree: d, force, temps: 0, voix: this.#frapper(joue, accord, quand, d, force) });
    ajouter('F', debut, temps * .6, 1);
    ajouter('A', debut + temps, temps * .4, .9);
    ajouter('F', fin, duree, 1);
    ajouter('A', fin, duree, 1);
    if (this.tenue) { this.#relacher(this.tenue.voix, fin + duree, .08); this.tenueFinale = this.tenue.voix; this.tenue = null; }
  }
}
