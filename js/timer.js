/* ==========================================================================
   js/timer.js — Temporizador de descanso a prueba de bloqueos de iOS
   Calcula tiempo restante estrictamente con Date.now() vs endTime.
   Audio sintetizado limpio con Web Audio API desbloqueado al primer toque.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const TIMER_STORAGE_KEY = 'axis_gym_timer_v1';

  let audioCtx = null;
  let audioUnlocked = false;
  let intervalId = null;

  let timerState = {
    running: false,
    finished: false,
    endTime: null,
    durationSec: 90,
    label: 'Descanso',
    panelOpen: false
  };

  function loadTimerState() {
    try {
      const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        timerState = Object.assign({}, timerState, parsed);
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
    const soundEnabled = force || (GymApp.state && GymApp.state.prefs && GymApp.state.prefs.soundEnabled !== false);
    if (!soundEnabled) return;

    const ctx = getAudioContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      // Secuencia técnica limpia estilo cronómetro digital (3 pulsos)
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

  function getRemainingMs() {
    if (!timerState.running || !timerState.endTime) return 0;
    return Math.max(0, timerState.endTime - Date.now());
  }

  function syncAndRender() {
    if (timerState.running && timerState.endTime) {
      const remMs = getRemainingMs();
      if (remMs <= 0) {
        timerState.running = false;
        timerState.finished = true;
        timerState.endTime = null;
        timerState.panelOpen = true;
        saveTimerState();
        playCompletionTone(false);
      }
    }
    renderTimerUI();
  }

  function renderTimerUI() {
    const bar = document.getElementById('rest-timer-bar');
    const shell = document.getElementById('app');
    const headerBtn = document.getElementById('btn-toggle-timer-drawer');
    const headerBadge = document.getElementById('header-timer-badge');
    if (!bar || !shell) return;

    const U = GymApp.utils;
    const remMs = getRemainingMs();
    const remSec = Math.ceil(remMs / 1000);

    // Update top header indicator
    if (headerBtn && headerBadge) {
      headerBtn.classList.toggle('is-running', timerState.running);
      headerBtn.classList.toggle('is-done', timerState.finished);
      if (timerState.running) {
        headerBadge.textContent = U.formatClock(remSec);
      } else if (timerState.finished) {
        headerBadge.textContent = 'LISTO';
      } else {
        headerBadge.textContent = 'DESC';
      }
    }

    const visible = timerState.running || timerState.finished || timerState.panelOpen;
    bar.hidden = !visible;
    shell.classList.toggle('has-timer-bar', visible);
    if (!visible) return;

    bar.classList.toggle('is-finished', timerState.finished);

    const pct = timerState.running && timerState.durationSec > 0
      ? Math.max(0, Math.min(100, (remMs / (timerState.durationSec * 1000)) * 100))
      : timerState.finished
        ? 100
        : 0;

    const presetsHtml = GymApp.TIMER_PRESETS.map((p) => {
      const active = timerState.running && timerState.durationSec === p.sec ? 'is-active' : '';
      return `<button type="button" class="timer-preset-btn ${active}" data-timer-preset="${p.sec}">${p.label}</button>`;
    }).join('');

    if (timerState.finished) {
      bar.innerHTML = `
        <div class="timer-bar__progress" style="width: 100%;"></div>
        <div class="timer-bar__top">
          <div class="timer-bar__clock-group">
            <span class="timer-bar__time mono">00:00</span>
            <span class="timer-bar__label">DESCANSO COMPLETADO · ${U.escapeHtml(timerState.label)}</span>
          </div>
          <div class="timer-bar__controls">
            <button type="button" class="timer-ctrl-btn" data-timer-action="dismiss">OK</button>
          </div>
        </div>
        <div class="timer-presets">${presetsHtml}</div>
      `;
      return;
    }

    const displayClock = timerState.running ? U.formatClock(remSec) : U.formatClock(timerState.durationSec);
    const labelText = timerState.running
      ? timerState.label || 'Descanso activo'
      : 'Selecciona duración';

    bar.innerHTML = `
      <div class="timer-bar__progress" style="width: ${pct.toFixed(1)}%;"></div>
      <div class="timer-bar__top">
        <div class="timer-bar__clock-group">
          <span class="timer-bar__time mono">${displayClock}</span>
          <span class="timer-bar__label">${U.escapeHtml(labelText)}</span>
        </div>
        <div class="timer-bar__controls">
          ${timerState.running ? `
            <button type="button" class="timer-ctrl-btn" data-timer-adjust="-15">-15s</button>
            <button type="button" class="timer-ctrl-btn" data-timer-adjust="15">+15s</button>
            <button type="button" class="timer-ctrl-btn" data-timer-action="skip">SALTAR</button>
          ` : `
            <button type="button" class="timer-ctrl-btn" data-timer-action="close">CERRAR</button>
          `}
        </div>
      </div>
      <div class="timer-presets">${presetsHtml}</div>
    `;
  }

  GymApp.timer = {
    init() {
      loadTimerState();

      // Unlock Web Audio API on first user gesture (iOS Safari requirement)
      ['pointerdown', 'touchstart', 'click'].forEach((evt) => {
        document.addEventListener(evt, unlockAudio, { passive: true });
      });

      // Recalculate strictly against Date.now() upon screen wake or tab switch
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) syncAndRender();
      });
      window.addEventListener('focus', syncAndRender);
      window.addEventListener('pageshow', syncAndRender);

      // Event delegation inside timer bar
      const bar = document.getElementById('rest-timer-bar');
      if (bar) {
        bar.addEventListener('click', (e) => {
          const presetBtn = e.target.closest('[data-timer-preset]');
          if (presetBtn) {
            const sec = parseInt(presetBtn.dataset.timerPreset, 10);
            this.start(sec, 'Descanso manual');
            return;
          }
          const adjBtn = e.target.closest('[data-timer-adjust]');
          if (adjBtn) {
            this.adjust(parseInt(adjBtn.dataset.timerAdjust, 10));
            return;
          }
          const actionBtn = e.target.closest('[data-timer-action]');
          if (actionBtn) {
            const act = actionBtn.dataset.timerAction;
            if (act === 'skip' || act === 'dismiss' || act === 'close') {
              this.stop(true);
            }
          }
        });
      }

      if (intervalId) clearInterval(intervalId);
      intervalId = window.setInterval(syncAndRender, 200);
      syncAndRender();
    },

    start(seconds, label = 'Descanso') {
      unlockAudio();
      const sec = Math.max(5, parseInt(seconds, 10) || 90);
      timerState = {
        running: true,
        finished: false,
        endTime: Date.now() + sec * 1000,
        durationSec: sec,
        label,
        panelOpen: true
      };
      saveTimerState();
      syncAndRender();
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    adjust(deltaSec) {
      if (!timerState.running || !timerState.endTime) return;
      const newEnd = timerState.endTime + deltaSec * 1000;
      const now = Date.now();
      if (newEnd <= now) {
        timerState.endTime = now;
      } else {
        timerState.endTime = newEnd;
        const newTotal = Math.ceil((newEnd - now) / 1000);
        if (newTotal > timerState.durationSec) {
          timerState.durationSec = newTotal;
        }
      }
      saveTimerState();
      syncAndRender();
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    stop(hidePanel = true) {
      timerState.running = false;
      timerState.finished = false;
      timerState.endTime = null;
      if (hidePanel) timerState.panelOpen = false;
      saveTimerState();
      renderTimerUI();
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    toggleDrawer() {
      unlockAudio();
      if (timerState.finished) {
        this.stop(true);
        return;
      }
      if (timerState.running) {
        // Keep visible; let user jump directly to presets/controls
        timerState.panelOpen = true;
      } else {
        timerState.panelOpen = !timerState.panelOpen;
      }
      saveTimerState();
      renderTimerUI();
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    testSound() {
      unlockAudio();
      playCompletionTone(true);
    },

    getState() {
      return Object.assign({}, timerState, { remainingMs: getRemainingMs() });
    }
  };
})();
