// Every film in this project. A new film: copy films/starter (the minimal template, a day and a night look) or
// films/mill (the full worked example) to films/<name>, then add it here.
import { FilmDef } from '../types';
import { starterDay, starterNight } from './starter';
import { kite } from './kite';

export const FILMS: FilmDef[] = [kite, starterDay, starterNight];
