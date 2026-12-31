# Axis Gym

Aplicación web (PWA) para registrar rutinas de gimnasio, series y progresión de cargas de forma rápida desde el móvil. La construí para mi uso diario real porque las apps habituales obligan a crear cuenta, meten demasiado ruido visual o entorpecen el registro entre series.

Demo en vivo: https://adrixtyle-coder.github.io/axis-gym/

![Vista previa de Axis Gym](./assets/preview.png)

## Funcionalidades principales

- **Constructor de rutinas flexible:** permite empezar con una plantilla PPL (Empuje, Tirón, Pierna) o crear días y ejercicios propios (fuerza o tiempo, grupo muscular, series, rango de repeticiones y descanso).
- **Registro rápido entre series:** confirmación en un toque usando el peso objetivo como referencia, plegado automático al terminar un ejercicio y selector de esfuerzo (`Sobrado`, `Justo`, `Al límite`) que ajusta las recomendaciones de carga.
- **Temporizador fiable en segundo plano:** calcula la cuenta atrás y el tiempo excedido mediante timestamps (`Date.now()`), evitando pausas cuando el móvil se bloquea o se cambia de aplicación.
- **Seguimiento de progreso en SVG nativo:** resumen de volumen semanal/mensual/anual, duración media de las sesiones, series por grupo muscular y evolución histórica por ejercicio.
- **Funcionamiento offline y copia de seguridad:** persistencia local en `localStorage`, soporte sin conexión mediante Service Worker y exportación/importación completa en JSON.

## Stack técnico

- HTML5 y CSS3 (diseño responsive móvil, `100dvh` y soporte `safe-area-inset`)
- JavaScript vanilla modular (sin frameworks ni dependencias externas)
- PWA (`manifest.json` + Service Worker)
- Gráficos en SVG nativo y audio del temporizador con `.wav` embebido / Web Audio API
- `localStorage` para persistencia en cliente

## Instalación local

Al ser una aplicación web estática sin paso de compilación ni dependencias externas, basta con clonar el repositorio y servir la carpeta con cualquier servidor HTTP local:

```bash
git clone https://github.com/AdrixTyLe-coder/axis-gym.git
cd axis-gym
npx serve .
```

También se puede levantar con Python si no tienes Node instalado:

```bash
python -m http.server 8080
```
