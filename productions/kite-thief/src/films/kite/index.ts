// The Kite Thief: 109 s, an original story in the style-short format (three.js sets, flat cartoon cast, a
// travelling camera, one-word captions). See script.txt for the narration and sentence_times.txt for the beats.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';

export const kite: FilmDef = {
  id: 'KiteThief',
  duration: DURATION,
  words: words as Word[],
  // the bell's ring: comic speed lines on the tower shot
  bursts: [{ a: 4.15, b: 4.9, cx: 0.5, cy: 0.3 }],
  // one word at a time under the narration, as the worked example's reference had it
  captions: { words: 1, y: 0.76, size: 78, stroke: 7, font: 'CapSans', weight: 900 },
  voice: 'kite/voice.wav',
  create: (canvas, o) => Film.create(canvas, o),
};
