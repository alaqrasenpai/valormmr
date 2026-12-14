// Address of the ValorMMR API server, used when the site is opened from GitHub Pages or a domain.
// Example: 'https://valormmr.onrender.com' (no trailing slash). Never put an API key in this file.
const API_SERVER = '';

const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const API_BASE = IS_LOCAL ? '' : API_SERVER;
