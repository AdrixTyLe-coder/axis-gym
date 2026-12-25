/* ==========================================================================
   js/timer.js — Temporizador circular a prueba de bloqueos y doble toque iOS
   - Nunca destruye el DOM en cada tick (actualiza solo textContent y SVG).
   - Responde al primer toque con pointerdown + preventDefault() para evitar
     conflictos de blur con inputs enfocados en Safari iOS.
   - Calcula el tiempo restante con Date.now() frente a endTime.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const TIMER_STORAGE_KEY = 'axis_gym_timer_v2';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 96; // r=96 -> 603.1858

  let audioCtx = null;
  let audioUnlocked = false;
  let intervalId = null;

  let timerState = {
    running: false,
    paused: false,
    finished: false,
    endTime: null,
    pausedRemainingMs: null,
    durationSec: 90,
    label: 'Descanso',
    overlayOpen: false
  };

  function loadTimerState() {
    try {
      const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
      if (raw) {
        timerState = Object.assign({}, timerState, JSON.parse(raw));
      }
    } catch (_) {}
  }

  function saveTimerState() {
    try {
      window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timerState));
    } catch (_) {}
  }

  function getAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    return audioCtx;
  }

  function unlockAudio() {
    if (audioUnlocked) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
      audioUnlocked = true;
    } catch (_) {}
  }

  function playCompletionTone(force = false) {
    const soundEnabled =
      force || (GymApp.state && GymApp.state.prefs && GymApp.state.prefs.soundEnabled !== false);
    if (!soundEnabled) return;

    const ctx = getAudioContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const notes = [
        { freq: 880, start: 0, dur: 0.11 },
        { freq: 880, start: 0.16, dur: 0.11 },
        { freq: 1318.5, start: 0.34, dur: 0.26 }
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(0.28, now + n.start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    } catch (_) {}

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([120, 60, 120]);
      } catch (_) {}
    }
  }

  function blurActiveInput() {
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
      try {
        active.blur();
      } catch (_) {}
    }
  }

  function getRemainingMs() {
    if (timerState.running && timerState.endTime) {
      return Math.max(0, timerState.endTime - Date.now());
    }
    if (timerState.paused && timerState.pausedRemainingMs !== null) {
      return Math.max(0, timerState.pausedRemainingMs);
    }
    if (timerState.finished) {
      return 0;
    }
    return (timerState.durationSec || 90) * 1000;
  }

  function syncAndUpdate() {
    if (timerState.running && timerState.endTime) {
      const remMs = Math.max(0, timerState.endTime - Date.now());
      if (remMs <= 0) {
        timerState.running = false;
        timerState.paused = false;
        timerState.finished = true;
        timerState.endTime = null;
        timerState.pausedRemainingMs = 0;
        timerState.overlayOpen = true;
        saveTimerState();
        playCompletionTone(false);
        if (GymApp.wakeLock) GymApp.wakeLock.sync();
      }
    }
    updateTimerDOM();
  }

  function updateTimerDOM() {
    const U = GymApp.utils;
    const shell = document.getElementById('app');
    const overlay = document.getElementById('rest-timer-overlay');
    const sheet = document.getElementById('timer-sheet');
    const titleEl = document.getElementById('timer-sheet-label');
    const clockEl = document.getElementById('timer-clock-text');
    const statusEl = document.getElementById('timer-status-text');
    const ringEl = document.getElementById('timer-ring-progress');
    const iconPlay = document.getElementById('timer-icon-play');
    const iconPause = document.getElementById('timer-icon-pause');
    const closeBtn = document.getElementById('timer-close-btn');
    const headerBtn = document.getElementById('btn-toggle-timer-drawer');
    const headerBadge = document.getElementById('header-timer-badge');
    const miniPill = document.getElementById('timer-mini-pill');
    const miniTime = document.getElementById('timer-mini-time');
    const miniLabel = document.getElementById('timer-mini-label');

    if (!overlay || !ringEl || !clockEl) return;

    const remMs = getRemainingMs();
    const remSec = Math.ceil(remMs / 1000);
    const totalMs = Math.max(1000, (timerState.durationSec || 90) * 1000);
    const clockStr = U.formatClock(remSec);

    // Top bar DESC pill
    if (headerBtn && headerBadge) {
      headerBtn.classList.toggle('is-running', timerState.running || timerState.paused);
      headerBtn.classList.toggle('is-done', timerState.finished);
      if (timerState.running || timerState.paused) {
        headerBadge.textContent = clockStr;
      } else if (timerState.finished) {
        headerBadge.textContent = 'LISTO';
      } else {
        headerBadge.textContent = 'DESC';
      }
    }

    // Floating minimized pill (visible when active/paused/finished & overlay minimized)
    const showMini = !timerState.overlayOpen && (timerState.running || timerState.paused || timerState.finished);
    if (miniPill) {
      miniPill.hidden = !showMini;
      miniPill.classList.toggle('is-finished', timerState.finished);
      if (miniTime) miniTime.textContent = timerState.finished ? 'LISTO' : clockStr;
      if (miniLabel) miniLabel.textContent = timerState.label || 'Descanso';
    }
    if (shell) {
      shell.classList.toggle('has-mini-timer', showMini);
    }

    // Circular overlay visibility
    overlay.hidden = !timerState.overlayOpen;
    if (!timerState.overlayOpen) return;

    if (sheet) sheet.classList.toggle('is-finished', timerState.finished);
    if (titleEl) titleEl.textContent = timerState.label || 'Descanso';
    clockEl.textContent = clockStr;

    if (statusEl) {
      if (timerState.finished) statusEl.textContent = 'Descanso completado';
      else if (timerState.running) statusEl.textContent = 'En marcha';
      else if (timerState.paused) statusEl.textContent = 'En pausa';
      else statusEl.textContent = 'Listo para iniciar';
    }

    // SVG circular progress ring
    let ratio = 1;
    if (timerState.finished) {
      ratio = 1;
    } else if (timerState.running || timerState.paused) {
      ratio = Math.max(0, Math.min(1, remMs / totalMs));
    }
    ringEl.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2);
    ringEl.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);

    // Play / Pause icon
    if (iconPlay && iconPause) {
      iconPlay.hidden = timerState.running;
      iconPause.hidden = !timerState.running;
    }

    if (closeBtn) {
      closeBtn.textContent = timerState.running || timerState.paused ? 'Detener y cerrar' : 'Cerrar';
    }

    // Highlight active preset pill
    const presetsWrap = document.getElementById('timer-presets');
    if (presetsWrap) {
      presetsWrap.querySelectorAll('[data-timer-preset]').forEach((b) => {
        const sec = parseInt(b.dataset.timerPreset, 10);
        b.classList.toggle('is-active', sec === timerState.durationSec);
      });
    }
  }

  /**
   * Vincula un elemento para responder siempre al PRIMER toque en iOS
   * evitando conflictos con el evento blur de inputs y doble disparo.
   */
  function bindFirstTap(el, handler) {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      unlockAudio();
      blurActiveInput();
      handler(e);
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        unlockAudio();
        handler(e);
      }
    });
  }

  GymApp.timer = {
    init() {
      loadTimerState();

      ['pointerdown', 'touchstart', 'click'].forEach((evt) => {
        document.addEventListener(evt, unlockAudio, { passive: true });
      });

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) syncAndUpdate();
      });
      window.addEventListener('focus', syncAndUpdate);
      window.addEventListener('pageshow', syncAndUpdate);

      // Header DESC button -> opens/toggles immediately on FIRST tap
      const headerBtn = document.getElementById('btn-toggle-timer-drawer');
      bindFirstTap(headerBtn, () => {
        this.toggleOverlay();
      });

      // Minimized pill -> expands immediately on FIRST tap
      const miniPill = document.getElementById('timer-mini-pill');
      bindFirstTap(miniPill, () => {
        this.openOverlay();
      });

      // Controls inside circular timer overlay (single delegation via pointerdown)
      const overlay = document.getElementById('rest-timer-overlay');
      if (overlay) {
        overlay.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;

          // Tapping backdrop minimizes when running or closes when idle
          if (e.target === overlay) {
            e.preventDefault();
            this.minimize();
            return;
          }

          const presetBtn = e.target.closest('[data-timer-preset]');
          if (presetBtn) {
            e.preventDefault();
            unlockAudio();
            const sec = parseInt(presetBtn.dataset.timerPreset, 10);
            this.start(sec, 'Descanso');
            return;
          }

          const adjBtn = e.target.closest('[data-timer-adjust]');
          if (adjBtn) {
            e.preventDefault();
            unlockAudio();
            this.adjust(parseInt(adjBtn.dataset.timerAdjust, 10));
            return;
          }

          const actionBtn = e.target.closest('[data-timer-action]');
          if (actionBtn) {
            e.preventDefault();
            unlockAudio();
            const act = actionBtn.dataset.timerAction;
            if (act === 'toggle-play') this.togglePlayPause();
            else if (act === 'minimize') this.minimize();
            else if (act === 'close') this.stop(true);
          }
        });
      }

      if (intervalId) clearInterval(intervalId);
      intervalId = window.setInterval(syncAndUpdate, 150);
      syncAndUpdate();
    },

    start(seconds, label = 'Descanso', openOverlay = true) {
      unlockAudio();
      const sec = Math.max(5, parseInt(seconds, 10) || 90);
      timerState = {
        running: true,
        paused: false,
        finished: false,
        endTime: Date.now() + sec * 1000,
        pausedRemainingMs: null,
        durationSec: sec,
        label,
        overlayOpen: Boolean(openOverlay)
      };
      saveTimerState();
      syncAndUpdate();
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    togglePlayPause() {
      if (timerState.running) {
        const rem = Math.max(1000, getRemainingMs());
        timerState.running = false;
        timerState.paused = true;
        timerState.endTime = null;
        timerState.pausedRemainingMs = rem;
        saveTimerState();
        updateTimerDOM();
        if (GymApp.wakeLock) GymApp.wakeLock.sync();
        return;
      }

      if (timerState.paused && timerState.pausedRemainingMs > 0) {
        timerState.running = true;
        timerState.paused = false;
        timerState.finished = false;
        timerState.endTime = Date.now() + timerState.pausedRemainingMs;
        timerState.pausedRemainingMs = null;
        saveTimerState();
        syncAndUpdate();
        if (GymApp.wakeLock) GymApp.wakeLock.sync();
        return;
      }

      // Idle or finished -> start configured duration
      this.start(timerState.durationSec || 90, timerState.label || 'Descanso', true);
    },

    adjust(deltaSec) {
      if (timerState.running && timerState.endTime) {
        const newEnd = timerState.endTime + deltaSec * 1000;
        const now = Date.now();
        if (newEnd <= now) {
          timerState.endTime = now;
        } else {
          timerState.endTime = newEnd;
          const remSec = Math.ceil((newEnd - now) / 1000);
          if (remSec > timerState.durationSec) timerState.durationSec = remSec;
        }
      } else if (timerState.paused && timerState.pausedRemainingMs !== null) {
        const nextMs = Math.max(5000, timerState.pausedRemainingMs + deltaSec * 1000);
        timerState.pausedRemainingMs = nextMs;
        const sec = Math.ceil(nextMs / 1000);
        if (sec > timerState.durationSec) timerState.durationSec = sec;
      } else {
        timerState.durationSec = Math.max(15, (timerState.durationSec || 90) + deltaSec);
        timerState.finished = false;
      }
      saveTimerState();
      syncAndUpdate();
    },

    minimize() {
      if (timerState.finished) {
        this.stop(true);
        return;
      }
      timerState.overlayOpen = false;
      saveTimerState();
      updateTimerDOM();
    },

    openOverlay() {
      timerState.overlayOpen = true;
      saveTimerState();
      updateTimerDOM();
    },

    toggleOverlay() {
      if (timerState.overlayOpen) {
        this.minimize();
      } else {
        this.openOverlay();
      }
    },

    stop(closeOverlay = true) {
      timerState.running = false;
      timerState.paused = false;
      timerState.finished = false;
      timerState.endTime = null;
      timerState.pausedRemainingMs = null;
      if (closeOverlay) timerState.overlayOpen = false;
      saveTimerState();
      updateTimerDOM();
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    getState() {
      return Object.assign({}, timerState, { remainingMs: getRemainingMs() });
    }
  };
})();
