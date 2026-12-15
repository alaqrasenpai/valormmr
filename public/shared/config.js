// Where the API (and the name index) live. The Worker serves them itself; the site on
// GitHub Pages (valorant.alaqra.dev) calls the Worker, which allows that origin.
const WORKER = 'https://valormmr.valormmr.workers.dev';
const SAME_ORIGIN = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.hostname.endsWith('.workers.dev');

export const API_BASE = SAME_ORIGIN ? '' : WORKER;
