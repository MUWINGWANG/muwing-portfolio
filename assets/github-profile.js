// Show the bundled GitHub card immediately. Replace it only after the current
// profile image loads, so an unreachable GitHub host never leaves a blank card.
(() => {
  const card = document.querySelector('[data-github-card]');
  if (!card) return;

  const latest = new Image();
  latest.onload = () => { card.src = latest.src; };
  latest.src = card.dataset.githubSrc;
})();
