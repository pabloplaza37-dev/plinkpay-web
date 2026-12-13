# ⚡ ZASCA · Lo que pasa, al momento

Web de noticias rápida y muy visual, con estilo de diario deportivo y generalista. Es HTML, CSS y JavaScript sin dependencias y sin paso de compilación: se sube tal cual a **Netlify** o a **GitHub Pages**.

## Qué incluye

| Función | Cómo funciona |
|---|---|
| País automático | Primero la elección guardada, después la IP (geojs.io / ipapi.co, gratis) y por último el idioma del navegador |
| Selector de país | Los ~250 países con bandera, buscador y pestaña **🌍 Mundo** |
| Noticias | **GNews** o **NewsData** si pones tu clave; si no, RSS públicos de Google Noticias (ediciones nacionales o búsqueda por país), más tus propios feeds |
| Secciones | Última hora, Deportes, Fútbol, Tecnología, Videojuegos, Entretenimiento, Economía, Ciencia y Mundo |
| En directo | Se actualiza cada 45 s sin recargar, muestra el aviso «X noticias nuevas» y el punto rojo parpadeante «EN DIRECTO» |
| Buscador | Filtros por sección, país y fecha (última hora, 24 h, semana o mes) |
| Chatbot | «Pregúntale a ZASCA»: resume el día, explica una noticia (botón 💬) y recomienda otras parecidas |
| Fútbol | TheSportsDB (gratis) o API-Football con tu clave, en la barra lateral |
| Tiempo | Open-Meteo según tu IP, o tu ubicación exacta si pulsas «📍 Usar mi ubicación» |
| Lo más leído | Top 5: combina los clics guardados en el navegador con el número de medios que cubren cada noticia |
| Favoritos | Se guardan en el navegador (localStorage) |
| Compartir | WhatsApp, X y Telegram |
| Modo lectura | Pantalla completa sin distracciones: titular, resumen, otros medios, enlace a la fuente y noticias relacionadas |
| Notificaciones | Opcionales (🔔): avisan de la última hora con la web abierta en segundo plano |
| Publicidad | Huecos de AdSense con el tamaño reservado, para que la página no salte al cargar |
| Si algo falla | Muestra las noticias guardadas de la última visita; si no hay, accesos a medios reales y un mensaje amable |

ZASCA **nunca copia artículos**: solo muestra el titular, un resumen breve y el enlace «Leer en la fuente».

## Configuración

Todo está en **`js/config.js`**:

```js
NEWS_PROVIDER: 'auto',      // 'auto' | 'rss' | 'gnews' | 'newsdata'
GNEWS_API_KEY: '',          // https://gnews.io
NEWSDATA_API_KEY: '',       // https://newsdata.io
AI: { ENDPOINT: '/api/ai', API_KEY: '', MODEL: '' },
FOOTBALL: { PROVIDER: 'thesportsdb', API_KEY: '' },  // o 'api-football'
ADSENSE_CLIENT: 'ca-pub-…', ADSENSE_SLOTS: { top: '…', sidebar: '…', infeed: '…' },
```

Cambia también `https://zasca.netlify.app` por tu dominio en `index.html`, `robots.txt` y `sitemap.xml`.

> ⚠️ Las claves de `config.js` las puede ver cualquiera que mire el código de la página. Para claves de pago usa las variables de entorno de Netlify (ver más abajo).

**Cupos gratis de las APIs:** GNews da 100 peticiones al día. Por eso, con API, ZASCA refresca cada `API_REFRESH_SECONDS` (15 min) y guarda caché en el navegador. Con RSS no hay límite y refresca cada 45 s.

**Fotos reales:** los RSS de Google Noticias no traen imagen, así que ZASCA mezcla feeds de medios que sí la incluyen (`js/data/feeds.js`: El País, AS, Marca, 20minutos, Xataka, BBC, NYT, Clarín, Infobae, Le Monde, G1…). Cuando una noticia de Google coincide con la de un medio, toma su foto, y la destacada siempre es una noticia con foto. Sin foto disponible, se muestra el logo del medio. Puedes editar la lista de feeds; sus dominios quedan permitidos solos en el proxy de Netlify. Con GNews o NewsData todas las noticias traen foto.

## Publicar en Netlify (recomendado)

1. En Netlify, elige «Add new site», luego «Import from Git» y selecciona este repositorio.
2. En **Base directory** escribe `zasca` (el resto ya lo define `netlify.toml`).
3. Opcional, en «Site configuration» → «Environment variables», para el chatbot con tu propia IA:
   - `AI_API_URL`: por ejemplo `https://api.groq.com/openai/v1/chat/completions`
   - `AI_API_KEY`: tu clave (Groq tiene un plan gratuito generoso)
   - `AI_MODEL`: por ejemplo `llama-3.1-8b-instant`

Netlify activa dos funciones:
- **`/api/rss`**: proxy de feeds con caché en la CDN, la vía más fiable para leer RSS.
- **`/api/ai`**: el chatbot. Sin variables usa Pollinations gratis, que está limitado a **unas 100 respuestas al día** compartidas por todo el sitio. Para un uso real, configura tu propia clave.

## Publicar en GitHub Pages

GitHub Pages no ejecuta funciones, así que:
- Los RSS se leen mediante proxies públicos gratuitos (allorigins, corsproxy, codetabs). Funcionan, pero son menos fiables. Con una clave de GNews o NewsData irá mejor.
- Para el chatbot pon en `AI.ENDPOINT` un servicio que acepte llamadas desde el navegador (por ejemplo, OpenRouter o Groq) con su `API_KEY` y `MODEL`. Si no, responderá en **modo básico**, sin IA, a partir de los titulares cargados.

Para activarlo: en «Settings», luego «Pages», elige «Deploy from branch» y la carpeta raíz. La web quedará en `…/zasca/`.

## Probar en local

```bash
cd zasca
npx netlify dev        # con funciones (recomendado)
# o, sin funciones:
python3 -m http.server 8080
```

No la abras con doble clic (`file://`): los módulos de JavaScript necesitan un servidor.

## Notificaciones push

Las notificaciones incluidas son locales: llegan mientras la web está abierta, aunque sea en otra pestaña. Para recibirlas con el navegador cerrado hace falta un servidor de push, como OneSignal o Firebase Cloud Messaging. El service worker (`sw.js`) ya tiene el manejador `push` preparado.

## Estructura

```
zasca/
├── index.html              Página, SEO y Open Graph
├── css/styles.css          Diseño (oscuro/claro, móvil primero)
├── js/config.js            ← tus claves y ajustes
├── js/app.js               Rutas, portada, tarjetas, modo lectura y directo
├── js/news.js              GNews, NewsData y RSS, caché y reserva
├── js/widgets.js           País, tiempo, fútbol y tendencias
├── js/chat.js              Chatbot
├── js/utils.js             Utilidades
├── js/data/countries.js    Países, ediciones y secciones
├── js/data/fallback.js     Contenido de reserva
├── sw.js                   Caché offline y notificaciones
├── netlify/functions/      Proxy RSS y chatbot
└── netlify.toml
```
