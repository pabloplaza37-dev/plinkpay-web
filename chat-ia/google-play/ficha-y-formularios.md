# Chat IA: Imágenes — Ficha de Google Play y formularios

Copia y pega estas respuestas en Google Play Console.

---

## 1. Datos básicos de la ficha

| Campo | Qué poner |
|---|---|
| Nombre de la app (máx. 30) | `Chat IA: Imágenes` |
| Descripción corta (máx. 80) | Archivo `descripcion-corta.txt` (70 caracteres) |
| Descripción completa (máx. 4000) | Archivo `descripcion-larga.txt` (unos 2.460 caracteres) |
| Icono (512×512 PNG) | `icono-512.png` |
| Gráfico destacado (1024×500 PNG) | `grafico-destacado-1024x500.png` |
| Capturas de teléfono (1080×1920 PNG) | Carpeta `capturas/` (las 6, en orden) |
| Idioma predeterminado | Español (España) – es-ES |
| Email de contacto | pabloplaza37@gmail.com |
| Política de privacidad (URL) | https://pabloplaza37-dev.github.io/plinkpay-web/chat-ia/privacidad.html |

## 2. Categoría

- **Tipo:** Aplicación
- **Categoría recomendada:** **Productividad** (es donde están las apps de chat con IA y la gente las busca ahí).
  Alternativa válida: *Arte y diseño*, si prefieres destacar el generador de imágenes.
- **Etiquetas** (si te las pide): Inteligencia artificial, Chat, Generador de imágenes, Arte, Productividad.

## 3. Contenido de la aplicación (sección “Política › Contenido de la aplicación”)

### Política de privacidad
Pega la URL de arriba.

### Acceso a la aplicación
**Toda la funcionalidad está disponible sin acceso especial** (no hay inicio de sesión).

### Anuncios
**No, mi aplicación no contiene anuncios.**

### Clasificación de contenido (cuestionario IARC)
- Correo: el tuyo. Categoría: **“Todas las demás tipos de aplicaciones”** (utilidad / productividad / comunicación).
- Violencia, sexo, lenguaje malsonante, drogas, apuestas, miedo: **No** a todo.
- ¿Los usuarios pueden interactuar o intercambiar contenido entre ellos? **No** (cada persona solo habla con la IA; no hay chat entre usuarios).
- ¿Comparte la ubicación del usuario? **No**.
- ¿Permite compras digitales? **No**.
- ¿Es un navegador web o un buscador? **No** (solo muestra resultados resumidos dentro del chat).
- Si pregunta por **contenido generado por IA**: **Sí**, la app genera texto e imágenes con IA, tiene filtro de seguridad activado (`safe=true` en imágenes e instrucciones de seguridad en el chat) y botón 🚩 para reportar.
- Resultado esperado: **PEGI 3 o PEGI 12** (lo decide IARC automáticamente según tus respuestas).

### Público objetivo
- Edades: marca **18 años o más** (recomendado: las apps de IA generativa dirigidas a menores tienen requisitos extra).
- ¿Puede atraer a niños? **No**.

### Seguridad de los datos (formulario “Data safety”)

**Pregunta 1 – ¿Tu app recoge o comparte algún tipo de dato de usuario obligatorio?** → **Sí**
(Lo que escribes sale del móvil hacia Pollinations.ai para generar la respuesta, y eso Google lo considera “recogida”.)

**Pregunta 2 – ¿Todos los datos se cifran en tránsito?** → **Sí** (todo va por HTTPS).

**Pregunta 3 – ¿Ofreces una forma de que los usuarios soliciten que se eliminen sus datos?** → **No**
(No hay cuentas ni servidor propio. Los datos guardados en el móvil se borran desde Ajustes o desinstalando.)

**Tipos de datos — marca SOLO estos:**

| Categoría › Tipo | ¿Recogido? | ¿Compartido? | ¿Efímero? | ¿Obligatorio? | Finalidad |
|---|---|---|---|---|---|
| Mensajes › **Otros mensajes en la app** (lo que escribes a la IA) | Sí | No | No | Obligatorio | Funcionalidad de la app |
| Actividad en la app › **Historial de búsqueda en la app** (palabras clave de la búsqueda 🌐) | Sí | No | No | Opcional | Funcionalidad de la app |
| Actividad en la app › **Otro contenido generado por el usuario** (descripciones de imágenes) | Sí | No | No | Obligatorio | Funcionalidad de la app |

- **Compartido = No** porque Pollinations.ai, Google Noticias y Wikipedia actúan como servicios que usa la app para darte la respuesta (Google lo trata como “proveedor de servicios”, que no cuenta como compartir).
- **NO** marques: nombre, email, ubicación, contactos, fotos, identificadores del dispositivo, información financiera, salud, etc. La app no los toca. El apodo se queda en el móvil.

### Otras declaraciones
- Apps de noticias: **No** (no es una app de noticias).
- Apps de Gobierno: **No**. Funciones financieras: **No**. Salud: **No**.
- Permisos de fotos/vídeos: **no aplica** (la app NO pide READ_MEDIA_IMAGES; guarda en la galería sin permisos en Android 10+).
- ID de publicidad: **No** usa el ID de publicidad.

## 4. Detalles técnicos (por si te los piden)

| Dato | Valor |
|---|---|
| ID de la aplicación | `com.paolo3.chatia` |
| Versión | 1.0.0 (código 1) |
| targetSdk | 37 (Google Play exige 36 o superior desde el 31/08/2026) |
| minSdk | 26 (Android 8.0) |
| Permisos | Internet; guardar en galería solo en Android 8–9 |
