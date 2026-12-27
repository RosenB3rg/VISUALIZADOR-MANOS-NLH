# River — Visualizador de manos NLH

Aplicación web para importar y revisar historiales de cash game de GGPoker. Usa Supabase para cuentas y sincronización de grupos, y Vercel para publicar el sitio.

## Funciones

- Registro e inicio de sesión con email y contraseña.
- Grupos con invitación por código: todos sus miembros pueden ver las manos y resultados de los demás.
- Filtro de dashboard por perfil o vista agregada del grupo.
- Filtro de resultados y manos por día, semana, mes o año.
- Tema claro/oscuro con preferencia guardada en el navegador.
- Sincronización en vivo de manos nuevas entre los miembros del grupo.
- Importación de historiales `.txt` y `.zip`, replay calle por calle y fichas visuales en las apuestas.
- Tablas de referencia first-in para cash 6-max a 100bb; son aproximaciones, no rangos de solver.
- Las manos importadas se guardan en el grupo; cada usuario solo puede borrar sus propias manos.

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

Cada persona crea una cuenta. Una crea el grupo y comparte el código de invitación; la otra lo ingresa al iniciar sesión. Dentro del grupo, el selector de perfiles permite ver el dashboard de cada miembro o el total compartido.

La base usa Row Level Security: solo miembros del mismo grupo pueden leer sus manos y cada perfil solo puede borrar las que subió. Compartí el código de invitación únicamente con quienes quieras sumar al grupo.
