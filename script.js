(() => {
  'use strict';

  // ---- Background music: starts on the same tap that opens the invite ----
  const bgAudio = document.querySelector('[data-bg-audio]');
  const soundToggle = document.querySelector('[data-sound-toggle]');
  if (bgAudio && soundToggle){
    bgAudio.volume = 0.5;

    function setMusicMuted(muted){
      bgAudio.muted = muted;
      soundToggle.classList.toggle('is-muted', muted);
      soundToggle.setAttribute('aria-label', muted ? 'Play music' : 'Mute music');
      soundToggle.setAttribute('aria-pressed', String(!muted));
    }
    setMusicMuted(false);

    soundToggle.addEventListener('click', () => setMusicMuted(!bgAudio.muted));
  }

  // ---- Hero: tap-to-open video ----
  const hero = document.querySelector('[data-hero]');
  if (hero){
    const video = hero.querySelector('[data-hero-video]');
    const tapBtn = hero.querySelector('[data-hero-tap]');
    let opened = false;

    // The poster attribute (a real extracted frame, see images/hero-poster.jpg)
    // covers the "first frame" on load — no need to nudge playback for it,
    // which on mobile networks was competing with the real tap-to-play
    // request and made the clip feel like it never loaded.
    video.load();

    // Matches the hero's longest .reveal-up delay + its animation length
    // (the scroll cue: --d:1.5s + .9s), so the name reveal finishes right
    // as the clip reaches its last frame instead of starting after it stops.
    const REVEAL_LEAD_SECONDS = 2.4;
    let revealed = false;

    function revealNames(){
      if (revealed) return;
      revealed = true;
      hero.classList.add('hero--open');
    }

    function openInvite(){
      if (opened) return;
      opened = true;
      tapBtn.disabled = true;
      hero.classList.add('hero--playing'); // hide the seal immediately

      if (bgAudio){
        bgAudio.play().catch(() => {});
        soundToggle.hidden = false;
      }

      function onTimeUpdate(){
        const lead = video.duration ? video.duration - REVEAL_LEAD_SECONDS : 0;
        if (video.currentTime >= Math.max(0, lead)){
          video.removeEventListener('timeupdate', onTimeUpdate);
          revealNames();
        }
      }

      const finish = () => { video.pause(); revealNames(); };

      video.addEventListener('timeupdate', onTimeUpdate);
      video.addEventListener('ended', finish, { once: true });
      // Fallback for a missing source, a decode error, or a slow/blocked
      // connection — don't strand the guest looking at a paused seal.
      video.addEventListener('error', finish, { once: true });
      const stallTimer = setTimeout(() => { if (!revealed) finish(); }, 4500);
      video.addEventListener('playing', () => clearTimeout(stallTimer), { once: true });

      const playPromise = video.play();
      if (playPromise && playPromise.catch){
        playPromise.catch(() => { clearTimeout(stallTimer); finish(); });
      }
    }

    tapBtn.addEventListener('click', openInvite);
  }

  // ---- Countdown timer ----
  const countdowns = document.querySelectorAll('[data-countdown]');
  function pad(n){ return String(n).padStart(2, '0'); }
  function tick(el){
    const target = new Date(el.dataset.countdown).getTime();
    const diff = Math.max(0, target - Date.now());
    el.querySelector('[data-days]').textContent = pad(Math.floor(diff / 86400000));
    el.querySelector('[data-hours]').textContent = pad(Math.floor((diff % 86400000) / 3600000));
    el.querySelector('[data-minutes]').textContent = pad(Math.floor((diff % 3600000) / 60000));
    el.querySelector('[data-seconds]').textContent = pad(Math.floor((diff % 60000) / 1000));
  }
  if (countdowns.length){
    countdowns.forEach(tick);
    setInterval(() => countdowns.forEach(tick), 1000);
  }

  // ---- Scroll reveal ----
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && revealEls.length){
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting){
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(el => io.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add('is-visible'));
  }

  // ---- Scratch-to-reveal card ----
  const scratchCard = document.querySelector('[data-scratch]');
  if (scratchCard){
    const canvas = scratchCard.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    let scratching = false;
    let revealed = false;
    let activePointerId = null;
    let strokeCount = 0; // real drag samples this session; guards against spurious reveals

    function paintLayer(){
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // A resize mid-load can otherwise leave a spuriously "revealed" canvas
      // permanently invisible after its content gets redrawn. Only skip the
      // reset once the user has actually scratched a meaningful amount.
      if (revealed && strokeCount < 8){
        revealed = false;
        canvas.style.transition = '';
        canvas.style.opacity = '';
        canvas.style.pointerEvents = '';
      }
      if (revealed) return;

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#d9ac57');
      grad.addColorStop(1, '#8a5a2f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(255,255,255,.12)';
      for (let i = 0; i < 60; i++){
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 1.6 + .4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.font = '600 15px "Cormorant Garamond", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Scratch to reveal', w / 2, h / 2);
    }

    function pointFromEvent(e){
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    function scratchAt(x, y){
      strokeCount++;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(x, y, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    function checkRevealed(){
      if (revealed || strokeCount < 8) return;
      const w = canvas.width, h = canvas.height;
      const data = ctx.getImageData(0, 0, w, h).data;
      let clear = 0, sampled = 0;
      for (let i = 3; i < data.length; i += 4 * 37){
        sampled++;
        if (data[i] === 0) clear++;
      }
      if (sampled && clear / sampled > 0.55){
        revealed = true;
        canvas.style.transition = 'opacity .7s ease';
        canvas.style.opacity = '0';
        canvas.style.pointerEvents = 'none';
      }
    }

    canvas.addEventListener('pointerdown', (e) => {
      scratching = true;
      activePointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      const p = pointFromEvent(e);
      scratchAt(p.x, p.y);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!scratching || e.pointerId !== activePointerId) return;
      const p = pointFromEvent(e);
      scratchAt(p.x, p.y);
    });
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerId !== activePointerId) return;
      scratching = false;
      checkRevealed();
    });
    canvas.addEventListener('pointerleave', () => { if (scratching) checkRevealed(); });

    window.addEventListener('resize', paintLayer);
    paintLayer();
  }

  // ---- Moments carousel ----
  const carousel = document.querySelector('[data-carousel]');
  if (carousel){
    const track = carousel.querySelector('[data-track]');
    const slides = Array.from(track.children);
    const dotsWrap = carousel.querySelector('[data-dots]');
    let index = 0;
    let timer;

    slides.forEach((_, i) => {
      const dot = document.createElement('span');
      if (i === 0) dot.classList.add('is-active');
      dot.addEventListener('click', () => goTo(i));
      dotsWrap.appendChild(dot);
    });
    const dots = Array.from(dotsWrap.children);

    function goTo(i){
      slides[index].classList.remove('is-active');
      dots[index].classList.remove('is-active');
      index = (i + slides.length) % slides.length;
      slides[index].classList.add('is-active');
      dots[index].classList.add('is-active');
    }

    function startAutoplay(){
      clearInterval(timer);
      timer = setInterval(() => goTo(index + 1), 4200);
    }

    slides[0].classList.add('is-active');
    startAutoplay();

    let startX = 0;
    track.addEventListener('pointerdown', (e) => { startX = e.clientX; });
    track.addEventListener('pointerup', (e) => {
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 40){
        goTo(index + (dx < 0 ? 1 : -1));
        startAutoplay();
      }
    });
  }

})();
