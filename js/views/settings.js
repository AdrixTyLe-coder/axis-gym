/* ==========================================================================
   js/views/settings.js — Vista 4: AJUSTES (v2.0 limpio + acceso Editar rutina)
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  GymApp.views = GymApp.views || {};
  GymApp.views.settings = {
    render(container, state) {
      const U = GymApp.utils;
      const dayCount = (state.routine || []).length;

      container.innerHTML = `
        <section class="card stack-sm">
          <label class="label-sm" for="input-user-name">Nombre</label>
          <input
            id="input-user-name"
            type="text"
            class="field-input"
            placeholder="Tu nombre"
            value="${U.escapeHtml(state.userName || '')}"
            autocomplete="given-name"
          />
        </section>

        <section class="card card--compact">
          <button type="button" class="settings-nav-row" data-set-action="open-routine-editor">
            <div>
              <div class="clean-row__title">Editar rutina</div>
              <div class="clean-row__meta num">${dayCount} ${dayCount === 1 ? 'día configurado' : 'días configurados'}</div>
            </div>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M9 18l6-6-6-6"></path>
            </svg>
          </button>
        </section>

        <section class="card">
          <div class="clean-row">
            <span class="clean-row__title">Auto-descanso al completar serie</span>
            <button
              type="button"
              class="switch ${state.prefs.autoStartRest ? 'is-on' : ''}"
              data-set-action="toggle-pref"
              data-pref="autoStartRest"
              role="switch"
              aria-checked="${state.prefs.autoStartRest ? 'true' : 'false'}"
              aria-label="Auto-descanso al completar serie"
            >
              <span class="switch__thumb"></span>
            </button>
          </div>

          <div class="clean-row">
            <span class="clean-row__title">Sonido al terminar descanso</span>
            <button
              type="button"
              class="switch ${state.prefs.soundEnabled ? 'is-on' : ''}"
              data-set-action="toggle-pref"
              data-pref="soundEnabled"
              role="switch"
              aria-checked="${state.prefs.soundEnabled ? 'true' : 'false'}"
              aria-label="Sonido al terminar descanso"
            >
              <span class="switch__thumb"></span>
            </button>
          </div>

          <div class="clean-row">
            <span class="clean-row__title">Mantener pantalla encendida</span>
            <button
              type="button"
              class="switch ${state.prefs.keepScreenAwake ? 'is-on' : ''}"
              data-set-action="toggle-pref"
              data-pref="keepScreenAwake"
              role="switch"
              aria-checked="${state.prefs.keepScreenAwake ? 'true' : 'false'}"
              aria-label="Mantener pantalla encendida"
            >
              <span class="switch__thumb"></span>
            </button>
          </div>
        </section>

        <section class="card stack-sm">
          <span class="label-sm" style="margin-bottom:2px;">Datos</span>
          <button type="button" class="btn btn--primary btn--full" data-set-action="export-json">
            Exportar copia (JSON)
          </button>
          <button type="button" class="btn btn--subtle btn--full" data-set-action="import-json-trigger">
            Importar copia (JSON)
          </button>
          <input type="file" id="input-import-json" accept=".json,application/json" hidden />
          <button type="button" class="btn btn--danger btn--full" data-set-action="reset-data">
            Resetear datos
          </button>
        </section>
      `;
    },

    bindEvents(container) {
      container.addEventListener('input', (e) => {
        if (e.target.id === 'input-user-name') {
          GymApp.state.userName = e.target.value;
          GymApp.save();
        }
      });

      container.addEventListener('change', (e) => {
        if (e.target.id !== 'input-import-json') return;
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
          try {
            const restored = GymApp.storage.validateAndParseImport(String(reader.result || ''));
            GymApp.replaceState(restored);
            GymApp.toast('Copia importada');
          } catch (err) {
            GymApp.toast(err.message || 'Archivo JSON inválido');
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });

      container.addEventListener('click', (e) => {
        const state = GymApp.state;
        const btn = e.target.closest('[data-set-action]');
        if (!btn) return;
        const action = btn.dataset.setAction;

        if (action === 'open-routine-editor') {
          state.ui.editingRoutine = true;
          state.ui.editorDayId = state.ui.activeDayId || (state.routine[0] && state.routine[0].id) || null;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'toggle-pref') {
          const pref = btn.dataset.pref;
          state.prefs[pref] = !state.prefs[pref];
          GymApp.save();
          if (pref === 'keepScreenAwake' && GymApp.wakeLock) {
            GymApp.wakeLock.sync();
          }
          GymApp.render();
          return;
        }

        if (action === 'export-json') {
          GymApp.storage.exportJson(state);
          GymApp.toast('Copia exportada');
          return;
        }

        if (action === 'import-json-trigger') {
          const fileInput = container.querySelector('#input-import-json');
          if (fileInput) fileInput.click();
          return;
        }

        if (action === 'reset-data') {
          if (!btn.dataset.confirmed) {
            btn.dataset.confirmed = '1';
            btn.textContent = 'Pulsa de nuevo para confirmar';
            return;
          }
          const fresh = GymApp.storage.resetAll();
          if (GymApp.views.onboarding && GymApp.views.onboarding.reset) {
            GymApp.views.onboarding.reset();
          }
          GymApp.replaceState(fresh);
          GymApp.timer.stop(true);
          if (GymApp.wakeLock) GymApp.wakeLock.sync();
          GymApp.toast('Datos restablecidos');
        }
      });
    }
  };
})();
