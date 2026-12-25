# AXIS — Workout Tracker (PWA)

Aplicación web progresiva desarrollada como proyecto personal durante 2º de DAM para registrar entrenamientos de fuerza y controlar la progresión de cargas desde el móvil. Funciona íntegramente en el cliente, sin frameworks ni backend.

## Demo en vivo

https://adrixtyle-coder.github.io/axis-gym/

## Funcionalidades

- **Registro rápido de series y cargas:** captura peso y repeticiones por serie con confirmación en un toque usando el peso objetivo como referencia y plegado automático al completar un ejercicio.
- **Lógica de doble progresión:** evalúa de forma determinista el historial de cada ejercicio para indicar cuándo subir peso, mantener carga o revisar fatiga y estancamientos.
- **Temporizador basado en timestamps:** calcula el tiempo restante comparando `Date.now()` frente a la hora objetivo persistida, evitando desviaciones cuando el navegador pasa a segundo plano o se bloquea la pantalla.
- **Gráficos SVG nativos:** visualiza volumen acumulado, duración media de las sesiones y evolución histórica por ejercicio sin librerías de terceros.
- **Persistencia offline y copia de seguridad:** guarda el estado en tiempo real en `localStorage`, incluye soporte offline mediante Service Worker y permite exportar o importar los datos en formato JSON.

## Stack y decisiones técnicas

- **Frontend:** HTML5 semántico, CSS3 moderno (variables CSS, Grid, soporte `safe-area-inset`) y JavaScript vanilla organizado en módulos independientes.
- **PWA:** `manifest.json` + Service Worker (`sw.js`) con estrategia *network-first* y respaldo en caché local para uso sin conexión.
- **Sin dependencias externas:** cero librerías de UI o gráficos; el audio del temporizador se genera con Web Audio API y las gráficas se dibujan directamente en SVG.

## Estructura del proyecto

```text
axis-gym/
├── index.html          # Shell principal, navegación y modal de temporizador
├── manifest.json       # Metadatos de instalación PWA
├── sw.js               # Service Worker (caché offline y actualizaciones)
├── css/
│   └── styles.css      # Estilos responsive orientados a uso móvil
├── js/
│   ├── app.js          # Controlador de vistas y navegación
│   ├── data.js         # Estructura base de rutinas y utilidades de formato
│   ├── storage.js      # Persistencia en localStorage y backup JSON
│   ├── engine.js       # Reglas de progresión, volumen y duración media
│   ├── timer.js        # Temporizador de descanso circular con Web Audio API
│   ├── wakelock.js     # Gestión opcional de Screen Wake Lock API
│   ├── charts.js       # Gráficos de barras y líneas en SVG nativo
│   └── views/          # Vistas: train.js, daily.js, progress.js, settings.js
└── icons/              # Iconos SVG y PNG para pantalla de inicio
```

## Instalación en móvil

1. Abre `https://adrixtyle-coder.github.io/axis-gym/` en el navegador del móvil (Safari en iOS o Chrome en Android).
2. Pulsa **Compartir → Añadir a pantalla de inicio** (iOS) o el menú del navegador → **Instalar aplicación / Añadir a pantalla de inicio** (Android).
3. Abre **AXIS** desde el icono creado para usarla a pantalla completa y con soporte offline.
