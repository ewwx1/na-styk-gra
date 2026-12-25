// Auta bazowe w wersji seryjnej. Części, masy i malowania są w parts.js.
import { BASES, buildSpec, newProject } from './parts.js';

export const CARS = Object.fromEntries(Object.keys(BASES).map((k) => [k, buildSpec(newProject(k))]));
