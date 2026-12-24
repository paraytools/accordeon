// Fil de calcul séparé : prépare les notes sans gêner l'affichage ni le rythme.
import { rendreNote } from './synthese.js';
import { adapterNote } from './enregistrement.js';

onmessage = ({ data }) => {
  const { type, midi, sr } = data;
  const son = data.x ? adapterNote(data) : rendreNote(type, midi, sr);
  postMessage({ type, midi, son }, [son.buffer]);
};
