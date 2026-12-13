// Never delay authentication or reveal a partially downloaded decorative image.
(() => {
  const image = document.getElementById('tpxLoginBackdrop');
  if (!image) return;
  async function reveal() {
    if (!image.naturalWidth) return;
    try {
      if (typeof image.decode === 'function') await image.decode();
      if (image.naturalWidth) image.classList.add('is-decoded');
    } catch {
      // Keep the readable gradient if decoding fails.
    }
  }
  if (image.complete) void reveal();
  else image.addEventListener('load', reveal, {once:true});
})();
