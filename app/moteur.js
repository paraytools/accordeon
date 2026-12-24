// Moteur de jeu : relit les notes pré-calculées et enchaîne le rythme.
import { rendreNote, rendreSalle, PRESSION, DEBUT_BOUCLE, BOUCLE } from './synthese.js';
import { enregistrements } from './sons.js';
import { convient, notesDe, noteSuivante, phrase, arpege, RYTHMES } from './musique.js';

const AVANCE = .12; // les coups sont programmés 120 ms à l'avance
const RETARD_ADMIS = .08; // doigt posé juste après le temps : on ne fait pas attendre le suivant
const SALLE = .42;
const FORCE = { tenue: .65, arpege: .5, melodie: .7 };

export class Moteur {
  constructor(ctx) {
    this.ctx = ctx;
    this.notes = new Map();
    this.prets = new Map(); // sons entièrement préparés
    this.avances = new Map(); // premières notes des autres sons, pendant le choix
    this.rythme = RYTHMES.valse;
    this.tempo = this.rythme.tempo;
    this.son = 'musette';
    this.droite = 'tenue';
    this.ligne = { midi: null, sens: 1 };
    this.numero = 0; // mesure en cours dans la phrase
    this.accord = null;
    this.auTemps = false; // vrai : un accord touché attend le temps suivant
    this.attente = null; // accord touché, pas encore joué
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

  // Notes à préparer : d'abord celles que l'accord en cours peut faire entendre, puis toutes les autres.
  #notesUtiles(accords) {
    const file = new Map(), enCours = this.accord ?? accords[1], n = notesDe(enCours);
    const ajouter = (type, midi) => file.set(type + midi, { type, midi, sr: this.ctx.sampleRate });
    ajouter('basse', n.fondamentale);
    ajouter('basse', n.quinte);
    n.accord.forEach(m => ajouter('accord', m));
    for (let m = 69; m <= 81; m++) if (convient(m, enCours)) ajouter('droite', m);
    const urgentes = [...file.values()];
    for (let i = 0; i < 12; i++) { ajouter('basse', 35 + i); ajouter('accord', 55 + i); }
    for (let m = 69; m <= 81; m++) ajouter('droite', m);
    return { urgentes, autres: [...file.values()].slice(urgentes.length) };
  }

  // Calcule des notes dans un fil séparé et les range dans `notes`, tant que `valable()`.
  async #calculer(son, taches, notes, valable, surNote = () => {}) {
    if (!taches.length) return;
    const completer = son === 'musette' ? n => n : await enregistrements(this.ctx, son);
    const pretes = await Promise.all(taches.map(completer));
    if (!valable()) return;
    const fil = new Worker(new URL('./calcul.js', import.meta.url), { type: 'module' });
    try {
      await new Promise((ok, echec) => {
        let restantes = pretes.length;
        fil.onerror = echec;
        fil.onmessage = ({ data: { type, midi, son: echantillons } }) => {
          if (!valable()) return ok();
          this.#ranger(type, midi, echantillons, notes);
          surNote();
          if (!--restantes) ok();
        };
        pretes.forEach(n => fil.postMessage(n));
      });
    } finally { fil.terminate(); }
  }

  // Change d'accordéon. Dès que les notes de l'accord en cours sont là, le nouveau son prend le relais
  // et `utilisable` est appelé ; les autres notes suivent.
  async preparer(accords, son = this.son, avancement = () => {}, utilisable = () => {}) {
    this.anticipation = null;
    const demande = this.demande = {}, valable = () => demande === this.demande;
    const connues = this.prets.get(son);
    if (connues) {
      this.#adopter(connues, son);
      utilisable();
      return;
    }
    const { urgentes, autres } = this.#notesUtiles(accords);
    const nouvelles = new Map(this.avances.get(son)), manquent = urgentes.filter(n => !nouvelles.has(n.type + n.midi));
    let faites = 0;
    try {
      await this.#calculer(son, manquent, nouvelles, valable, () => avancement(++faites / manquent.length));
      if (!valable()) return;
      // Les notes encore manquantes gardent l'ancien son, le temps d'arriver.
      const notes = new Map([...this.notes, ...nouvelles]);
      this.#adopter(notes, son);
      utilisable();
      await this.#calculer(son, autres, notes, valable);
      if (!valable()) return;
      // Les trois derniers sons entendus restent prêts : passer de l'un à l'autre est instantané.
      this.prets.set(son, notes);
      if (this.prets.size > 3) this.prets.delete([...this.prets.keys()].find(k => k !== son));
    } catch (e) {
      if (valable()) throw e; // un son abandonné ne signale rien
    }
  }

  // Pendant qu'on choisit un accordéon : prépare d'avance les premières notes de chacun.
  async anticiper(accords, sons) {
    const jeton = this.anticipation = {}, valable = () => jeton === this.anticipation;
    for (const son of sons) {
      if (this.prets.has(son)) continue;
      const notes = this.avances.get(son) ?? new Map();
      const manquent = this.#notesUtiles(accords).urgentes.filter(n => !notes.has(n.type + n.midi));
      try { await this.#calculer(son, manquent, notes, valable); } catch { continue; } // pas de réseau : on verra au moment du choix
      if (!valable()) return;
      this.avances.set(son, notes);
    }
  }
  oublierAvances() { this.anticipation = null; this.avances.clear(); }

  // Passe au nouveau son sans attendre le coup suivant : ce qui sonne ou va sonner change de timbre en route.
  #adopter(notes, son) {
    this.notes = notes;
    this.son = son;
    this.pret = true;
    const t = this.ctx.currentTime;
    this.coups.forEach(c => { c.voix = c.voix.map(v => this.#remplacer(v, t)); });
    if (this.tenue) this.tenue.voix = this.#remplacer(this.tenue.voix, t);
  }

  #remplacer(voix, t) {
    if (voix.fin < t + .08) return voix;
    const { type, midi, force, debut, origine, fin } = voix, quand = Math.max(t, debut);
    const nouvelle = this.#lancer(type, midi, quand, force, quand - origine);
    this.#relacher(voix, t, .012);
    if (fin < Infinity) this.#relacher(nouvelle, fin);
    return nouvelle;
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
    // Une note tenue depuis longtemps reprend dans sa boucle.
    const ecoule = deja;
    if (type === 'droite' && deja > DEBUT_BOUCLE) deja = DEBUT_BOUCLE + (deja - DEBUT_BOUCLE) % BOUCLE;
    source.start(quand, deja);
    if (deja) {
      g.gain.setValueAtTime(0, quand);
      g.gain.linearRampToValueAtTime(force, quand + .025);
    }
    return { source, g, type, midi, force, debut: quand, origine: quand - ecoule, fin: Infinity };
  }

  #relacher(voix, quand, tau = .05) {
    // Un coup déjà relâché plus tôt garde sa fin.
    if (quand >= voix.fin) return;
    // Pas encore commencée : on la fait taire avant son départ.
    if (quand <= voix.debut) { quand = Math.min(quand, this.ctx.currentTime); tau = .004; }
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
    if (this.tenue) { this.#relacher(this.tenue.voix, quand, .08); this.sortante = this.tenue.voix; }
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
      this.prochain = t + .01;
      this.neuf = true;
      this.horloge = setInterval(() => this.#avancer(), 25);
      this.#avancer();
      return;
    }
    this.finale = null;
    this.#demander(accord);
  }

  // Fait entendre un accord une fois, sans lancer le rythme.
  essayer(accord) {
    if (this.enJeu) return;
    this.arreter();
    const quand = this.ctx.currentTime + .01, duree = .8;
    for (const joue of ['F', 'A']) {
      this.coups.push({ quand, rang: 0, numero: 0, joue, duree, force: .9, temps: -1, voix: this.#frapper(joue, accord, quand, duree, .9) });
    }
  }

  // Accord choisi par le doigt, même s'il attend encore son temps.
  get choisi() { return this.attente ?? this.accord; }

  #surUnTemps(rang) { return Number.isInteger(this.rythme.coups[rang].t); }

  // Change d'accord tout de suite, ou au temps suivant selon le réglage.
  #demander(accord) {
    this.attente = null;
    if (accord === this.accord) return;
    const t = this.ctx.currentTime, temps = this.coups.filter(c => !c.droite && this.#surUnTemps(c.rang));
    if (!this.auTemps || temps.some(c => c.quand <= t && t - c.quand < RETARD_ADMIS)) {
      const suspendues = this.#annulerFuturs(t);
      this.#basculer(accord, t);
      suspendues.forEach(c => this.#ajouterDroite(c.joue, c.quand, c.duree, c.force));
    } else {
      this.attente = accord;
      // Le temps suivant est peut-être déjà programmé avec l'ancien accord.
      const suivant = temps.find(c => c.quand > t);
      if (suivant) this.#annulerFuturs(suivant.quand - .005);
    }
    this.#avancer();
  }

  // À l'instant `t`, ce qui sonne glisse vers le nouvel accord, sans nouvelle attaque.
  #basculer(accord, t) {
    this.accord = accord;
    this.neuf = true;
    let entendu = false;
    this.coups.forEach(c => {
      const reste = c.quand + c.duree - t;
      // Une note de main droite qui convient aussi au nouvel accord continue simplement.
      if (reste <= 0 || (c.droite && convient(c.voix.at(-1).midi, accord))) return;
      c.voix.forEach(v => this.#relacher(v, t, .012));
      if (reste < .08) return;
      const joue = c.joue === 'Q' ? 'F' : c.joue;
      if (joue === 'F') this.neuf = false;
      if (!c.droite) entendu = true;
      // Les anciennes voix restent connues : « Arrêter net » doit pouvoir les couper.
      c.voix = [...c.voix, ...this.#frapper(joue, accord, t, reste, c.force, Math.max(.001, t - c.quand))];
    });
    // Doigt posé dans un silence du rythme : l'accord se fait entendre doucement jusqu'au coup suivant.
    const silence = this.prochain - t;
    if (!entendu && silence > .06) {
      this.coups.push({ quand: t, rang: this.rang, numero: this.numero, joue: 'A', duree: silence, force: .55, temps: this.tempsCourant, voix: this.#frapper('A', accord, t, silence, .55, .12) });
    }
    this.#tenir(accord, t, false, .06);
  }

  // Retire les coups pas encore entendus et reprend le motif à cet endroit.
  // Renvoie les notes de main droite qui précèdent cette reprise, à rejouer si besoin.
  #annulerFuturs(aPartir) {
    const seuil = aPartir + .004, t = this.ctx.currentTime;
    const futurs = this.coups.filter(c => c.quand > seuil);
    // L'horloge audio avance par paquets : une note « future » a pu démarrer, d'où un fondu et non une coupe.
    futurs.forEach(c => c.voix.forEach(v => this.#relacher(v, t, .004)));
    this.coups = this.coups.filter(c => c.quand <= seuil);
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
      if (this.attente && this.#surUnTemps(this.rang)) {
        const accord = this.attente;
        this.attente = null;
        this.#basculer(accord, this.prochain);
      }
      if (this.finale && coup.t % this.rythme.mesure === 0) return this.#conclure(this.prochain);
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

  // La fin de chanson est lancée et sonne encore.
  get finit() {
    return !!this.finale || (!this.enJeu && this.coups.some(c => c.temps >= 0 && c.quand + c.duree > this.ctx.currentTime));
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
    this.attente = null;
    this.finale = null;
  }

  arreter() {
    const t = this.ctx.currentTime;
    this.#annulerFuturs(t);
    this.#cesser();
    this.coups.forEach(c => c.voix.forEach(v => this.#relacher(v, t)));
    this.coups = [];
    this.#tenir(null, t + .005);
    if (this.sortante) { this.#relacher(this.sortante, t); this.sortante = null; }
    if (this.tenueFinale) { this.#relacher(this.tenueFinale, t, .08); this.tenueFinale = null; }
  }

  // Fin de chanson : on va au bout de la mesure sur la tonique, puis basse, accord, coup final.
  finir(tonique) {
    if (!this.enJeu) return;
    this.finale = tonique;
    this.#demander(tonique);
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
