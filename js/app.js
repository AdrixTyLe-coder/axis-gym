/* ==========================================================================
   js/app.js — Controlador principal v2 (Onboarding, Editor de Rutina, 4 tabs)
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const TAB_TITLES = {
    train: 'Entrenar',
    daily: 'Diario',
    progress: 'Progreso',
    settings: 'Ajustes',
    routineEditor: 'Editar rutina',
    onboarding: 'AXIS'
  };

  let boundViewKey = null;

  GymApp.state = GymApp.storage.load();

  GymApp.save = function save() {
    GymApp.storage.save(GymApp.state);
  };

  GymApp.replaceState = function replaceState(nextState) {
    GymApp.state = nextState;
    boundViewKey = null;
    if (nextState.onboardingCompleted) {
      GymApp.save();
    }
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
    }, 2400);
  };

  GymApp.copyText = function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(text)
        .then(() => GymApp.toast('Resumen copiado'))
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
      GymApp.toast('Resumen copiado');
    } catch (_) {
      GymApp.toast('No se pudo copiar');
    }
  }

  GymApp.render = function render() {
    const main = document.getElementById('main-content');
    const topBar = document.getElementById('top-bar');
    const bottomNav = document.getElementById('bottom-nav');
    const timerBtn = document.getElementById('btn-toggle-timer-drawer');
    if (!main) return;

    const state = GymApp.state;
    let activeKey;
    if (!state.onboardingCompleted) {
      activeKey = 'onboarding';
    } else if (state.ui && state.ui.editingRoutine) {
      activeKey = 'routineEditor';
    } else {
      activeKey = (state.ui && state.ui.activeTab) || 'train';
    }

    const isOnboarding = activeKey === 'onboarding';
    const isEditor = activeKey === 'routineEditor';

    if (topBar) topBar.hidden = isOnboarding;
    if (bottomNav) bottomNav.hidden = isOnboarding || isEditor;
    if (timerBtn) timerBtn.hidden = isOnboarding || isEditor;

    const sectionLabel = document.getElementById('header-section-label');
    if (sectionLabel) {
      sectionLabel.textContent = TAB_TITLES[activeKey] || 'Entrenar';
    }

    document.querySelectorAll('#bottom-nav .nav-tab').forEach((btn) => {
      const isActive = !isOnboarding && !isEditor && btn.dataset.tab === activeKey;
      btn.classList.toggle('is-active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    if (boundViewKey !== activeKey) {
      const freshMain = main.cloneNode(false);
      main.parentNode.replaceChild(freshMain, main);
      const view = GymApp.views[activeKey];
      if (view && typeof view.bindEvents === 'function') {
        view.bindEvents(freshMain, state);
      }
      boundViewKey = activeKey;
      if (view && typeof view.render === 'function') {
        view.render(freshMain, state);
      }
      window.scrollTo(0, 0);
      return;
    }

    const view = GymApp.views[activeKey];
    if (view && typeof view.render === 'function') {
      view.render(main, state);
    }
  };

  function init() {
    const nav = document.getElementById('bottom-nav');
    if (nav) {
      nav.addEventListener('click', (e) => {
        const btn = e.target.closest('.nav-tab');
        if (!btn) return;
        const tab = btn.dataset.tab;
        if (!tab || !GymApp.views[tab]) return;
        GymApp.state.ui.activeTab = tab;
        GymApp.state.ui.editingRoutine = false;
        GymApp.save();
        GymApp.render();
      });
    }

    const modalRoot = document.getElementById('modal-root');
    if (modalRoot) {
      modalRoot.addEventListener('click', (e) => {
        if (e.target === modalRoot) {
          modalRoot.hidden = true;
          modalRoot.innerHTML = '';
        }
      });
    }

    GymApp.timer.init();
    if (GymApp.wakeLock) GymApp.wakeLock.init();
    GymApp.render();

    if (
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
