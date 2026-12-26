/* ==========================================================================
   js/views/onboarding.js — Bienvenida en 2 pasos (solo para usuarios nuevos)
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  let step = 1;
  let draftName = '';
  let draftSteps = '8000';

  GymApp.views = GymApp.views || {};
  GymApp.views.onboarding = {
    reset() {
      step = 1;
      draftName = '';
      draftSteps = '8000';
    },

    render(container, state) {
      const U = GymApp.utils;
      if (!draftName && state.userName) draftName = state.userName;
      if (state.stepGoal) draftSteps = String(state.stepGoal);

      if (step === 1) {
        container.innerHTML = `
          <section class="onb-wrap">
            <div class="onb-head">
              <div class="onb-brand">
                <span class="brand-dot" aria-hidden="true"></span>
                <span>AXIS</span>
              </div>
              <span class="pill pill--neutral num">1 / 2</span>
            </div>

            <div class="stack-sm">
              <h1 class="title-lg">Configura tu espacio</h1>
              <p class="label-sm" style="margin:0;">Sin cuentas ni contraseñas. Todo se guarda en tu dispositivo.</p>
            </div>

            <div class="card stack-md">
              <div>
                <label class="label-sm" for="onb-name" style="display:block;margin-bottom:6px;">Tu nombre</label>
                <input
                  id="onb-name"
                  type="text"
                  class="field-input"
                  placeholder="Ej. Alex"
                  autocomplete="given-name"
                  value="${U.escapeHtml(draftName)}"
                />
              </div>

              <div>
                <label class="label-sm" for="onb-steps" style="display:block;margin-bottom:6px;">Meta diaria de pasos (opcional)</label>
                <input
                  id="onb-steps"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  class="field-input num"
                  placeholder="8000"
                  value="${U.escapeHtml(draftSteps)}"
                />
              </div>
            </div>

            <button type="button" class="btn btn--primary btn--full" data-onb-action="next">Continuar</button>

            <div class="onb-import-row">
              <button type="button" class="link-btn" data-onb-action="import-trigger">Importar copia (JSON)</button>
              <input type="file" id="onb-import-file" accept=".json,application/json" hidden />
            </div>
          </section>
        `;
        return;
      }

      container.innerHTML = `
        <section class="onb-wrap">
          <div class="onb-head">
            <button type="button" class="link-btn" data-onb-action="back">← Volver</button>
            <span class="pill pill--neutral num">2 / 2</span>
          </div>

          <div class="stack-sm">
            <h1 class="title-lg">Elige cómo empezar</h1>
            <p class="label-sm" style="margin:0;">Podrás editar días y ejercicios cuando quieras en Ajustes.</p>
          </div>

          <div class="stack-md">
            <button type="button" class="onb-choice onb-choice--accent" data-onb-action="pick-ppl">
              <div class="row-between">
                <strong class="onb-choice__title">Plantilla PPL</strong>
                <span class="pill pill--lime">3 días</span>
              </div>
              <span class="label-sm">Empuje · Tirón · Pierna. Pesos libres, se calibran en tu primera sesión.</span>
            </button>

            <button type="button" class="onb-choice" data-onb-action="pick-scratch">
              <div class="row-between">
                <strong class="onb-choice__title">Crear mi rutina desde cero</strong>
                <span class="pill pill--neutral">Personalizada</span>
              </div>
              <span class="label-sm">Añade tus propios días, ejercicios, series y descansos.</span>
            </button>
          </div>

          <div class="onb-import-row">
            <button type="button" class="link-btn" data-onb-action="import-trigger">Importar copia (JSON)</button>
            <input type="file" id="onb-import-file" accept=".json,application/json" hidden />
          </div>
        </section>
      `;
    },

    bindEvents(container) {
      const U = GymApp.utils;

      container.addEventListener('input', (e) => {
        if (e.target.id === 'onb-name') draftName = e.target.value;
        if (e.target.id === 'onb-steps') draftSteps = e.target.value;
      });

      container.addEventListener('change', (e) => {
        if (e.target.id !== 'onb-import-file') return;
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
        const btn = e.target.closest('[data-onb-action]');
        if (!btn) return;
        const act = btn.dataset.onbAction;

        if (act === 'next') {
          state.userName = draftName.trim();
          const parsedGoal = U.parseIntSafe(draftSteps);
          state.stepGoal = parsedGoal && parsedGoal >= 1000 ? parsedGoal : 8000;
          step = 2;
          GymApp.render();
          return;
        }

        if (act === 'back') {
          step = 1;
          GymApp.render();
          return;
        }

        if (act === 'import-trigger') {
          const fileInp = container.querySelector('#onb-import-file');
          if (fileInp) fileInp.click();
          return;
        }

        if (act === 'pick-ppl') {
          const ppl = GymApp.createPPLTemplate();
          state.userName = draftName.trim();
          const parsedGoal = U.parseIntSafe(draftSteps);
          state.stepGoal = parsedGoal && parsedGoal >= 1000 ? parsedGoal : 8000;
          state.routine = ppl;
          state.onboardingCompleted = true;
          state.ui.activeTab = 'train';
          state.ui.activeDayId = ppl[0].id;
          state.ui.editorDayId = ppl[0].id;
          state.ui.editingRoutine = false;
          step = 1;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (act === 'pick-scratch') {
          const firstDay = {
            id: U.uid('day'),
            dow: 'D1',
            weekdayNum: null,
            shortLabel: 'Día 1',
            title: 'Día 1',
            exercises: []
          };
          state.userName = draftName.trim();
          const parsedGoal = U.parseIntSafe(draftSteps);
          state.stepGoal = parsedGoal && parsedGoal >= 1000 ? parsedGoal : 8000;
          state.routine = [firstDay];
          state.onboardingCompleted = true;
          state.ui.activeTab = 'train';
          state.ui.activeDayId = firstDay.id;
          state.ui.editorDayId = firstDay.id;
          state.ui.editingRoutine = true;
          step = 1;
          GymApp.save();
          GymApp.render();
        }
      });
    }
  };
})();
