/* ==========================================================================
   js/views/routine-editor.js — Constructor y editor limpio de rutinas
   Gestión de días (añadir, reordenar, eliminar) y ejercicios (nombre, zona
   muscular, tipo fuerza/tiempo, series, rango de reps y descanso).
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  function openDayModal(existingDay) {
    const U = GymApp.utils;
    const modal = document.getElementById('modal-root');
    if (!modal) return;

    const isEdit = Boolean(existingDay);
    let selectedTag = isEdit && GymApp.DAY_TAGS.includes(existingDay.dow) ? existingDay.dow : '';

    const tagChips = [
      `<button type="button" class="chip-opt ${selectedTag === '' ? 'is-active' : ''}" data-day-tag="">Auto</button>`,
      ...GymApp.DAY_TAGS.map(
        (t) => `<button type="button" class="chip-opt ${selectedTag === t ? 'is-active' : ''}" data-day-tag="${t}">${t}</button>`
      )
    ].join('');

    modal.innerHTML = `
      <form class="modal-sheet" id="form-day-modal">
        <div class="row-between">
          <h2 class="title-lg">${isEdit ? 'Editar día' : 'Nuevo día'}</h2>
          <button type="button" class="modal-close-x" id="btn-close-day-modal" aria-label="Cerrar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"></path></svg>
          </button>
        </div>

        <div>
          <label class="label-sm" for="day-name-inp" style="display:block;margin-bottom:6px;">Nombre</label>
          <input id="day-name-inp" type="text" class="field-input" placeholder="Ej. Pierna, Torso A, Empuje" required value="${U.escapeHtml(isEdit ? existingDay.title : '')}" />
        </div>

        <div>
          <span class="label-sm" style="display:block;margin-bottom:6px;">Etiqueta de día (opcional)</span>
          <div class="chip-wrap" id="day-tag-chips">${tagChips}</div>
        </div>

        <button type="submit" class="btn btn--primary btn--full">${isEdit ? 'Guardar' : 'Añadir día'}</button>
      </form>
    `;
    modal.hidden = false;

    const form = document.getElementById('form-day-modal');
    const closeBtn = document.getElementById('btn-close-day-modal');
    const chipsWrap = document.getElementById('day-tag-chips');

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        modal.hidden = true;
        modal.innerHTML = '';
      });
    }

    if (chipsWrap) {
      chipsWrap.addEventListener('click', (e) => {
        const c = e.target.closest('[data-day-tag]');
        if (!c) return;
        selectedTag = c.dataset.dayTag;
        chipsWrap.querySelectorAll('[data-day-tag]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.dayTag === selectedTag);
        });
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const state = GymApp.state;
        const rawName = (document.getElementById('day-name-inp').value || '').trim();
        if (!rawName) return;

        if (isEdit) {
          existingDay.title = rawName;
          existingDay.shortLabel = rawName;
          const idx = state.routine.findIndex((d) => d.id === existingDay.id);
          existingDay.dow = selectedTag || `D${idx + 1}`;
        } else {
          const newDay = {
            id: U.uid('day'),
            dow: selectedTag || `D${state.routine.length + 1}`,
            weekdayNum: null,
            shortLabel: rawName,
            title: rawName,
            exercises: []
          };
          state.routine.push(newDay);
          state.ui.editorDayId = newDay.id;
          if (!state.ui.activeDayId) state.ui.activeDayId = newDay.id;
        }

        GymApp.save();
        modal.hidden = true;
        modal.innerHTML = '';
        GymApp.render();
      });
    }
  }

  function openExerciseModal(dayDef, existingEx) {
    const U = GymApp.utils;
    const modal = document.getElementById('modal-root');
    if (!modal || !dayDef) return;

    const isEdit = Boolean(existingEx);
    let selectedMuscle = isEdit ? existingEx.muscleGroup || GymApp.inferMuscleGroup(existingEx) : 'Pecho';
    let selectedType = isEdit ? existingEx.type || 'strength' : 'strength';
    let selectedRest = isEdit ? existingEx.restSec || 90 : 90;

    const muscleChipsHtml = GymApp.MUSCLE_GROUPS.map(
      (mg) => `<button type="button" class="chip-opt ${selectedMuscle === mg ? 'is-active' : ''}" data-ex-muscle="${mg}">${mg}</button>`
    ).join('');

    const restChipsHtml = GymApp.TIMER_PRESETS.map(
      (p) => `<button type="button" class="chip-opt num ${selectedRest === p.sec ? 'is-active' : ''}" data-ex-rest="${p.sec}">${p.label}</button>`
    ).join('');

    modal.innerHTML = `
      <form class="modal-sheet" id="form-ex-modal">
        <div class="row-between">
          <h2 class="title-lg">${isEdit ? 'Editar ejercicio' : 'Añadir ejercicio'}</h2>
          <button type="button" class="modal-close-x" id="btn-close-ex-modal" aria-label="Cerrar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"></path></svg>
          </button>
        </div>

        <div>
          <label class="label-sm" for="ex-name-inp" style="display:block;margin-bottom:6px;">Nombre</label>
          <input id="ex-name-inp" type="text" class="field-input" placeholder="Ej. Press inclinado con mancuernas" required value="${U.escapeHtml(isEdit ? existingEx.name : '')}" />
        </div>

        <div>
          <span class="label-sm" style="display:block;margin-bottom:6px;">Zona muscular</span>
          <div class="chip-wrap" id="ex-muscle-chips">${muscleChipsHtml}</div>
        </div>

        <div>
          <span class="label-sm" style="display:block;margin-bottom:6px;">Tipo</span>
          <div class="seg-pill" id="ex-type-seg">
            <button type="button" class="seg-pill__btn ${selectedType === 'strength' ? 'is-active' : ''}" data-ex-type="strength">Fuerza (kg × reps)</button>
            <button type="button" class="seg-pill__btn ${selectedType === 'time' ? 'is-active' : ''}" data-ex-type="time">Tiempo (segundos)</button>
          </div>
        </div>

        <div class="grid-3">
          <div>
            <label class="label-sm" for="ex-sets-inp" style="display:block;margin-bottom:6px;">Series</label>
            <input id="ex-sets-inp" type="text" inputmode="numeric" pattern="[0-9]*" class="field-input num" value="${isEdit ? existingEx.sets : 3}" />
          </div>
          <div>
            <label class="label-sm" id="ex-min-lbl" for="ex-min-inp" style="display:block;margin-bottom:6px;">${selectedType === 'time' ? 'Mín (s)' : 'Min reps'}</label>
            <input id="ex-min-inp" type="text" inputmode="numeric" pattern="[0-9]*" class="field-input num" value="${isEdit ? existingEx.repMin : 8}" />
          </div>
          <div>
            <label class="label-sm" id="ex-max-lbl" for="ex-max-inp" style="display:block;margin-bottom:6px;">${selectedType === 'time' ? 'Máx (s)' : 'Max reps'}</label>
            <input id="ex-max-inp" type="text" inputmode="numeric" pattern="[0-9]*" class="field-input num" value="${isEdit ? existingEx.repMax : 12}" />
          </div>
        </div>

        <div>
          <span class="label-sm" style="display:block;margin-bottom:6px;">Descanso</span>
          <div class="chip-wrap" id="ex-rest-chips">${restChipsHtml}</div>
        </div>

        <button type="submit" class="btn btn--primary btn--full">${isEdit ? 'Guardar cambios' : 'Añadir ejercicio'}</button>
      </form>
    `;
    modal.hidden = false;

    const form = document.getElementById('form-ex-modal');
    const closeBtn = document.getElementById('btn-close-ex-modal');
    const muscleWrap = document.getElementById('ex-muscle-chips');
    const typeSeg = document.getElementById('ex-type-seg');
    const restWrap = document.getElementById('ex-rest-chips');

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        modal.hidden = true;
        modal.innerHTML = '';
      });
    }

    if (muscleWrap) {
      muscleWrap.addEventListener('click', (e) => {
        const c = e.target.closest('[data-ex-muscle]');
        if (!c) return;
        selectedMuscle = c.dataset.exMuscle;
        muscleWrap.querySelectorAll('[data-ex-muscle]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.exMuscle === selectedMuscle);
        });
      });
    }

    if (typeSeg) {
      typeSeg.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ex-type]');
        if (!b) return;
        selectedType = b.dataset.exType;
        typeSeg.querySelectorAll('[data-ex-type]').forEach((el) => {
          el.classList.toggle('is-active', el.dataset.exType === selectedType);
        });
        const minLbl = document.getElementById('ex-min-lbl');
        const maxLbl = document.getElementById('ex-max-lbl');
        const minInp = document.getElementById('ex-min-inp');
        const maxInp = document.getElementById('ex-max-inp');
        if (selectedType === 'time') {
          if (minLbl) minLbl.textContent = 'Mín (s)';
          if (maxLbl) maxLbl.textContent = 'Máx (s)';
          if (!isEdit && minInp && minInp.value === '8') minInp.value = '30';
          if (!isEdit && maxInp && maxInp.value === '12') maxInp.value = '45';
        } else {
          if (minLbl) minLbl.textContent = 'Min reps';
          if (maxLbl) maxLbl.textContent = 'Max reps';
          if (!isEdit && minInp && minInp.value === '30') minInp.value = '8';
          if (!isEdit && maxInp && maxInp.value === '45') maxInp.value = '12';
        }
      });
    }

    if (restWrap) {
      restWrap.addEventListener('click', (e) => {
        const c = e.target.closest('[data-ex-rest]');
        if (!c) return;
        selectedRest = parseInt(c.dataset.exRest, 10) || 90;
        restWrap.querySelectorAll('[data-ex-rest]').forEach((b) => {
          b.classList.toggle('is-active', parseInt(b.dataset.exRest, 10) === selectedRest);
        });
      });
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = (document.getElementById('ex-name-inp').value || '').trim();
        if (!name) return;
        const sets = Math.max(1, U.parseIntSafe(document.getElementById('ex-sets-inp').value) || 3);
        const repMin = Math.max(
          1,
          U.parseIntSafe(document.getElementById('ex-min-inp').value) || (selectedType === 'time' ? 30 : 8)
        );
        const repMax = Math.max(
          repMin,
          U.parseIntSafe(document.getElementById('ex-max-inp').value) || (selectedType === 'time' ? 45 : 12)
        );

        if (isEdit) {
          existingEx.name = name;
          existingEx.muscleGroup = selectedMuscle;
          existingEx.type = selectedType;
          existingEx.sets = sets;
          existingEx.repMin = repMin;
          existingEx.repMax = repMax;
          existingEx.repSuffix = selectedType === 'time' ? 's' : existingEx.repSuffix || '';
          existingEx.restSec = selectedRest;
          existingEx.unit = selectedType === 'time' ? 's' : existingEx.unit || 'kg';
        } else {
          dayDef.exercises.push({
            id: U.uid(dayDef.id),
            type: selectedType,
            name,
            muscleGroup: selectedMuscle,
            sets,
            repMin,
            repMax,
            repSuffix: selectedType === 'time' ? 's' : '',
            restSec: selectedRest,
            initialLastRecord: '',
            targetWeight: null,
            unit: selectedType === 'time' ? 's' : 'kg',
            equipment: selectedType === 'time' ? 'bodyweight' : 'machine',
            incrementKg: selectedType === 'time' ? 5 : 2.5
          });
        }

        // Sincronizar borrador del día si cambió el número de series
        if (GymApp.state.drafts[dayDef.id] && !GymApp.state.drafts[dayDef.id].startedAt) {
          delete GymApp.state.drafts[dayDef.id];
        }

        GymApp.save();
        modal.hidden = true;
        modal.innerHTML = '';
        GymApp.render();
      });
    }
  }

  GymApp.views = GymApp.views || {};
  GymApp.views.routineEditor = {
    render(container, state) {
      const U = GymApp.utils;
      const days = state.routine || [];
      let activeDay = days.find((d) => d.id === state.ui.editorDayId) || days[0] || null;
      if (activeDay) state.ui.editorDayId = activeDay.id;

      const dayIdx = activeDay ? days.findIndex((d) => d.id === activeDay.id) : -1;

      const dayPillsHtml = days
        .map(
          (d) => `
          <button type="button" class="day-pill ${activeDay && d.id === activeDay.id ? 'is-active' : ''}" data-ed-action="select-day" data-day-id="${d.id}">
            <span class="day-pill__dow">${U.escapeHtml(d.dow)}</span>
            <span class="day-pill__name">${U.escapeHtml(d.shortLabel)}</span>
          </button>
        `
        )
        .join('');

      const exercisesHtml =
        activeDay && activeDay.exercises.length
          ? activeDay.exercises
              .map((ex, i) => {
                const isAct = ex.type === 'activity';
                const mg = isAct ? 'Actividad' : ex.muscleGroup || GymApp.inferMuscleGroup(ex);
                const spec = isAct ? ex.targetLabel || 'Actividad' : `${U.formatSpec(ex)} · ${U.formatRest(ex.restSec)}`;
                return `
                  <article class="ed-ex-card">
                    <div class="ed-ex-card__info">
                      <div class="ed-ex-card__name">${U.escapeHtml(ex.name)}</div>
                      <div class="ed-ex-card__meta num">
                        <span class="pill pill--neutral" style="padding:2px 8px;font-size:11px;">${U.escapeHtml(mg)}</span>
                        <span>${U.escapeHtml(spec)}</span>
                      </div>
                    </div>
                    <div class="ed-ex-card__actions">
                      ${i > 0 ? `<button type="button" class="ed-icon-btn" data-ed-action="move-ex" data-ex-id="${ex.id}" data-dir="-1" aria-label="Subir">↑</button>` : ''}
                      ${i < activeDay.exercises.length - 1 ? `<button type="button" class="ed-icon-btn" data-ed-action="move-ex" data-ex-id="${ex.id}" data-dir="1" aria-label="Bajar">↓</button>` : ''}
                      ${!isAct ? `<button type="button" class="ed-icon-btn" data-ed-action="edit-ex" data-ex-id="${ex.id}" aria-label="Editar">✎</button>` : ''}
                      <button type="button" class="ed-icon-btn ed-icon-btn--del" data-ed-action="delete-ex" data-ex-id="${ex.id}" aria-label="Borrar">×</button>
                    </div>
                  </article>
                `;
              })
              .join('')
          : `<div class="empty-box">Sin ejercicios en este día todavía</div>`;

      container.innerHTML = `
        <div class="row-between">
          <button type="button" class="btn btn--subtle" style="padding:0 16px;" data-ed-action="exit">← Volver</button>
          <button type="button" class="btn btn--primary" style="padding:0 18px;" data-ed-action="exit">Listo</button>
        </div>

        <section class="day-strip" aria-label="Días de la rutina">
          ${dayPillsHtml}
          <button type="button" class="day-pill day-pill--add" data-ed-action="add-day">
            <span class="day-pill__dow">+</span>
            <span class="day-pill__name">Día</span>
          </button>
        </section>

        ${activeDay ? `
          <section class="card stack-md">
            <div class="row-between">
              <h2 class="title-lg">${U.escapeHtml(activeDay.title)}</h2>
              <div class="ed-day-tools">
                ${dayIdx > 0 ? `<button type="button" class="ed-icon-btn" data-ed-action="move-day" data-dir="-1" aria-label="Mover día a la izquierda">←</button>` : ''}
                ${dayIdx < days.length - 1 ? `<button type="button" class="ed-icon-btn" data-ed-action="move-day" data-dir="1" aria-label="Mover día a la derecha">→</button>` : ''}
                <button type="button" class="ed-icon-btn" data-ed-action="edit-day" aria-label="Renombrar día">✎</button>
                ${days.length > 1 ? `<button type="button" class="ed-icon-btn ed-icon-btn--del" data-ed-action="delete-day" aria-label="Eliminar día">×</button>` : ''}
              </div>
            </div>

            <div class="stack-sm">
              ${exercisesHtml}
            </div>

            <button type="button" class="btn btn--primary btn--full" data-ed-action="add-ex">+ Añadir ejercicio</button>
          </section>
        ` : `
          <div class="empty-box">Añade tu primer día para empezar</div>
        `}
      `;
    },

    bindEvents(container) {
      container.addEventListener('click', (e) => {
        const state = GymApp.state;
        const btn = e.target.closest('[data-ed-action]');
        if (!btn) return;
        const act = btn.dataset.edAction;
        const days = state.routine || [];
        const activeDay = days.find((d) => d.id === state.ui.editorDayId) || days[0];

        if (act === 'exit') {
          state.ui.editingRoutine = false;
          if (!days.some((d) => d.id === state.ui.activeDayId) && days.length) {
            state.ui.activeDayId = days[0].id;
          }
          GymApp.save();
          GymApp.render();
          return;
        }

        if (act === 'select-day') {
          state.ui.editorDayId = btn.dataset.dayId;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (act === 'add-day') {
          openDayModal(null);
          return;
        }

        if (act === 'edit-day' && activeDay) {
          openDayModal(activeDay);
          return;
        }

        if (act === 'move-day' && activeDay) {
          const idx = days.findIndex((d) => d.id === activeDay.id);
          const nextIdx = idx + parseInt(btn.dataset.dir, 10);
          if (idx < 0 || nextIdx < 0 || nextIdx >= days.length) return;
          const [moved] = days.splice(idx, 1);
          days.splice(nextIdx, 0, moved);
          GymApp.save();
          GymApp.render();
          return;
        }

        if (act === 'delete-day' && activeDay && days.length > 1) {
          if (!btn.dataset.confirmed) {
            btn.dataset.confirmed = '1';
            btn.textContent = '¿?';
            return;
          }
          state.routine = days.filter((d) => d.id !== activeDay.id);
          delete state.drafts[activeDay.id];
          state.ui.editorDayId = state.routine[0] ? state.routine[0].id : null;
          if (state.ui.activeDayId === activeDay.id) {
            state.ui.activeDayId = state.ui.editorDayId;
          }
          GymApp.save();
          GymApp.render();
          GymApp.toast('Día eliminado');
          return;
        }

        if (act === 'add-ex' && activeDay) {
          openExerciseModal(activeDay, null);
          return;
        }

        if (act === 'edit-ex' && activeDay) {
          const ex = activeDay.exercises.find((x) => x.id === btn.dataset.exId);
          if (ex) openExerciseModal(activeDay, ex);
          return;
        }

        if (act === 'move-ex' && activeDay) {
          const idx = activeDay.exercises.findIndex((x) => x.id === btn.dataset.exId);
          const nextIdx = idx + parseInt(btn.dataset.dir, 10);
          if (idx < 0 || nextIdx < 0 || nextIdx >= activeDay.exercises.length) return;
          const [moved] = activeDay.exercises.splice(idx, 1);
          activeDay.exercises.splice(nextIdx, 0, moved);
          GymApp.save();
          GymApp.render();
          return;
        }

        if (act === 'delete-ex' && activeDay) {
          if (!btn.dataset.confirmed) {
            btn.dataset.confirmed = '1';
            btn.textContent = '¿?';
            return;
          }
          activeDay.exercises = activeDay.exercises.filter((x) => x.id !== btn.dataset.exId);
          GymApp.save();
          GymApp.render();
          GymApp.toast('Ejercicio eliminado');
        }
      });
    }
  };
})();
