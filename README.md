# Señal — Videochat aleatorio

Videochat estilo "chatear con desconocidos", 100% gratuito, sin backend propio,
listo para subir a GitHub Pages, Netlify o Vercel.

## ⚠️ Léeme antes de publicarlo

Este proyecto es una **demo educativa / uso personal entre pocas personas**,
no un producto listo para producción con miles de usuarios. Sé honesto contigo
mismo sobre estas limitaciones antes de compartirlo públicamente:

- **Emparejamiento**: usa un broker MQTT público (`broker.emqx.io`) como sala
  de espera. Es gratis y no requiere registro, pero es compartido con
  cualquiera en internet que use ese broker — no hay garantía de uptime ni de
  que nadie más vea que existes en ese "topic" (aunque el video en sí no pasa
  por ahí, solo mensajes de "estoy buscando").
- **Señalización de llamadas**: usa el servidor cloud gratuito de PeerJS.
- **Privacidad de IP**: el modo "privacidad máxima" (activado por defecto)
  usa un servidor TURN público y gratuito (Open Relay Project /
  `openrelay.metered.ca`). Esto oculta tu IP real de la otra persona porque
  el video pasa por ese servidor en vez de ir directo. Es un servicio de
  demostración con límites de uso razonable — para un sitio con tráfico real
  necesitarás tu propio servidor TURN (ej. [coturn](https://github.com/coturn/coturn)
  autoalojado, o un plan pago de Twilio/Metered).
- **Moderación de contenido**: usa [NSFWJS](https://github.com/infinitered/nsfwjs)
  corriendo en el navegador de cada persona. No es infalible, especialmente
  con poca luz — en ese caso la app pausa la verificación en vez de arriesgar
  un falso positivo o negativo.
- **Verificación de edad**: la casilla "+18" y los Términos y Condiciones son
  una **declaración del usuario**, no una verificación de identidad real.
  No uses esto como si fuera una verificación legal de edad.
- **Bloqueos ("bans")**: se guardan en el `localStorage` de cada navegador.
  No hay una base de datos compartida, así que un bloqueo no se propaga
  automáticamente a otros usuarios (a propósito: en un broker público
  cualquiera podría enviar bloqueos falsos para acosar a gente inocente).

## 🚀 Cómo publicarlo gratis

### Opción A — GitHub Pages
1. Crea un repositorio en GitHub y sube todos estos archivos (manteniendo la
   estructura de carpetas: `index.html`, `css/style.css`, `js/app.js`).
2. Ve a **Settings → Pages** en el repo, elige la rama `main` y carpeta `/root`.
3. Espera un par de minutos; tu sitio quedará en
   `https://tu-usuario.github.io/tu-repo/`.
4. **Importante**: WebRTC necesita HTTPS para pedir permisos de cámara y
   micrófono. GitHub Pages ya sirve todo por HTTPS, así que funciona directo.

### Opción B — Netlify / Vercel (arrastrar y soltar)
Simplemente arrastra la carpeta del proyecto a
[app.netlify.com/drop](https://app.netlify.com/drop) — no necesita build,
es HTML/CSS/JS puro.

## 📁 Estructura

```
senal-app/
├── index.html      → estructura de la página, puerta de acceso +18/ToS/captcha
├── css/style.css    → todo el diseño, temas, animaciones
├── js/app.js         → WebRTC, chat, moderación IA, configuración, FPS/ping
└── README.md
```

## 🛠️ Personalizar

- **Colores/temas**: edita las variables `--a`, `--b`, `--c` por tema en
  `css/style.css` (bloques `[data-theme="..."]`).
- **Lista de países** para el filtro de emparejamiento: array `COUNTRIES` en
  `js/app.js`.
- **Umbral de moderación**: constante `NSFW_THRESHOLD` en `js/app.js`
  (0 a 1; más alto = más permisivo).
- **Servidor TURN propio**: reemplaza `ICE_SERVERS_RELAY` en `js/app.js` con
  tus propias credenciales si montas tu propio coturn.

## 💡 Ideas para seguir mejorando (requieren backend propio)

Estas no están implementadas porque necesitan un servidor con base de datos,
algo que un solo archivo/repo estático no puede hacer por sí solo:

- Ban global real (compartido entre todos los usuarios, no solo tu navegador).
- Cola de emparejamiento más rápida y confiable (sin depender de un broker
  público de terceros).
- Panel de administración para revisar reportes manuales.
- Verificación de edad real (requeriría un proveedor externo de verificación
  de identidad, con sus propios costos y consideraciones legales).
- Contador de usuarios conectados en vivo.
- Filtro por intereses/idioma más allá del país.
- Reacciones con emojis flotantes, compartir pantalla, modo "seguir hablando"
  mutuo, PWA instalable.

## Licencia

MIT — ver `LICENSE`.
