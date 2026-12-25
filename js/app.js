/* ==========================================================================
   js/app.js — Controlador principal, navegación 4 pestañas y registro SW
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const TAB_TITLES = {
    train: 'ENTRENAR',
    daily: 'DIARIO',
    progress: 'PROGRESO',
    settings: 'AJUSTES'
  };

  let boundTab = null;

  GymApp.state = GymApp.storage.load();

  GymApp.save = function save() {
    GymApp.storage.save(GymApp.state);
  };

  GymApp.replaceState = function replaceState(nextState) {
    GymApp.state = nextState;
    boundTab = null;
    GymApp.save();
    GymApp.render();
  };

  GymApp.toast = function toast(msg) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const item = document.createElement('div');
    item.className = 'toast';
    item.textContent = msg;
    root.innerHTML = '';
    root.appendChild(item);
    window.setTimeout(() => {
      if (item.parentNode === root) root.removeChild(item);
    }, 2600);
  };

  GymApp.copyText = function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(text)
        .then(() => GymApp.toast('Resumen copiado al portapapeles'))
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  };

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      GymApp.toast('Resumen copiado al portapapeles');
    } catch (_) {
      GymApp.toast('No se pudo copiar al portapapeles');
    }
  }

  GymApp.render = function render() {
    const main = document.getElementById('main-content');
    const tab = GymApp.state.ui.activeTab || 'train';
    if (!main) return;

    // Header label
    const sectionLabel = document.getElementById('header-section-label');
    if (sectionLabel) {
      sectionLabel.textContent = TAB_TITLES[tab] || 'ENTRENAR';
    }

    // Active tab highlight & subtle backup reminder dot on AJUSTES
    const telemetry = GymApp.storage.getTelemetry(GymApp.state);
    document.querySelectorAll('#bottom-nav .nav-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', isActive);
      if (btn.dataset.tab === 'settings') {
        btn.classList.toggle('has-alert', Boolean(telemetry.backupDue));
      }
      if (isActive) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    // Re-create clean container node when switching tabs so view listeners never duplicate
    if (boundTab !== tab) {
      const freshMain = main.cloneNode(false);
      main.parentNode.replaceChild(freshMain, main);
      const view = GymApp.views[tab];
      if (view && typeof view.bindEvents === 'function') {
        view.bindEvents(freshMain, GymApp.state);
      }
      boundTab = tab;
      if (view && typeof view.render === 'function') {
        view.render(freshMain, GymApp.state);
      }
      window.scrollTo(0, 0);
      return;
    }

    const view = GymApp.views[tab];
    if (view && typeof view.render === 'function') {
      view.render(main, GymApp.state);
    }
  };

  function init() {
    // Bottom 4-tab navigation
    const nav = document.getElementById('bottom-nav');
    if (nav) {
      nav.addEventListener('click', (e) => {
        const btn = e.target.closest('.nav-tab');
        if (!btn) return;
        const tab = btn.dataset.tab;
        if (!tab || !GymApp.views[tab]) return;
        GymApp.state.ui.activeTab = tab;
        GymApp.save();
        GymApp.render();
      });
    }

    // Header quick timer toggle
    const timerToggleBtn = document.getElementById('btn-toggle-timer-drawer');
    if (timerToggleBtn) {
      timerToggleBtn.addEventListener('click', () => {
        GymApp.timer.toggleDrawer();
      });
    }

    // Close modal on backdrop click
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot) {
      modalRoot.addEventListener('click', (e) => {
        if (e.target === modalRoot) {
          modalRoot.hidden = true;
          modalRoot.innerHTML = '';
        }
      });
    }

    // Initialize iOS lock-proof timer, Wake Lock & first render
    GymApp.timer.init();
    if (GymApp.wakeLock) GymApp.wakeLock.init();
    GymApp.render();

    // Register offline Service Worker cleanly on http/https
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
