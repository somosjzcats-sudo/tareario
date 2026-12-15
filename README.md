# Tareario 🏠✨

App web adaptable (funciona bien en móvil y en PC) para repartir las tareas
del hogar entre los miembros de cada familia, marcarlas como hechas, cambiar de
responsable cuando haga falta, ganar estrellas ⭐ que se canjean por premios
y llenar juntos un tarro común, y ver estadísticas de cómo va cada uno.
Cualquiera puede crear su hogar desde la portada e invitar a los suyos.

> **Código privado.** Todos los derechos reservados (ver `LICENSE`).

- En **móvil**: navegación por pestañas abajo, pensada para marcar tareas
  como hechas rápido durante el día.
- En **pantallas grandes (PC/tablet)**: menú lateral fijo y listas en varias
  columnas, pensado para gestionar el catálogo (añadir, editar, pausar o
  borrar tareas) cómodamente desde **Ajustes**.

## Cómo está pensada

- **Catálogo de tareas** (`src/data/tasks.ts`): todas las tareas de
  `lista de tareas.txt`, con una duración estimada en minutos, su frecuencia
  (diaria/semanal/mensual) y cuántas veces se repite en el periodo.
  - `F2` / `F3` en el listado original = la tarea se repite 2 o 3 veces
    dentro de esa semana/mes (`timesPerPeriod`).
  - `/2`, `/3`, `/6` en tareas mensuales = se hace cada 2, 3 o 6 meses, no
    todos los meses (`intervalMonths`).
  - Una tarea puede fijarse a un día concreto de la semana (o "fin de
    semana") desde **Ajustes** — útil para cosas como cambiar las sábanas,
    que siempre hacéis sábado o domingo (`fixedDay`).
  - Los minutos son una estimación mía razonable — corrígelos en **Ajustes**
    en cuanto tengáis una idea más real; el reparto futuro se recalcula solo
    con los valores nuevos.
- **Reparto automático** (`src/lib/schedule.ts`):
  - Decide primero en qué día cae cada tarea (respetando los días fijos).
  - Después asigna **por habitación y día completo**: si un día tocan varias
    tareas de la misma sala (p.ej. 4 tareas del salón, o la cocina diaria +
    la cocina semanal a fondo ese mismo día), todas van a la misma persona —
    no tiene sentido que uno limpie la mesa y otro el polvo.
  - El objetivo de equilibrio es **semanal, no diario**: cada semana (de
    lunes a domingo) se intenta que los minutos totales asignados a cada uno
    sean lo más parecidos posible, en vez de forzar que cada día concreto
    esté 50/50 (más difícil y menos realista).
  - El reparto futuro **se recalcula solo** en cuanto añades, editas o
    borras una tarea — ya no hace falta pulsar un botón (aunque sigue
    existiendo "Forzar regeneración ahora" en Ajustes por si acaso).
- **Estrellas y premios** (`src/lib/stars.ts`, pantalla **Premios**):
  gamificación solo positiva, sin castigos.
  - Cada tarea hecha da estrellas según su tamaño: rápida (hasta 10 min)
    1 ⭐, media (hasta 30 min) 2 ⭐, grande 3 ⭐. Hacer una tarea que era del
    otro suma +1 ⭐ de «gracias». Cada hábito marcado da 1 ⭐ y cada
    puntual terminada las estrellas que se le pusieron al crearla (3 por
    defecto). Una tarea perdida no quita nada.
  - Las estrellas se gastan en la **tienda de premios**, que cada hogar
    llena con los suyos (hay ideas sugeridas). Lo canjeado queda «por
    disfrutar» hasta que se marca como disfrutado.
  - Todo lo que ganáis los dos llena el **tarro de casa**, una meta común
    (p. ej. 300 ⭐ = cena en el japonés). Al llenarse, se celebra y se elige
    otra.
  - **Racha**: días seguidos con todas tus tareas hechas. Un día malo por
    semana lo salva el comodín 🧊, y los días de vacaciones la dejan en
    pausa. Cada 7 días de racha y cada 25 tareas hechas ganas un **cofre
    sorpresa** (estrellas extra o un premio pequeño gratis).
  - Lo ganado se calcula a partir del historial desde el día de estreno;
    solo se guardan aparte los premios, los canjes, los cofres y el tarro
    (en `app_config`, como el resto de secciones nuevas: no hace falta SQL).
  - El reparto se queda siempre en 50/50 por minutos a la semana: ya no hay
    ajuste por «semana floja».
- **Hogares** (`supabase/migration_multihogar.sql`): la base de datos ya
  está preparada para varios hogares. Cada fila de `tasks`, `occurrences` y
  `app_config` lleva su `household_id`, y las reglas de Supabase (RLS)
  hacen que cada cuenta solo vea y cambie su hogar. Los miembros de un
  hogar están en `members` (los ids `zaira` y `jef` se conservan) y los
  superadmins en `platform_admins`, que pueden leer todos los hogares. La
  app filtra siempre por el hogar de quien entra.
- **Vacaciones** (Ajustes): esos días no hay tareas de casa para nadie. Las
  semanales se mueven a otro día libre de la semana y las mensuales al
  primer día libre después; nada de esos días cuenta como perdido.
- **Login real** (Supabase Auth): cada persona tiene su propia cuenta
  (email + contraseña) en vez de simplemente "tocar quién eres" — necesario
  en cuanto configuráis Supabase, ver más abajo.
- **Compartido entre dispositivos**: los datos se guardan en Supabase (base
  de datos gratuita en la nube) para que tu pareja y tú veáis lo mismo desde
  el móvil y el PC. Si no configuras Supabase, la app funciona igual pero en
  "modo demo" guardando los datos solo en el dispositivo (localStorage), y
  sin pedir login (solo tiene sentido para probarla tú solo).

## Puesta en marcha local

```bash
npm install
npm run dev
```

Abre la URL que te indique (normalmente http://localhost:5173).

## 1. Configurar Supabase (para compartir el calendario entre los dos)

1. Crea una cuenta gratuita en [supabase.com](https://supabase.com) y un
   proyecto nuevo (elige la región más cercana, p.ej. Frankfurt).
2. En el proyecto, ve a **SQL Editor > New query**, pega el contenido de
   [`supabase/schema.sql`](supabase/schema.sql) y ejecútalo (▶ Run). Esto
   crea las tablas `tasks`, `occurrences` y `app_config`, con las políticas
   de seguridad (RLS) que exigen estar autenticado para leer o escribir.
   - Si ya tenías un proyecto de una versión anterior (sin login), usa en su
     lugar [`supabase/migration_auth.sql`](supabase/migration_auth.sql): añade
     la columna que falta y actualiza las políticas para exigir login, sin
     borrar tus datos.
3. Ve a **Project Settings > API** y copia:
   - **Project URL** → `VITE_SUPABASE_URL` (solo la URL base, sin `/rest/v1`
     al final, algo como `https://xxxxx.supabase.co`)
   - **anon public key** → `VITE_SUPABASE_ANON_KEY`
4. Copia `.env.example` como `.env.local` y pega esos dos valores.
5. Crea las dos cuentas (una por persona) en **Authentication > Users > Add
   user**, con el email y contraseña que vayáis a usar cada uno. Después,
   para cada usuario, edítalo y en **User Metadata** añade:
   ```json
   { "person": "zaira" }
   ```
   o `{ "person": "jef" }` según corresponda — esto es lo que le dice a la
   app "quién ha iniciado sesión". También hay plantillas SQL comentadas
   para hacer esto mismo dentro de `supabase/migration_auth.sql`.
6. Con las cuentas ya creadas, pega y ejecuta también
   [`supabase/migration_multihogar.sql`](supabase/migration_multihogar.sql)
   en el SQL Editor. Crea vuestro hogar, os añade como miembros (y como
   superadmins de la app) y hace que cada cuenta solo vea los datos de su
   hogar.
7. Ejecuta también [`supabase/migration_fase4.sql`](supabase/migration_fase4.sql)
   (invitaciones y hogares piloto). En Authentication › URL Configuration,
   pon la dirección de la app publicada como Site URL, para que los enlaces
   de confirmación de cuenta lleven a la app.
8. Ejecuta también [`supabase/migration_fase5a.sql`](supabase/migration_fase5a.sql)
   (crear tu propio hogar sin código, borrar la cuenta o el hogar). Para que
   lleguen los emails de confirmar la cuenta y de recuperar la contraseña a
   cualquiera, configura un SMTP propio en Authentication › Emails › SMTP
   Settings (el de Supabase solo manda a los miembros del equipo del
   proyecto, y pocos por hora).
9. Reinicia `npm run dev`. La primera vez que el admin de un hogar entra,
   elige sus tareas del catálogo.

> Con Supabase configurado, la app **exige iniciar sesión** — nadie puede
> ver ni tocar el calendario sin una cuenta de ese hogar.

## 2. Publicar en Cloudflare Pages

1. En Cloudflare: **Workers & Pages › Create application ›** (enlace a
   **Pages**) **› Import an existing Git repository › GitHub**, y elige este
   repositorio (puede ser privado).
2. Production branch `main`, preset **Vite**, build `npm run build`, salida
   `dist`.
3. Variables de entorno: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. Cada `push` a `main` publica la web; cada PR tiene su propia web de
   prueba. `public/_headers` añade cabeceras de seguridad.
5. En Supabase › Authentication › URL Configuration, pon la dirección de la
   web en **Site URL** y añádela a **Redirect URLs** con `/**` al final.
6. Desde el móvil, abre la web y usa "Añadir a pantalla de inicio" (PWA).

El nombre que ve la gente está en `src/lib/brand.ts` (y en `index.html` y
`public/manifest.webmanifest`). Los datos del titular y el email de contacto
de la privacidad y las condiciones están en `src/lib/legal.ts`.

## Uso del día a día

- **Hoy**: tus tareas de hoy con check ✅, y las de los demás para que veáis
  la carga de todos. El botón 🔁 cambia el responsable de una tarea concreta
  (útil si os intercambiáis un turno).
- **Semana**: calendario semanal desplegable, día a día, con el reparto de
  minutos de cada uno.
- **Premios** (en Más, o tocando tus ⭐ en Hoy): monedero, tienda, tarro
  común, cofres y lo que queda por disfrutar.
- **Stats**: estrellas, racha, % de tareas completadas, insignias,
  minutos asignados esta semana a cada uno y la evolución de minutos
  completados de los últimos 14 días.
- **Ajustes**: aquí gestionáis el catálogo completo — **+ Nueva tarea** para
  añadir una tarea (sala, título, detalle, frecuencia, veces por periodo,
  cada cuántos meses si aplica, minutos, día fijo opcional), el lápiz ✏️
  para editar cualquier campo de una existente, y 🗑️ para borrarla (pide
  confirmación porque también borra su historial). También podéis
  pausar/activar tareas sin borrarlas y cerrar sesión.
- **Miembros del hogar** (Ajustes): los admins añaden a más gente (peques,
  abuelos…) con su emoji, color y papel (👑 admin, 🧑 adulto, 🧒 peque) y
  eligen cuánto entra cada uno en el reparto (completa, media, un poquito o
  nada). Los perfiles sin cuenta se usan desde el móvil de un adulto
  (Ajustes › Cuenta › ¿Quién usa la app ahora?). Los canjes de los peques
  esperan el sí de un admin; si dice que no, recuperan sus estrellas.
- **Invitaciones** (Ajustes › Miembros, en «📨 Invitar»): un código de un solo
  uso (y un enlace) para que alguien cree su cuenta y entre en vuestro hogar,
  como un perfil que ya existe o como alguien nuevo.
- **Hogares piloto** (Ajustes › Superadmin, solo para superadmins): crear un
  hogar para amigos y ver cómo va cada uno. Su admin entra con el código y
  elige sus tareas del catálogo; luego puede añadir más con «📚 Añadir tareas
  del catálogo».
- **Tus datos** (Ajustes): descargar todos los datos del hogar en un
  archivo, borrar tu cuenta o (admins) el hogar entero.
- **Portada, privacidad, condiciones y ayuda**: `?pagina=privacidad`,
  `?pagina=condiciones` y `?pagina=ayuda`.
- **Ausencias** (Ajustes): cuando alguien no está unos días, sus tareas
  pasan a los demás y no le cuenta nada como perdido.

## Estructura del proyecto

```
src/
  data/tasks.ts        catálogo de tareas (semilla inicial)
  lib/types.ts          tipos
  lib/schedule.ts        algoritmo de reparto/generación de ocurrencias
  lib/stars.ts           estrellas, tienda, tarro, rachas con comodín y cofres
  lib/gamification.ts    estadísticas: cumplimiento, rachas, insignias, tareas perdidas
  lib/store.ts            acceso a datos (Supabase o localStorage)
  context/               estado global (login, perfil activo, datos)
  components/             pantallas y piezas de UI
supabase/schema.sql        esquema SQL para Supabase (proyecto nuevo)
supabase/migration_auth.sql  migración para proyectos ya existentes (añade login)
supabase/migration_multihogar.sql  hogares, miembros, superadmins y reglas por hogar
supabase/migration_fase4.sql       invitaciones, crear hogares piloto y resumen de hogares
supabase/migration_fase5a.sql      crear tu hogar, borrar cuenta u hogar, límite contra abusos
public/_headers               cabeceras de seguridad (Cloudflare Pages)
```
