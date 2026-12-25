/* ==========================================================================
   js/views/settings.js — Vista 4: AJUSTES
   Preferencias (auto-descanso, sonido, auto-relleno, auto-colapsar, Wake Lock),
   editor de rutina con saltos reales de rack/mancuerna y notas de ajuste,
   aviso discreto de respaldo, Exportar/Importar JSON y reset protegido.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  let showAddForm = false;

  GymApp.views = GymApp.views || {};
  GymApp.views.settings = {
    render(container, state) {
      const U = GymApp.utils;
      const telemetry = GymApp.storage.getTelemetry(state);
      const selectedDayId = state.ui.settingsDayId || state.routine[0].id;
      const dayDef = state.routine.find((d) => d.id === selectedDayId) || state.routine[0];
      const P = GymApp.PROFILE;
      const wakeLockSupported = GymApp.wakeLock && GymApp.wakeLock.isSupported();

      const backupStatusText = telemetry.lastBackupAt
        ? telemetry.daysSinceBackup === 0
          ? 'Backup al día (hoy)'
          : `Último backup hace ${telemetry.daysSinceBackup} ${telemetry.daysSinceBackup === 1 ? 'día' : 'días'}`
        : telemetry.sessionsCount > 0
          ? 'Sin copia de seguridad exportada todavía'
          : 'Sin sesiones pendientes de respaldo';

      const dayTabsHtml = state.routine
        .map(
          (d) => `
          <button type="button" class="day-pill ${d.id === dayDef.id ? 'is-active' : ''}" data-set-action="pick-day" data-day-id="${d.id}">
            <span class="day-pill__dow">${U.escapeHtml(d.dow)}</span>
            <span class="day-pill__name">${U.escapeHtml(d.shortLabel)}</span>
          </button>
        `
        )
        .join('');

      const exercisesEditorHtml = dayDef.exercises
        .map((ex, idx) => {
          if (ex.type === 'activity') {
            return `
              <div class="editor-ex-item" data-editor-ex="${ex.id}">
                <div class="row-between">
                  <span class="kicker">${String(idx + 1).padStart(2, '0')} · ACTIVIDAD (${U.escapeHtml(ex.activityType)})</span>
                  <button type="button" class="btn btn--danger btn--sm mono" data-set-action="delete-ex" data-ex-id="${ex.id}">BORRAR</button>
                </div>
                <div>
                  <label class="field-label" for="ed-name-${ex.id}">Nombre</label>
                  <input id="ed-name-${ex.id}" type="text" class="field-input" data-edit-field="name" data-ex-id="${ex.id}" value="${U.escapeHtml(ex.name)}" />
                </div>
                <div class="editor-grid-2">
                  <div>
                    <label class="field-label" for="ed-ref-${ex.id}">Referencia</label>
                    <input id="ed-ref-${ex.id}" type="text" class="field-input mono" data-edit-field="targetLabel" data-ex-id="${ex.id}" value="${U.escapeHtml(ex.targetLabel || '')}" />
                  </div>
                  <div>
                    <label class="field-label" for="ed-min-${ex.id}">Min por defecto</label>
                    <input id="ed-min-${ex.id}" type="text" inputmode="numeric" class="field-input mono" data-edit-field="defaultMinutes" data-ex-id="${ex.id}" value="${ex.defaultMinutes || ''}" />
                  </div>
                </div>
              </div>
            `;
          }

          return `
            <div class="editor-ex-item" data-editor-ex="${ex.id}">
              <div class="row-between">
                <span class="kicker">${String(idx + 1).padStart(2, '0')} · ${ex.type === 'time' ? 'TIEMPO' : 'FUERZA'}${ex.exerciseKey ? ' · VINCULADO MIÉ↔SÁB' : ''}</span>
                <div style="display:flex;gap:4px;">
                  ${idx > 0 ? `<button type="button" class="btn btn--ghost btn--sm mono" data-set-action="move-ex" data-ex-id="${ex.id}" data-dir="-1" aria-label="Subir ejercicio">↑</button>` : ''}
                  ${idx < dayDef.exercises.length - 1 ? `<button type="button" class="btn btn--ghost btn--sm mono" data-set-action="move-ex" data-ex-id="${ex.id}" data-dir="1" aria-label="Bajar ejercicio">↓</button>` : ''}
                  <button type="button" class="btn btn--danger btn--sm mono" data-set-action="delete-ex" data-ex-id="${ex.id}">BORRAR</button>
                </div>
              </div>

              <div>
                <label class="field-label" for="ed-name-${ex.id}">Nombre del ejercicio</label>
                <input id="ed-name-${ex.id}" type="text" class="field-input" data-edit-field="name" data-ex-id="${ex.id}" value="${U.escapeHtml(ex.name)}" />
              </div>

              <div class="editor-grid-3">
                <div>
                  <label class="field-label" for="ed-sets-${ex.id}">Series</label>
                  <input id="ed-sets-${ex.id}" type="text" inputmode="numeric" class="field-input mono" data-edit-field="sets" data-ex-id="${ex.id}" value="${ex.sets}" />
                </div>
                <div>
                  <label class="field-label" for="ed-min-${ex.id}">${ex.type === 'time' ? 'Mín (s)' : 'Rep mín'}</label>
                  <input id="ed-min-${ex.id}" type="text" inputmode="numeric" class="field-input mono" data-edit-field="repMin" data-ex-id="${ex.id}" value="${ex.repMin}" />
                </div>
                <div>
                  <label class="field-label" for="ed-max-${ex.id}">${ex.type === 'time' ? 'Máx (s)' : 'Rep máx'}</label>
                  <input id="ed-max-${ex.id}" type="text" inputmode="numeric" class="field-input mono" data-edit-field="repMax" data-ex-id="${ex.id}" value="${ex.repMax}" />
                </div>
              </div>

              <div class="editor-grid-3">
                <div>
                  <label class="field-label" for="ed-rest-${ex.id}">Descanso (s)</label>
                  <input id="ed-rest-${ex.id}" type="text" inputmode="numeric" class="field-input mono" data-edit-field="restSec" data-ex-id="${ex.id}" value="${ex.restSec}" />
                </div>
                ${ex.type !== 'time' ? `
                  <div>
                    <label class="field-label" for="ed-w-${ex.id}">Peso obj (${U.escapeHtml(ex.unit || 'kg')})</label>
                    <input id="ed-w-${ex.id}" type="text" inputmode="decimal" class="field-input mono" data-edit-field="targetWeight" data-ex-id="${ex.id}" placeholder="Pendiente" value="${ex.targetWeight !== null && ex.targetWeight !== undefined ? U.escapeHtml(U.formatInputWeight(ex.targetWeight)) : ''}" />
                  </div>
                  <div>
                    <label class="field-label" for="ed-inc-${ex.id}">Subida (+)</label>
                    <input id="ed-inc-${ex.id}" type="text" inputmode="decimal" class="field-input mono" data-edit-field="incrementKg" data-ex-id="${ex.id}" value="${U.escapeHtml(U.formatInputWeight(ex.incrementKg || 2.5))}" />
                  </div>
                ` : `
                  <div style="grid-column:span 2;">
                    <label class="field-label" for="ed-note-${ex.id}">Nota técnica</label>
                    <input id="ed-note-${ex.id}" type="text" class="field-input" data-edit-field="note" data-ex-id="${ex.id}" value="${U.escapeHtml(ex.note || '')}" />
                  </div>
                `}
              </div>

              ${ex.type !== 'time' ? `
                <div>
                  <label class="field-label" for="ed-steps-${ex.id}">Saltos reales de rack / polea (opcional, separados por ";")</label>
                  <input id="ed-steps-${ex.id}" type="text" class="field-input mono" data-edit-field="weightSteps" data-ex-id="${ex.id}" placeholder="Ej. 5; 7,5; 9; 11,5; 14" value="${U.escapeHtml(U.formatWeightSteps(ex.weightSteps))}" />
                </div>
                <div>
                  <label class="field-label" for="ed-setup-${ex.id}">Ajuste fijo de máquina / variante</label>
                  <input id="ed-setup-${ex.id}" type="text" class="field-input" data-edit-field="setupNote" data-ex-id="${ex.id}" placeholder="Ej. Asiento pos. 4 · Hack / Polea altura 6" value="${U.escapeHtml(ex.setupNote || '')}" />
                </div>
                <div>
                  <label class="field-label" for="ed-note-${ex.id}">Nota de rutina</label>
                  <input id="ed-note-${ex.id}" type="text" class="field-input" data-edit-field="note" data-ex-id="${ex.id}" placeholder="Ej. 32 kg fijos si no llegas a 8 reps" value="${U.escapeHtml(ex.note || '')}" />
                </div>
              ` : ''}
            </div>
          `;
        })
        .join('');

      container.innerHTML = `
        <!-- Profile Technical Summary -->
        <section class="card stack-sm">
          <div class="kicker">PERFIL DE ENTRENAMIENTO</div>
          <div class="mono" style="font-size:13px;color:var(--text-primary);">
            ${U.escapeHtml(P.sex)} · ${P.age} años · ${U.formatNum(P.heightCm / 100, 2)} m · ~${P.weightKg} kg
          </div>
          <div style="font-size:12px;color:var(--text-secondary);">
            Objetivo: ${U.escapeHtml(P.goal)} · Series rectas estrictas · Motor determinista 0% IA
          </div>
        </section>

        <!-- Preferences -->
        <section class="card">
          <div class="kicker" style="margin-bottom:6px;">PREFERENCIAS DE SESIÓN</div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Auto-descanso al completar serie</span>
              <span class="habit-row__sub">Arranca el temporizador del ejercicio al pulsar check</span>
            </div>
            <button type="button" class="toggle-box ${state.prefs.autoStartRest ? 'is-on' : ''}" data-set-action="toggle-pref" data-pref="autoStartRest">
              ${state.prefs.autoStartRest ? 'ON' : 'OFF'}
            </button>
          </div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Auto-colapsar ejercicios terminados</span>
              <span class="habit-row__sub">Contrae la tarjeta al completar todas sus series y baja al siguiente</span>
            </div>
            <button type="button" class="toggle-box ${state.prefs.autoCollapseDone ? 'is-on' : ''}" data-set-action="toggle-pref" data-pref="autoCollapseDone">
              ${state.prefs.autoCollapseDone ? 'ON' : 'OFF'}
            </button>
          </div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Mantener pantalla activa (Wake Lock)</span>
              <span class="habit-row__sub">${wakeLockSupported ? 'Evita bloqueo automático durante sesión o descanso' : 'No soportado por este navegador (iOS 16.4+ requerido)'}</span>
            </div>
            <button type="button" class="toggle-box ${state.prefs.keepScreenAwake ? 'is-on' : ''}" data-set-action="toggle-pref" data-pref="keepScreenAwake">
              ${state.prefs.keepScreenAwake ? 'ON' : 'OFF'}
            </button>
          </div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Aviso sonoro (Web Audio API)</span>
              <span class="habit-row__sub">Tono limpio al finalizar el descanso</span>
            </div>
            <button type="button" class="toggle-box ${state.prefs.soundEnabled ? 'is-on' : ''}" data-set-action="toggle-pref" data-pref="soundEnabled">
              ${state.prefs.soundEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Auto-rellenar peso desde Serie 1</span>
              <span class="habit-row__sub">Rellena series vacías al salir del input (siempre disponible en 1 toque)</span>
            </div>
            <button type="button" class="toggle-box ${state.prefs.autoFillEmptySets ? 'is-on' : ''}" data-set-action="toggle-pref" data-pref="autoFillEmptySets">
              ${state.prefs.autoFillEmptySets ? 'ON' : 'OFF'}
            </button>
          </div>

          <div style="padding-top:10px;">
            <button type="button" class="btn btn--outline btn--sm btn--full mono" data-set-action="test-sound">
              PROBAR SONIDO DEL TEMPORIZADOR
            </button>
          </div>
        </section>

        <!-- Routine & Target Weight Editor -->
        <section class="card stack-md">
          <div class="row-between">
            <span class="kicker">EDITOR DE RUTINA Y SALTOS DE RACK</span>
            <button type="button" class="btn btn--outline btn--sm mono" data-set-action="toggle-add-form">
              ${showAddForm ? 'CERRAR' : '+ AÑADIR'}
            </button>
          </div>

          <div class="day-strip">${dayTabsHtml}</div>

          ${showAddForm ? `
            <form id="form-add-ex" class="editor-ex-item" style="border-color:var(--accent-border);">
              <div class="kicker text-accent">NUEVO EJERCICIO EN ${U.escapeHtml(dayDef.dow)} · ${U.escapeHtml(dayDef.shortLabel)}</div>
              <div>
                <label class="field-label" for="new-ex-name">Nombre</label>
                <input id="new-ex-name" type="text" class="field-input" placeholder="Ej. Press militar con mancuernas" required />
              </div>
              <div class="editor-grid-2">
                <div>
                  <label class="field-label" for="new-ex-type">Tipo</label>
                  <select id="new-ex-type" class="field-select">
                    <option value="strength">Fuerza (kg × reps)</option>
                    <option value="time">Tiempo (segundos)</option>
                  </select>
                </div>
                <div>
                  <label class="field-label" for="new-ex-unit">Unidad</label>
                  <select id="new-ex-unit" class="field-select">
                    <option value="kg">kg</option>
                    <option value="kg/lado">kg/lado</option>
                  </select>
                </div>
              </div>
              <div class="editor-grid-3">
                <div>
                  <label class="field-label" for="new-ex-sets">Series</label>
                  <input id="new-ex-sets" type="text" inputmode="numeric" class="field-input mono" value="3" />
                </div>
                <div>
                  <label class="field-label" for="new-ex-min">Mín</label>
                  <input id="new-ex-min" type="text" inputmode="numeric" class="field-input mono" value="8" />
                </div>
                <div>
                  <label class="field-label" for="new-ex-max">Máx</label>
                  <input id="new-ex-max" type="text" inputmode="numeric" class="field-input mono" value="12" />
                </div>
              </div>
              <div class="editor-grid-2">
                <div>
                  <label class="field-label" for="new-ex-rest">Descanso (s)</label>
                  <input id="new-ex-rest" type="text" inputmode="numeric" class="field-input mono" value="90" />
                </div>
                <div>
                  <label class="field-label" for="new-ex-weight">Peso objetivo</label>
                  <input id="new-ex-weight" type="text" inputmode="decimal" class="field-input mono" placeholder="Opcional" />
                </div>
              </div>
              <button type="submit" class="btn btn--primary btn--full">AÑADIR A ${U.escapeHtml(dayDef.shortLabel.toUpperCase())}</button>
            </form>
          ` : ''}

          <div class="stack-sm">
            ${exercisesEditorHtml}
          </div>
        </section>

        <!-- Data & Backup -->
        <section class="card stack-md">
          <div class="row-between">
            <span class="kicker">DATOS Y ALMACENAMIENTO (LOCALSTORAGE)</span>
            ${telemetry.backupDue ? '<span class="badge badge--fatigue">RESPALDO RECOMENDADO</span>' : ''}
          </div>

          <div class="backup-banner ${telemetry.backupDue ? 'backup-banner--warn' : ''}">
            <span class="mono">${U.escapeHtml(backupStatusText)}</span>
            ${telemetry.backupDue ? '<span style="font-size:11.5px;color:var(--text-secondary);">Exporta un backup JSON periódico para proteger tu historial en Safari iOS.</span>' : ''}
          </div>

          <div class="telemetry-grid">
            <div class="kpi-box">
              <span class="kpi-box__label">USO LOCAL</span>
              <span class="kpi-box__value">${telemetry.kbUsed} KB</span>
            </div>
            <div class="kpi-box">
              <span class="kpi-box__label">SESIONES</span>
              <span class="kpi-box__value">${telemetry.sessionsCount}</span>
            </div>
            <div class="kpi-box">
              <span class="kpi-box__label">DÍAS EN DIARIO</span>
              <span class="kpi-box__value">${telemetry.dailyCount}</span>
            </div>
            <div class="kpi-box">
              <span class="kpi-box__label">EJERCICIOS</span>
              <span class="kpi-box__value">${telemetry.exerciseCount}</span>
            </div>
          </div>

          <div class="stack-sm">
            <button type="button" class="btn btn--primary btn--full" data-set-action="export-json">
              EXPORTAR BACKUP (JSON)
            </button>
            <button type="button" class="btn btn--outline btn--full" data-set-action="import-json-trigger">
              IMPORTAR BACKUP (JSON)
            </button>
            <input type="file" id="input-import-json" accept=".json,application/json" hidden />
            <button type="button" class="btn btn--danger btn--full" data-set-action="reset-data">
              RESETEAR DATOS DE FÁBRICA
            </button>
          </div>
        </section>
      `;
    },

    bindEvents(container) {
      const U = GymApp.utils;

      // Live edit of routine fields without losing focus
      container.addEventListener('input', (e) => {
        const state = GymApp.state;
        const inp = e.target.closest('[data-edit-field]');
        if (!inp) return;
        const dayDef = state.routine.find((d) => d.id === state.ui.settingsDayId);
        if (!dayDef) return;
        const ex = dayDef.exercises.find((x) => x.id === inp.dataset.exId);
        if (!ex) return;

        const field = inp.dataset.editField;
        if (field === 'name' || field === 'note' || field === 'targetLabel' || field === 'setupNote') {
          ex[field] = inp.value;
          if (field === 'setupNote' && ex.exerciseKey) {
            state.routine.forEach((d) => {
              (d.exercises || []).forEach((o) => {
                if (o.exerciseKey === ex.exerciseKey) o.setupNote = inp.value;
              });
            });
          }
        } else if (field === 'sets' || field === 'repMin' || field === 'repMax' || field === 'restSec' || field === 'defaultMinutes') {
          const v = U.parseIntSafe(inp.value);
          if (v !== null) ex[field] = Math.max(1, v);
        } else if (field === 'targetWeight') {
          ex.targetWeight = U.parseDecimal(inp.value);
        } else if (field === 'incrementKg') {
          const v = U.parseDecimal(inp.value);
          if (v !== null && v > 0) ex.incrementKg = v;
        } else if (field === 'weightSteps') {
          const parsed = U.parseWeightSteps(inp.value);
          ex.weightSteps = parsed;
          if (ex.exerciseKey) {
            state.routine.forEach((d) => {
              (d.exercises || []).forEach((o) => {
                if (o.exerciseKey === ex.exerciseKey) o.weightSteps = [...parsed];
              });
            });
          }
        }

        if (field === 'sets' && state.drafts[dayDef.id] && !state.drafts[dayDef.id].active) {
          delete state.drafts[dayDef.id].exercises[ex.id];
        }
        GymApp.save();
      });

      container.addEventListener('submit', (e) => {
        const state = GymApp.state;
        if (e.target.id !== 'form-add-ex') return;
        e.preventDefault();
        const dayDef = state.routine.find((d) => d.id === state.ui.settingsDayId);
        if (!dayDef) return;

        const name = (container.querySelector('#new-ex-name').value || '').trim();
        if (!name) return;
        const type = container.querySelector('#new-ex-type').value;
        const unit = type === 'time' ? 's' : container.querySelector('#new-ex-unit').value;
        const sets = Math.max(1, U.parseIntSafe(container.querySelector('#new-ex-sets').value) || 3);
        const repMin = Math.max(1, U.parseIntSafe(container.querySelector('#new-ex-min').value) || 8);
        const repMax = Math.max(repMin, U.parseIntSafe(container.querySelector('#new-ex-max').value) || 12);
        const restSec = Math.max(15, U.parseIntSafe(container.querySelector('#new-ex-rest').value) || 90);
        const targetWeight = type === 'time' ? null : U.parseDecimal(container.querySelector('#new-ex-weight').value);

        dayDef.exercises.push({
          id: U.uid(dayDef.id),
          type,
          name,
          sets,
          repMin,
          repMax,
          repSuffix: type === 'time' ? 's' : '',
          restSec,
          initialLastRecord: '',
          targetWeight,
          unit,
          equipment: type === 'time' ? 'bodyweight' : 'machine',
          incrementKg: unit === 'kg/lado' ? 1.25 : 2.5,
          weightSteps: [],
          setupNote: '',
          note: ''
        });

        showAddForm = false;
        GymApp.save();
        GymApp.render();
        GymApp.toast(`Ejercicio añadido a ${dayDef.shortLabel}`);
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
            GymApp.toast('Backup importado correctamente');
          } catch (err) {
            GymApp.toast(err.message || 'Error al importar JSON');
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

        if (action === 'test-sound') {
          GymApp.timer.testSound();
          GymApp.toast('Tono Web Audio reproducido');
          return;
        }

        if (action === 'pick-day') {
          state.ui.settingsDayId = btn.dataset.dayId;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'toggle-add-form') {
          showAddForm = !showAddForm;
          GymApp.render();
          return;
        }

        if (action === 'move-ex') {
          const dayDef = state.routine.find((d) => d.id === state.ui.settingsDayId);
          if (!dayDef) return;
          const idx = dayDef.exercises.findIndex((x) => x.id === btn.dataset.exId);
          const dir = parseInt(btn.dataset.dir, 10);
          const nextIdx = idx + dir;
          if (idx < 0 || nextIdx < 0 || nextIdx >= dayDef.exercises.length) return;
          const [moved] = dayDef.exercises.splice(idx, 1);
          dayDef.exercises.splice(nextIdx, 0, moved);
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'delete-ex') {
          if (!btn.dataset.confirmed) {
            btn.dataset.confirmed = '1';
            btn.textContent = '¿CONFIRMAR?';
            return;
          }
          const dayDef = state.routine.find((d) => d.id === state.ui.settingsDayId);
          if (!dayDef) return;
          dayDef.exercises = dayDef.exercises.filter((x) => x.id !== btn.dataset.exId);
          GymApp.save();
          GymApp.render();
          GymApp.toast('Ejercicio eliminado');
          return;
        }

        if (action === 'export-json') {
          GymApp.storage.exportJson(state);
          GymApp.render();
          GymApp.toast('Backup JSON descargado');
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
            btn.textContent = 'PULSA DE NUEVO PARA CONFIRMAR RESETEO TOTAL';
            return;
          }
          const fresh = GymApp.storage.resetAll();
          GymApp.replaceState(fresh);
          GymApp.timer.stop(true);
          if (GymApp.wakeLock) GymApp.wakeLock.sync();
          GymApp.toast('Datos restablecidos a la rutina inicial');
        }
      });
    }
  };
})();
