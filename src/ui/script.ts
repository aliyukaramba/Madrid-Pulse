// Served from /static/theme.js. Applies the saved theme and handles the toggle button.
// Served as a same-origin script so the Content Security Policy needs no inline script.
export const THEME_JS = `(function () {
  var KEY = 'mp-theme';
  var root = document.documentElement;
  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  var saved = read();
  if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);
  document.addEventListener('click', function (event) {
    var btn = event.target && event.target.closest ? event.target.closest('[data-theme-toggle]') : null;
    if (!btn) return;
    var current = root.getAttribute('data-theme');
    var dark = current ? current === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    var next = dark ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    write(next);
  });
})();`;
