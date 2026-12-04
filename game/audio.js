export function createGameAudio() {
  const toggle = document.querySelector('.game-sound');
  const sounds = Object.fromEntries([...document.querySelectorAll('audio[data-sound]')]
    .map(audio => [audio.dataset.sound, audio]));
  let playing;
  let enabled = true;

  toggle.addEventListener('click', () => {
    enabled = !enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    if (!enabled) playing?.pause();
  });

  return effect => {
    if (!enabled) return;
    playing?.pause();
    playing = sounds[effect];
    playing.currentTime = 0;
    playing.play().catch(() => {});
  };
}
