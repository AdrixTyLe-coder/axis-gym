# AXIS // Bitácora de Entrenamiento (PWA iOS)

Aplicación web estática (HTML/CSS/JS puro, sin dependencias externas) diseñada para usarse con una sola mano en **iPhone 16 Pro Max** (430×932 px, soporte completo de `safe-area-inset` y estética Swiss Minimalism OLED).

## Instalación en iPhone (Safari iOS)
1. Abre el enlace de GitHub Pages en **Safari**.
2. Pulsa el botón **Compartir** y selecciona **Añadir a pantalla de inicio**.
3. Abre **AXIS** desde tu pantalla de inicio (funciona a pantalla completa y con soporte offline mediante Service Worker).

## Características principales
- **4 días precargados:** `MIÉ · Torso A`, `JUE · Pierna`, `VIE · Pádel` y `SÁB · Torso B`.
- **Motor determinista (0 % IA):** calcula automáticamente `SUBIR PESO` (con saltos reales de rack/mancuerna), `PROGRESANDO`, `FATIGA / CARGA` y `ESTANCADO`.
- **Temporizador a prueba de bloqueos en iOS:** basado en `Date.now()` frente a `endTime` persistido en `localStorage` + Web Audio API.
- **Registro rápido a una mano:** peso fijo en 1 toque, valores fantasma de la sesión previa, steppers `− / +` para reps, auto-colapsado al terminar ejercicio y notas fijas de ajuste de máquina.
- **Progreso y hábitos:** panel «Dónde mejorar», gráfico SVG nativo (`1RM est.`, `Peso máx`, `Volumen`), diario de pasos (Exámenes vs Vacaciones), calendario y backup/importación JSON.
