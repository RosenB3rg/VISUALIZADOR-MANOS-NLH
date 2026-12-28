# River — Visualizador de manos NLH

Aplicación web para importar y revisar historiales de cash game de GGPoker. Usa Supabase para cuentas y sincronización de grupos, y Vercel para publicar el sitio.

## Funciones

- Registro e inicio de sesión con email y contraseña.
- Grupos con invitación por código: todos sus miembros pueden ver las manos y resultados de los demás.
- Chat compartido en tiempo real, con mensajes que pueden enlazar directamente a una mano del grupo.
- Marcadores compartidos por mano (Para estudiar, Mal jugada y Bien jugada) y notas individuales visibles para todo el grupo.
- Análisis educativo de manos con Gemini, bajo demanda y sin enviar nombres ni guardar las respuestas; incluye la mejor combinación hecha por Hero en cada calle.
- Perfiles privados del grupo con nick de GGPoker, avatar y estadísticas de juego.
- VPIP/PFR por acciones preflop de Hero, BB/100 (ciegas grandes netas por 100 manos) y posiciones con mayor/menor profit en las manos atribuidas a cada usuario; una mano compartida puede contar para varios perfiles sin repetirse en el grupo.
- Filtro de dashboard por perfil o vista agregada del grupo.
- Filtro de resultados y manos por día, semana, mes o año.
- Filtro de manos por tamaño máximo de mesa, según el encabezado del historial (por ejemplo, 6-max o 9-max).
- Gráfica de profit acumulado en Sesiones, sincronizada con el perfil y período seleccionados.
- Tema claro/oscuro con preferencia guardada en el navegador.
- Sincronización en vivo de manos nuevas entre los miembros del grupo.
- Importación de historiales `.txt` y `.zip` en lotes, con conteo de nuevas, duplicadas y bloques no interpretados; replay calle por calle con rivales identificados por posición y fichas visuales en las apuestas.
- Tablas de referencia first-in para cash 6-max a 100bb; son aproximaciones, no rangos de solver.
- Las manos importadas se guardan una sola vez en el grupo y pueden atribuirse a varios perfiles; cada usuario solo puede borrar su propia atribución.

## Configuración de Supabase

1. Crea un proyecto en Supabase.
2. En **SQL Editor**, ejecuta el contenido de [`supabase/schema.sql`](./supabase/schema.sql). Crea perfiles, grupos, tablas, políticas RLS y las funciones de invitación.
3. En la configuración de **Authentication**, habilita el proveedor Email.
4. Copia la URL del proyecto y la clave pública **publishable/anon** desde la configuración de API. Nunca uses ni compartas la clave `service_role`.

## Desarrollo local

Necesitas Node.js 18 o superior.

1. Instala dependencias: `npm install`.
2. Copia `.env.example` como `.env.local` y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
3. Ejecuta `npm run dev`.

Las manos importadas en la versión local anterior permanecen en el navegador. Al entrar al grupo aparecerá un botón para sincronizarlas con tu perfil.

## Publicación en Vercel

Importa el proyecto en Vercel y configura:

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variables:** `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, con los valores del proyecto Supabase.

Después de guardar las variables, vuelve a desplegar. En Supabase, configura las URLs permitidas de Authentication para incluir el dominio de Vercel.

## Uso compartido

Cada persona crea una cuenta. Una crea el grupo y comparte el código de invitación; la otra lo ingresa al iniciar sesión. El selector muestra las manos de un solo perfil por vez y abre por defecto el perfil de quien inició sesión; no hay una vista que mezcle las manos de todos. Si alguien importa una mano que otro miembro ya compartió, no se duplica en la lista del grupo; se conserva aparte la versión subida por cada perfil para mostrar su resultado y sus acciones reales.

El resumen, el gráfico y el análisis de IA usan únicamente las manos subidas por el perfil seleccionado. Los duplicados se detectan por perfil: un ID subido por otro miembro no impide que este miembro importe y analice su propia versión. La base usa Row Level Security: solo miembros del mismo grupo pueden leer sus manos y cada perfil solo puede quitar sus propias cargas. Compartí el código de invitación únicamente con quienes quieras sumar al grupo.

### Habilitar el chat en un proyecto existente

Si el proyecto de Supabase ya estaba creado antes de agregar el chat, ejecuta [`supabase/chat-migration.sql`](./supabase/chat-migration.sql) una vez desde **SQL Editor**. La migración crea la tabla de mensajes, sus políticas de acceso y activa la sincronización en tiempo real. En instalaciones nuevas, `schema.sql` ya incluye estos cambios.

### Habilitar perfiles en un proyecto existente

Ejecuta [`supabase/profile-migration.sql`](./supabase/profile-migration.sql) desde **SQL Editor** para agregar los nicks de GGPoker y configurar el almacenamiento privado de avatares. Los perfiles y sus fotos solo son visibles para miembros del mismo grupo.

Para que una misma mano pueda atribuirse a más de un miembro sin duplicarse en la lista compartida, ejecuta [`supabase/hand-ownership-migration.sql`](./supabase/hand-ownership-migration.sql) una vez desde **SQL Editor** antes de desplegar esta versión. La migración conserva las atribuciones existentes y prepara la limpieza individual. VPIP/PFR usan las acciones preflop de Hero; profit y posición se calculan con las manos subidas por cada cuenta. El nick de GGPoker del perfil es opcional e informativo. Los avatares aceptan JPG, PNG o WebP de hasta 2 MB.

Para que cada perfil conserve su propia versión de una mano con el mismo ID, ejecuta [`supabase/hand-upload-perspective-migration.sql`](./supabase/hand-upload-perspective-migration.sql) desde **SQL Editor** antes de desplegar el frontend actualizado. La migración conserva el historial canónico del grupo y crea copias individuales para las cargas originales. Las cargas antiguas que se atribuyeron a otros perfiles no guardaron su versión original: cada perfil afectado debe volver a importar su historial para recuperar sus resultados correctos. Las próximas importaciones guardarán la perspectiva individual y no duplicarán el ID en la lista general. Si usas análisis con Gemini, vuelve a desplegar `analyze-hand` para que también lea la versión del perfil seleccionado.

Para agregar marcadores y notas compartidas a un proyecto existente, ejecuta [`supabase/hand-annotations-migration.sql`](./supabase/hand-annotations-migration.sql) desde **SQL Editor** antes de desplegar el frontend actualizado. Cada miembro puede editar sus propias anotaciones; todo el grupo puede leerlas.

### Habilitar análisis con Gemini

1. Crea una clave de Gemini API en Google AI Studio. La suscripción de Gemini Pro no necesariamente incluye cuota de API; la disponibilidad y los límites gratuitos dependen de Google y pueden cambiar.
2. Instala y autentica Supabase CLI, y vincula el proyecto:
   ```sh
   supabase login
   supabase link --project-ref TU_PROJECT_REF
   ```
3. Guarda `GEMINI_API_KEY` como secreto de la Edge Function desde el dashboard de Supabase (**Edge Functions → Secrets**) o con `supabase secrets set`. No la agregues a `.env`, al frontend ni al repositorio. `GEMINI_MODEL` es opcional; por defecto se usa `gemini-3.5-flash-lite`.
4. Despliega la función:
   ```sh
   supabase functions deploy analyze-hand
   ```

El botón aparece en la revisión de cada mano. La función valida la sesión y el acceso al grupo mediante RLS, obtiene la mano y envía a Gemini una versión sin nombres, identificador ni fecha. La respuesta se muestra en pantalla y no se guarda. Es feedback orientativo, no un análisis de solver; el uso está sujeto a las cuotas y condiciones del proveedor. En el nivel gratuito, Google indica que puede usar las entradas y respuestas para mejorar sus productos; revisa sus términos antes de enviar historiales.
