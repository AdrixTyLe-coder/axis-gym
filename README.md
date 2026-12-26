# AXIS — Workout Tracker (PWA)

Aplicación web progresiva desarrollada como proyecto personal durante 2º de DAM para crear rutinas personalizadas, registrar entrenamientos de fuerza y controlar la progresión de cargas desde cualquier móvil (iOS o Android). Funciona íntegramente en el cliente, sin frameworks ni backend.

## Demo en vivo

https://adrixtyle-coder.github.io/axis-gym/

## Funcionalidades

- **Onboarding y constructor de rutinas:** permite empezar con una plantilla PPL (Empuje, Tirón, Pierna) sin pesos predefinidos o crear una rutina propia desde cero añadiendo, editando y reordenando días y ejercicios (fuerza o tiempo, zona muscular, series, rango de repeticiones y descanso).
- **Registro rápido y control de esfuerzo:** captura series en un toque adoptando el peso objetivo como referencia, pliega automáticamente los ejercicios completados y permite marcar el esfuerzo (`Sobrado`, `Justo`, `Al límite`) para ajustar las recomendaciones de doble progresión.
- **Temporizador multiplataforma basado en timestamps:** calcula la cuenta atrás y el tiempo excedido (overtime) con `Date.now()` frente a la hora objetivo para evitar pausas en segundo plano; incluye audio pre-cargado para iOS, vibración en Android y acceso opcional a Atajos en iOS.
- **Progreso gráfico en SVG nativo:** muestra volumen acumulado, duración media de las sesiones, series semanales por zona muscular y evolución histórica por ejercicio sin librerías externas.
- **Diario personalizable y persistencia offline:** seguimiento de pasos con meta editable, actividades diarias configurables por el usuario, peso corporal, almacenamiento offline en `localStorage` con Service Worker y copias de seguridad en JSON (con migración automática de backups v1 a v2).

## Stack y decisiones técnicas

- **Frontend:** HTML5 semántico, CSS3 moderno (variables CSS, Grid fluido, tipografía `clamp()`, `100dvh` y soporte `safe-area-inset`) y JavaScript vanilla modular.
- **PWA multiplataforma:** `manifest.json` y Service Worker (`sw.js`) con estrategia *network-first* y respaldo offline en caché local, optimizado para pantallas desde `320px` y dispositivos modestos.
- **Sin dependencias externas:** cero frameworks ni librerías de terceros; las gráficas se renderizan en SVG nativo y el sonido del temporizador utiliza un `.wav` generado en base64 con respaldo Web Audio API.

## Estructura del proyecto

```text
axis-gym/
├── index.html          # Shell principal, navegación y modal de temporizador
├── manifest.json       # Metadatos de instalación PWA
├── sw.js               # Service Worker (caché offline y actualizaciones)
├── css/
│   └── styles.css      # Estilos responsive (320px a escritorio)
├── js/
│   ├── app.js          # Controlador principal y enrutado de vistas
│   ├── data.js         # Plantilla PPL, catálogo muscular y utilidades
│   ├── storage.js      # Persistencia v2, migración automática v1→v2 y JSON
│   ├── engine.js       # Reglas de progresión, esfuerzo, volumen y zonas
│   ├── timer.js        # Temporizador circular, overtime, audio iOS y Android
│   ├── wakelock.js     # Gestión opcional de Screen Wake Lock API
│   ├── charts.js       # Gráficos de barras y líneas en SVG nativo
│   └── views/          # onboarding, routine-editor, train, daily, progress, settings
└── icons/              # Iconos SVG y PNG para pantalla de inicio
```

## Instalación en móvil

1. Abre `https://adrixtyle-coder.github.io/axis-gym/` en el navegador del móvil (Safari en iOS o Chrome en Android).
2. Pulsa **Compartir → Añadir a pantalla de inicio** (iOS) o el menú del navegador → **Instalar aplicación / Añadir a pantalla de inicio** (Android).
3. Abre **AXIS** desde el icono creado para usarla a pantalla completa y sin conexión.
