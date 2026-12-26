/* ==========================================================================
   js/timer.js — Temporizador circular fiable para iOS con modo Overtime
   - Escudo anti click-through (evita que cerrar el modal toque la barra inferior).
   - Audio fiable iOS: doble pitido .wav en base64 vía <audio playsinline>
     pre-cargado + respaldo Web Audio API, desbloqueado en el primer toque.
   - Modo Overtime ("TIEMPO EXCEDIDO"): al llegar a 00:00 no se cierra, suma en
     positivo (+00:01...) con Date.now() - endTime en naranja (<=30s) y rojo (>30s).
   - Enlace opcional iOS Timer (shortcuts://run-shortcut?name=AxisTimer...).
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const TIMER_STORAGE_KEY = 'axis_gym_timer_v3';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 96; // r=96 -> 603.1858

  function isIOSDevice() {
    if (typeof navigator === 'undefined') return false;
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  }

  let audioCtx = null;
  let audioEl = null;
  let audioUnlocked = false;
  let intervalId = null;
  let suppressClicksUntil = 0;

  let timerState = {
    running: false,
    paused: false,
    overtime: false,
    endTime: null,
    pausedRemainingMs: null,
    durationSec: 90,
    label: 'Descanso',
    overlayOpen: false,
    soundPlayed: false
  };

  /**
   * Genera un WAV PCM 16-bit mono (16 kHz) de doble pitido limpio en base64
   * para reproducirlo en <audio playsinline> sin dependencias ni peticiones de red.
   */
  function buildDoubleBeepWavDataUri() {
    const sampleRate = 16000;
    const totalSec = 0.46;
    const numSamples = Math.floor(sampleRate * totalSec);
    const dataSize = numSamples * 2;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    function writeStr(offset, str) {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    }

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM
    view.setUint16(20, 1, true); // Linear PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    // Doble pitido limpio: 880 Hz (0..0.12s) + silencio + 1318.5 Hz (0.19..0.41s)
    const tones = [
      { start: 0.0, end: 0.12, freq: 880, amp: 0.55 },
      { start: 0.19, end: 0.41, freq: 1318.5, amp: 0.62 }
    ];

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (let k = 0; k < tones.length; k++) {
        const tn = tones[k];
        if (t >= tn.start && t <= tn.end) {
          const local = t - tn.start;
          const dur = tn.end - tn.start;
          const fade = Math.min(1, local / 0.008, (dur - local) / 0.015);
          // Senoidal + leve 2º armónico para máxima claridad en altavoz de móvil
          const wave = Math.sin(2 * Math.PI * tn.freq * local) * 0.85 +
                       Math.sin(2 * Math.PI * tn.freq * 2 * local) * 0.15;
          sample = wave * tn.amp * Math.max(0, fade);
          break;
        }
      }
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }

    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return 'data:audio/wav;base64,' + window.btoa(binary);
  }

  function initAudioElement() {
    audioEl = document.getElementById('axis-timer-audio');
    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.id = 'axis-timer-audio';
      audioEl.setAttribute('playsinline', '');
      audioEl.setAttribute('webkit-playsinline', '');
      audioEl.preload = 'auto';
      document.body.appendChild(audioEl);
    }
    if (!audioEl.src) {
      try {
        audioEl.src = buildDoubleBeepWavDataUri();
        audioEl.load();
      } catch (_) {}
    }
  }

  function getAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    return audioCtx;
  }

  /**
   * Desbloquea tanto <audio playsinline> (play mudo + pause) como AudioContext
   * en el primer gesto real del usuario (check de serie o botón de descanso).
   */
  function unlockAudio() {
    // 1. Web Audio API resume
    const ctx = getAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') ctx.resume();
        if (!audioUnlocked) {
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        }
      } catch (_) {}
    }

    // 2. HTML5 <audio playsinline> silent unlock para Safari iOS / PWA
    if (!audioUnlocked && audioEl) {
      try {
        audioEl.muted = true;
        audioEl.volume = 0;
        const p = audioEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            audioEl.pause();
            audioEl.currentTime = 0;
            audioEl.muted = false;
            audioEl.volume = 1;
            audioUnlocked = true;
          }).catch(() => {
            audioEl.muted = false;
            audioEl.volume = 1;
          });
        } else {
          audioEl.pause();
          audioEl.currentTime = 0;
          audioEl.muted = false;
          audioEl.volume = 1;
          audioUnlocked = true;
        }
      } catch (_) {}
    }
  }

  function playWebAudioFallback() {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      const notes = [
        { freq: 880, start: 0, dur: 0.12 },
        { freq: 1318.5, start: 0.19, dur: 0.22 }
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.0001, now + n.start);
        gain.gain.exponentialRampToValueAtTime(0.32, now + n.start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      });
    } catch (_) {}
  }

  function playCompletionSound() {
    const soundEnabled =
      !GymApp.state || !GymApp.state.prefs || GymApp.state.prefs.soundEnabled !== false;
    if (!soundEnabled) return;

    if (audioEl && audioEl.src) {
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
        audioEl.muted = false;
        audioEl.volume = 1;
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => playWebAudioFallback());
        }
      } catch (_) {
        playWebAudioFallback();
      }
    } else {
      playWebAudioFallback();
    }

    // En Android / dispositivos con vibración nativa, dispara patrón táctil al llegar a 00:00
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([200, 100, 200]);
      } catch (_) {}
    }
  }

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

  function armGhostClickShield() {
    // Evita que el click sintético de iOS Safari tras pointerup traspase a la barra inferior (Progreso/Diario)
    suppressClicksUntil = Date.now() + 480;
  }

  function blurActiveInput() {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')
    ) {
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
    if (timerState.overtime) {
      return 0;
    }
    return (timerState.durationSec || 90) * 1000;
  }

  function getOvertimeSec() {
    if (!timerState.overtime || !timerState.endTime) return 0;
    return Math.max(0, Math.floor((Date.now() - timerState.endTime) / 1000));
  }

  function syncAndUpdate(fromVisibilityReturn = false) {
    const now = Date.now();
    if (timerState.running && timerState.endTime && now >= timerState.endTime) {
      timerState.running = false;
      timerState.paused = false;
      timerState.overtime = true;
      // No se cierra automáticamente: entra en modo Overtime visible y suena
      timerState.overlayOpen = true;
      if (!timerState.soundPlayed) {
        timerState.soundPlayed = true;
        saveTimerState();
        playCompletionSound();
      } else {
        saveTimerState();
      }
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    } else if (fromVisibilityReturn && timerState.overtime && !timerState.soundPlayed) {
      timerState.soundPlayed = true;
      timerState.overlayOpen = true;
      saveTimerState();
      playCompletionSound();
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
    const iosBtn = document.getElementById('timer-ios-btn');
    const headerBtn = document.getElementById('btn-toggle-timer-drawer');
    const headerBadge = document.getElementById('header-timer-badge');
    const miniPill = document.getElementById('timer-mini-pill');
    const miniTime = document.getElementById('timer-mini-time');
    const miniLabel = document.getElementById('timer-mini-label');

    if (!overlay || !ringEl || !clockEl) return;

    const remMs = getRemainingMs();
    const remSec = Math.ceil(remMs / 1000);
    const totalMs = Math.max(1000, (timerState.durationSec || 90) * 1000);
    const overSec = getOvertimeSec();
    const isWarnOvertime = timerState.overtime && overSec <= 30;
    const isCritOvertime = timerState.overtime && overSec > 30;

    const displayClock = timerState.overtime ? `+${U.formatClock(overSec)}` : U.formatClock(remSec);

    // Top bar DESC pill
    if (headerBtn && headerBadge) {
      headerBtn.classList.toggle('is-running', timerState.running || timerState.paused);
      headerBtn.classList.toggle('is-overtime-warn', isWarnOvertime);
      headerBtn.classList.toggle('is-overtime-crit', isCritOvertime);
      if (timerState.running || timerState.paused || timerState.overtime) {
        headerBadge.textContent = displayClock;
      } else {
        headerBadge.textContent = 'DESC';
      }
    }

    // Floating minimized pill
    const showMini =
      !timerState.overlayOpen && (timerState.running || timerState.paused || timerState.overtime);
    if (miniPill) {
      miniPill.hidden = !showMini;
      miniPill.classList.toggle('is-overtime-warn', isWarnOvertime);
      miniPill.classList.toggle('is-overtime-crit', isCritOvertime);
      if (miniTime) miniTime.textContent = displayClock;
      if (miniLabel) {
        miniLabel.textContent = timerState.overtime ? 'Tiempo excedido' : timerState.label || 'Descanso';
      }
    }
    if (shell) {
      shell.classList.toggle('has-mini-timer', showMini);
    }

    // Circular overlay visibility
    overlay.hidden = !timerState.overlayOpen;
    if (!timerState.overlayOpen) return;

    if (sheet) {
      sheet.classList.toggle('is-overtime-warn', isWarnOvertime);
      sheet.classList.toggle('is-overtime-crit', isCritOvertime);
    }
    if (titleEl) titleEl.textContent = timerState.label || 'Descanso';
    clockEl.textContent = displayClock;

    if (statusEl) {
      if (timerState.overtime) statusEl.textContent = 'TIEMPO EXCEDIDO';
      else if (timerState.running) statusEl.textContent = 'En marcha';
      else if (timerState.paused) statusEl.textContent = 'En pausa';
      else statusEl.textContent = 'Listo para iniciar';
    }

    // SVG circular progress ring
    let ratio = 1;
    if (timerState.overtime) {
      ratio = 1;
    } else if (timerState.running || timerState.paused) {
      ratio = Math.max(0, Math.min(1, remMs / totalMs));
    }
    ringEl.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(2);
    ringEl.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2);

    if (iconPlay && iconPause) {
      iconPlay.hidden = timerState.running;
      iconPause.hidden = !timerState.running;
    }

    if (closeBtn) {
      if (timerState.overtime) closeBtn.textContent = 'Listo';
      else if (timerState.running || timerState.paused) closeBtn.textContent = 'Detener y cerrar';
      else closeBtn.textContent = 'Cerrar';
    }

    // Mostrar botón iOS Timer ÚNICAMENTE en dispositivos iOS
    const footerRow = document.getElementById('timer-footer-row');
    if (iosBtn) {
      const showIos = isIOSDevice();
      iosBtn.hidden = !showIos;
      if (footerRow) footerRow.classList.toggle('is-single', !showIos);
      if (showIos) {
        const shortcutSec =
          timerState.running || timerState.paused
            ? Math.max(1, remSec)
            : Math.max(1, timerState.durationSec || 90);
        iosBtn.href = `shortcuts://run-shortcut?name=AxisTimer&input=text&text=${shortcutSec}`;
      }
    }

    const presetsWrap = document.getElementById('timer-presets');
    if (presetsWrap) {
      presetsWrap.querySelectorAll('[data-timer-preset]').forEach((b) => {
        const sec = parseInt(b.dataset.timerPreset, 10);
        b.classList.toggle('is-active', sec === timerState.durationSec);
      });
    }
  }

  function bindFirstTap(el, handler) {
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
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
    unlockAudio,

    init() {
      initAudioElement();
      loadTimerState();

      // Escudo global en fase de captura: bloquea cualquier ghost click sobre la barra inferior tras cerrar el timer
      document.addEventListener(
        'click',
        (e) => {
          if (Date.now() < suppressClicksUntil) {
            const insideOverlay = e.target.closest && e.target.closest('#rest-timer-overlay');
            if (!insideOverlay) {
              e.preventDefault();
              e.stopImmediatePropagation();
            }
          }
        },
        true
      );

      ['pointerdown', 'touchstart'].forEach((evt) => {
        document.addEventListener(evt, unlockAudio, { passive: true });
      });

      // Al volver desde otra app (ej. TikTok), recalcula al instante y dispara sonido + overtime real
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) syncAndUpdate(true);
      });
      window.addEventListener('focus', () => syncAndUpdate(true));
      window.addEventListener('pageshow', () => syncAndUpdate(true));

      const headerBtn = document.getElementById('btn-toggle-timer-drawer');
      bindFirstTap(headerBtn, () => {
        this.toggleOverlay();
      });

      const miniPill = document.getElementById('timer-mini-pill');
      bindFirstTap(miniPill, () => {
        this.openOverlay();
      });

      const overlay = document.getElementById('rest-timer-overlay');
      if (overlay) {
        // Evita que cualquier click/touchend del overlay burbujee hacia capas inferiores
        overlay.addEventListener('click', (e) => {
          if (e.target.closest('#timer-ios-btn')) return; // Permitir lanzamiento nativo shortcuts://
          e.stopPropagation();
        });

        overlay.addEventListener('pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;

          // Dejar pasar el enlace nativo iOS Timer sin preventDefault
          if (e.target.closest('#timer-ios-btn')) {
            e.stopPropagation();
            return;
          }

          e.stopPropagation();

          if (e.target === overlay) {
            e.preventDefault();
            armGhostClickShield();
            this.minimize();
            return;
          }

          const presetBtn = e.target.closest('[data-timer-preset]');
          if (presetBtn) {
            e.preventDefault();
            unlockAudio();
            const sec = parseInt(presetBtn.dataset.timerPreset, 10);
            this.start(sec, 'Descanso', true);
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
            if (act === 'toggle-play') {
              this.togglePlayPause();
            } else if (act === 'minimize') {
              armGhostClickShield();
              this.minimize();
            } else if (act === 'close') {
              armGhostClickShield();
              this.stop(true);
            }
          }
        });
      }

      if (intervalId) clearInterval(intervalId);
      intervalId = window.setInterval(() => syncAndUpdate(false), 150);
      syncAndUpdate(false);
    },

    start(seconds, label = 'Descanso', openOverlay = true) {
      unlockAudio();
      const sec = Math.max(5, parseInt(seconds, 10) || 90);
      timerState = {
        running: true,
        paused: false,
        overtime: false,
        endTime: Date.now() + sec * 1000,
        pausedRemainingMs: null,
        durationSec: sec,
        label,
        overlayOpen: Boolean(openOverlay),
        soundPlayed: false
      };
      saveTimerState();
      syncAndUpdate(false);
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    togglePlayPause() {
      if (timerState.running) {
        const rem = Math.max(1000, getRemainingMs());
        timerState.running = false;
        timerState.paused = true;
        timerState.overtime = false;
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
        timerState.overtime = false;
        timerState.endTime = Date.now() + timerState.pausedRemainingMs;
        timerState.pausedRemainingMs = null;
        timerState.soundPlayed = false;
        saveTimerState();
        syncAndUpdate(false);
        if (GymApp.wakeLock) GymApp.wakeLock.sync();
        return;
      }

      // Idle o overtime -> arranca de nuevo la duración configurada
      this.start(timerState.durationSec || 90, timerState.label || 'Descanso', true);
    },

    adjust(deltaSec) {
      if (timerState.overtime) {
        if (deltaSec > 0) {
          this.start(deltaSec, timerState.label || 'Descanso', true);
        }
        return;
      }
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
      }
      saveTimerState();
      syncAndUpdate(false);
    },

    minimize() {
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
        armGhostClickShield();
        this.minimize();
      } else {
        this.openOverlay();
      }
    },

    stop(closeOverlay = true) {
      timerState.running = false;
      timerState.paused = false;
      timerState.overtime = false;
      timerState.endTime = null;
      timerState.pausedRemainingMs = null;
      timerState.soundPlayed = false;
      if (closeOverlay) timerState.overlayOpen = false;
      saveTimerState();
      updateTimerDOM();
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    },

    getState() {
      return Object.assign({}, timerState, {
        remainingMs: getRemainingMs(),
        overtimeSec: getOvertimeSec()
      });
    }
  };
})();
