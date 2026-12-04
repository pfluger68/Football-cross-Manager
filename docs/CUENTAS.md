# Cuentas y guardado en la nube: guía de configuración

El juego ya trae el código para iniciar sesión con **Google** o con **email y contraseña**, y para guardar
la partida en la nube (se sincroniza sola unos segundos después de cada cambio).
Sólo falta conectar los servicios. Todo es **gratis** para empezar. Tiempo estimado: 30 minutos.

Mientras no se configure, el juego funciona igual que siempre, guardando sólo en el dispositivo.

---

## Paso 1: publicación en Vercel ✅ (ya hecho)

El juego está publicado en Vercel (plan Hobby, gratis) y se vuelve a publicar solo con cada cambio.
En los pasos de abajo, donde dice **TU-DIRECCION**, usá la dirección del proyecto en Vercel
: `https://football-cross-manager.vercel.app/`.

## Paso 2: crear el proyecto en Supabase

1. Entrá a <https://supabase.com> y creá una cuenta (podés usar tu cuenta de GitHub).
2. **New project**: nombre `football-cross-manager`, elegí una contraseña de base de datos (guardala) y la región más cercana (por ejemplo, São Paulo).
3. Cuando esté listo, andá a **SQL Editor → New query**, pegá el contenido del archivo
   [`supabase/migrations/001_saves.sql`](../supabase/migrations/001_saves.sql) y tocá **Run**.
   Esto crea la tabla de partidas con seguridad: cada usuario sólo puede ver la suya.
   Después hacé lo mismo con [`supabase/migrations/002_save_backups.sql`](../supabase/migrations/002_save_backups.sql):
   crea la tabla de **copias de seguridad** (una por día, las últimas 3 de cada usuario, comprimidas).
   Si ya tenías el proyecto creado, alcanza con correr sólo este segundo archivo.
   Y lo mismo con [`supabase/migrations/003_reports.sql`](../supabase/migrations/003_reports.sql): crea la tabla
   **reports**, donde llegan los problemas e ideas que mandan los jugadores desde Ajustes
   (los ves en **Table Editor → reports**).
   Y por último [`supabase/migrations/004_event_scores.sql`](../supabase/migrations/004_event_scores.sql): crea la
   tabla **event_scores** con los puntajes de los eventos semanales (rankings de amigos y global).
4. Andá a **Authentication → URL Configuration**:
   - **Site URL:** `TU-DIRECCION` (la de Vercel).
   - **Redirect URLs:** agregá esa misma dirección (y `http://localhost:5173/` si vas a probar en tu PC).
5. Andá a **Project Settings → API** y copiá dos datos: **Project URL** y la clave **anon public**.

## Paso 3: activar "Continuar con Google"

1. Entrá a <https://console.cloud.google.com> con tu cuenta de Google y creá un proyecto nuevo (`Football Cross Manager`).
2. **APIs & Services → OAuth consent screen**: tipo **External**, nombre de la app, tu email de soporte. Guardá.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Tipo: **Web application**.
   - **Authorized redirect URIs:** pegá la dirección que muestra Supabase en
     **Authentication → Providers → Google** (tiene la forma `https://TU-PROYECTO.supabase.co/auth/v1/callback`).
4. Copiá el **Client ID** y el **Client secret**.
5. En Supabase: **Authentication → Providers → Google** → activalo y pegá el Client ID y el Client secret. Guardá.

## Paso 4: conectar el juego con Supabase

1. En Vercel, abrí el proyecto **football-cross-manager → Settings → Environment Variables** y agregá:
   - `VITE_SUPABASE_URL` = el Project URL del paso 2.
   - `VITE_SUPABASE_ANON_KEY` = la clave anon public del paso 2.
   (La clave "anon" es pública por diseño; la seguridad la dan las reglas de la base.)
2. En **Deployments**, tocá los tres puntos del último despliegue → **Redeploy**.

¡Listo! Al abrir el juego aparece la pantalla de inicio de sesión.

---

## Cómo funciona

- **Una partida por cuenta.** Se guarda en el dispositivo y en la nube.
- **Varios dispositivos:** al iniciar sesión se usa la copia más nueva (nube o dispositivo).
- **Jugar sin cuenta:** sigue disponible; la partida queda sólo en ese dispositivo. Desde Ajustes podés iniciar sesión después y tu partida se sube a la nube.
- **Cerrar sesión:** sube la partida y la quita del dispositivo (queda segura en la nube).
- **Borrar partida** (Ajustes) también la borra de la nube.

## Límites del plan gratis de Supabase

Hasta 50.000 usuarios activos por mes y 500 MB de base de datos (una partida ocupa ~300 KB,
unas 1.500 partidas). Para más, el plan Pro cuesta ~25 USD/mes. Más adelante se puede guardar la partida
comprimida para que entren muchas más.

## Importante para el futuro modo online

Hoy la partida se calcula en el dispositivo, así que alguien con conocimientos podría modificar la suya.
No afecta a nadie más porque cada uno juega su propia liga. En el **modo online** (Fase 3) el servidor
calculará los partidos y validará el dinero, las pujas y las alineaciones.
