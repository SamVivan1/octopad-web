// The tour video. It streams in 2 second pieces and picks the quality that fits the connection
// and the size of the player. The first seconds load as the section comes near, so play is instant.
const DIR = `${import.meta.env.BASE_URL}media/tour-v1/`;
const AHEAD = 6; // seconds to buffer before play is pressed
const PLAYING = 60; // seconds to buffer while playing

export function setupVideo(box) {
  const video = box.querySelector('video'), cover = box.querySelector('.cover');
  const saving = navigator.connection?.saveData;
  let ready = null, hls = null;

  function plain() {
    hls?.destroy();
    hls = null;
    const at = video.currentTime;
    const go = !video.paused;
    video.src = `${DIR}fallback.mp4`;
    if (at) video.currentTime = at;
    if (go) video.play().catch(() => {});
  }

  async function attach() {
    const { default: Hls } = await import('hls.js/light');
    if (Hls.isSupported()) {
      const mbps = Math.min(navigator.connection?.downlink || 1.2, 4);
      hls = new Hls({
        capLevelToPlayerSize: true,
        abrEwmaDefaultEstimate: mbps * 8e5, // first guess, then it measures
        maxBufferLength: AHEAD,
        maxBufferSize: 0, // only the seconds above count
        backBufferLength: 30,
      });
      let repairs = 0;
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && repairs++ < 2) hls.recoverMediaError();
        else plain();
      });
      hls.loadSource(`${DIR}master.m3u8`);
      hls.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = `${DIR}master.m3u8`; // iPhone
    } else plain();
  }
  const prepare = () => (ready ??= attach().catch(plain));

  if (!saving) {
    const near = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      near.disconnect();
      prepare();
    }, { rootMargin: '900px 0px' });
    near.observe(box);
  }

  const busy = (on) => box.classList.toggle('busy', on);
  cover.addEventListener('click', async () => {
    box.classList.add('started');
    busy(true);
    video.controls = true;
    await prepare();
    video.focus({ preventScroll: true });
    video.play().catch(() => busy(false));
  });
  video.addEventListener('play', () => { if (hls) hls.config.maxBufferLength = PLAYING; });
  video.addEventListener('waiting', () => busy(true));
  for (const e of ['playing', 'pause', 'canplay', 'error']) video.addEventListener(e, () => busy(false));
}
