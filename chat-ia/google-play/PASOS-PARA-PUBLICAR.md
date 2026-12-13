# Cómo publicar "Chat IA: Imágenes" en Google Play (paso a paso, fácil)

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| `ChatIA-1.0.0.aab` | **El archivo que se sube a Google Play.** |
| `ChatIA-1.0.0.apk` | Para instalar la app en tu móvil y probarla (no se sube a Play). |
| `icono-512.png` | Icono de la ficha (512×512). |
| `grafico-destacado-1024x500.png` | Imagen grande de la cabecera de la ficha (1024×500). |
| `capturas/` | Las 6 capturas de pantalla (1080×1920). |
| `descripcion-corta.txt` | Texto corto de la ficha. |
| `descripcion-larga.txt` | Texto largo de la ficha. |
| `ficha-y-formularios.md` | Todas las respuestas de los formularios (seguridad de datos, clasificación…). |
| `privacidad.html` | Copia de la política de privacidad. |

---

## ⚠️ ANTES DE NADA: tu llave de firma (keystore)

La llave está en `chat-ia/keystore/`:
- `chatia-upload.jks` → **la llave**
- `keystore.properties` → **sus contraseñas**

👉 **Descarga esos 2 archivos y guárdalos en 2 sitios seguros** (por ejemplo, un pendrive y tu Google Drive personal).
- **NUNCA los pierdas**: sin ellos no podrás subir actualizaciones de la app.
- **NUNCA los compartas** ni los subas a GitHub ni a ninguna web pública.
- No están en GitHub a propósito (están en `.gitignore`). El ordenador en la nube donde se creó la app se borra solo: si no los descargas, se pierden.
- Si un día la perdieras, como usarás "Firma de apps de Google Play", podrás pedir a Google un cambio de llave desde Play Console (tarda unos días). Pero mejor no llegar a eso.

---

## Paso 1 — Publica la política de privacidad
1. Junta (merge) la rama de este trabajo con `main` en GitHub.
2. Abre esta dirección y comprueba que se ve la página:
   https://pabloplaza37-dev.github.io/plinkpay-web/chat-ia/privacidad.html
   (Si sale error 404, en GitHub ve a **Settings › Pages** y elige la rama `main`, carpeta `/ (root)`.)

## Paso 2 — Crea tu cuenta de desarrollador
1. Entra en https://play.google.com/console con tu cuenta de Google.
2. Paga la cuota única de **25 $** y verifica tu identidad (te pedirán DNI y un móvil).

## Paso 3 — Crea la app
1. Pulsa **"Crear aplicación"**.
2. Nombre: `Chat IA: Imágenes` · Idioma: **Español (España)** · Tipo: **Aplicación** · **Gratis**.
3. Acepta las casillas y pulsa **Crear**.

## Paso 4 — Rellena la ficha
1. Menú **"Ficha de Play Store principal"**.
2. Copia el texto de `descripcion-corta.txt` y `descripcion-larga.txt`.
3. Sube `icono-512.png`, `grafico-destacado-1024x500.png` y las 6 imágenes de `capturas/` (en orden: 01, 02, 03…).
4. Guarda.

## Paso 5 — Rellena "Contenido de la aplicación"
Abre `ficha-y-formularios.md` y copia las respuestas de cada apartado:
privacidad, acceso a la app, anuncios, clasificación de contenido, público objetivo y **seguridad de los datos**.

## Paso 6 — Prueba cerrada (obligatoria si tu cuenta es personal y nueva)
Google exige que **al menos 12 personas** prueben la app **durante 14 días seguidos** antes de poder publicarla para todo el mundo.
1. Menú **Probar y publicar › Pruebas › Prueba cerrada** › **Crear versión**.
2. Acepta **"Firma de apps de Google Play"** (recomendado).
3. Sube el archivo **`ChatIA-1.0.0.aab`**.
4. En "Notas de la versión" escribe: `Primera versión de Chat IA: chat con IA, generador de imágenes y búsqueda en Internet.`
5. En **Testers** crea una lista con los emails (Gmail) de 12 o más amigos o familiares.
6. Envíales el enlace de invitación que te da Play Console: tienen que **aceptar** y **instalar** la app.
7. Espera 14 días con los 12 apuntados (que no se den de baja).

## Paso 7 — Publica para todo el mundo
1. Pasados los 14 días, en **Panel** pulsa **"Solicitar acceso a producción"** y responde las preguntas sobre la prueba.
2. Cuando Google lo apruebe: **Producción › Crear versión**, usa el mismo `.aab` y pulsa **Revisar y publicar**.
3. Google revisa la app (normalmente de 1 a 7 días). ¡Y ya estará en Google Play! 🎉

## Probar la app en tu móvil (opcional)
1. Pasa `ChatIA-1.0.0.apk` a tu móvil Android.
2. Ábrelo y permite "instalar apps de origen desconocido" cuando te lo pida.
3. Si después instalas la versión de Google Play, desinstala antes esta (la firma será distinta).

## Para futuras actualizaciones
- Sube el número `versionCode` (1 → 2) y `versionName` (1.0.0 → 1.0.1) en `chat-ia/android/app/build.gradle`.
- Compila con `cd chat-ia && npx cap sync android && cd android && ./gradlew bundleRelease` (necesita la carpeta `keystore/`).
