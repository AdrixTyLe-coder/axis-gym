/* ==========================================================================
   js/wakelock.js — Screen Wake Lock API para evitar bloqueos en mitad del entreno
   Compatible con iOS Safari 16.4+ (re-adquiere automáticamente en visibilitychange).
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  let sentinel = null;

  function isSupported() {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator && typeof navigator.wakeLock.request === 'function';
  }

  function shouldStayAwake() {
    const state = GymApp.state;
    if (!state || !state.prefs || !state.prefs.keepScreenAwake) return false;
    const anyDraftActive = Object.values(state.drafts || {}).some((d) => d && d.active);
    const tState = GymApp.timer && GymApp.timer.getState ? GymApp.timer.getState() : null;
    const timerRunning = Boolean(tState && (tState.running || tState.overtime));
    return Boolean(anyDraftActive || timerRunning);
  }

  async function requestLock() {
    if (!isSupported() || sentinel || document.hidden) return;
    try {
      sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        sentinel = null;
        updateIndicator();
      });
      updateIndicator();
    } catch (_) {
      sentinel = null;
      updateIndicator();
    }
  }

  async function releaseLock() {
    if (!sentinel) return;
    try {
      await sentinel.release();
    } catch (_) {}
    sentinel = null;
    updateIndicator();
  }

  function updateIndicator() {
    const badge = document.getElementById('header-wakelock-dot');
    if (!badge) return;
    badge.hidden = !sentinel;
  }

  GymApp.wakeLock = {
    isSupported,
    isActive() {
      return Boolean(sentinel);
    },

    init() {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && shouldStayAwake()) {
          requestLock();
        }
      });
      this.sync();
    },

    sync() {
      if (shouldStayAwake()) {
        requestLock();
      } else {
        releaseLock();
      }
    }
  };
})();
