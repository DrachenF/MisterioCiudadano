# Misterio Ciudadano

Juego social en tiempo real construido con Vite + React y Firebase Firestore. Incluye lobby con anfitrión, selección de avatar, configuración de partida y fases de rol, pistas y votación.

## Requisitos

- Node.js 18+
- Variables de entorno Firebase (`.env`):
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`

## Scripts

```bash
npm install
npm run dev    # arranca el servidor de desarrollo
npm run build  # compila la app
```

## Características destacadas

- Pantalla HOME con tarjeta blanca borde rojo y botones grandes.
- Selector de 30 avatares (usa placeholders numéricos; puedes agregar imágenes propias en `/public/avatars/avatar1.png` ... `avatar30.png`).
- Flujo de crear sala, unirse aleatoriamente o por código, y reconexión via localStorage.
- Configuración de host (duración y privacidad de voto, revelado de rol, privacidad de arresto y extras).
- Asignación de roles equilibrada, fases preclue/rol/resolve/clue/vote y acciones por rol.
- Transferencia de host, expulsiones y failover automático si el host se desconecta.
