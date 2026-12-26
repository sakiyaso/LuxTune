const { webFrame } = require('electron');

// Electron pages have no window.chrome. This defines a minimal one in the page's own world
// before page scripts run. It exposes no Node or Electron APIs.
webFrame
  .executeJavaScript("if (typeof window.chrome === 'undefined') { window.chrome = { runtime: {} }; }")
  .catch(() => {});