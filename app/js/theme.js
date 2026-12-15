// Runs before the page draws (a plain script in <head>, not a module) so a saved theme
// shows without a flash. main.js applies changes after that through applyTheme().
(function () {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('ft-settings') || '{}'); } catch (e) {}
  const d = document.documentElement;
  d.dataset.theme = s.theme || 'auto';
  d.dataset.palette = s.palette || 'rosewood';
})();
