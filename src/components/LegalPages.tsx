import type { ReactNode } from 'react'
import { APP_NAME } from '../lib/brand'
import { CONTACT_EMAIL, LEGAL_IS_DRAFT, OWNER, TERMS_VERSION, legalHref, type LegalPageId } from '../lib/legal'

function H({ children }: { children: ReactNode }) {
  return <h2 className="text-base font-bold mt-6 mb-1.5" style={{ fontFamily: 'var(--font-heading)' }}>{children}</h2>
}
function P({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed mb-2">{children}</p>
}
function Li({ children }: { children: ReactNode }) {
  return <li className="text-sm leading-relaxed mb-1">{children}</li>
}

const mail = <a className="underline" href={CONTACT_EMAIL.startsWith('[') ? undefined : `mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>

function Privacy() {
  return (
    <>
      <P>Aquí te contamos qué datos guarda {APP_NAME}, para qué y qué puedes hacer con ellos. Lo hemos escrito para que se entienda.</P>
      <H>Quién es responsable</H>
      <P>{OWNER}. Para cualquier duda sobre tus datos escríbenos a {mail}.</P>
      <H>Qué datos guardamos</H>
      <ul className="list-disc pl-5 mb-2">
        <Li><strong>Tu cuenta:</strong> tu email y tu contraseña (guardada cifrada; nadie puede leerla).</Li>
        <Li><strong>Tu hogar:</strong> el nombre y el emoji del hogar, y de cada miembro el nombre o apodo, el emoji, el color y su papel (admin, adulto o peque).</Li>
        <Li><strong>Lo que hacéis en la app:</strong> tareas, quién hizo cada una y cuándo, hábitos, estrellas, premios, menú, recetas, lista de la compra, actividades, ausencias y vacaciones, y las notas que escribáis.</Li>
        <Li><strong>En tu dispositivo:</strong> la app guarda en el navegador tu sesión y quién la está usando. No usamos cookies de publicidad ni de seguimiento.</Li>
      </ul>
      <P>No pidas ni escribas datos que no hagan falta: con un apodo para cada peque basta. No pongas datos de salud ni otros datos sensibles en las notas.</P>
      <H>Para qué los usamos</H>
      <P>Solo para que la app funcione: repartir y recordar las tareas de tu hogar, enseñaros vuestro progreso y dejaros entrar. No los vendemos, no hacemos publicidad con ellos y no los compartimos con nadie salvo los proveedores técnicos de abajo. La base legal es el contrato que aceptas al darte de alta (nuestras condiciones).</P>
      <H>Peques</H>
      <P>Las cuentas son para mayores de 14 años. Los perfiles de peques los crea y gestiona una persona adulta del hogar, que es responsable de ellos y puede editarlos o borrarlos cuando quiera. Un peque menor de 14 años no debe tener cuenta propia.</P>
      <H>Quién nos ayuda a guardarlos</H>
      <ul className="list-disc pl-5 mb-2">
        <Li><strong>Supabase</strong>, la base de datos y las cuentas.</Li>
        <Li><strong>El alojamiento de la web</strong>, que sirve las páginas de la app.</Li>
        <Li><strong>Google Fonts</strong>, las tipografías (tu navegador las pide a Google).</Li>
        <Li><strong>El servicio de email</strong> con el que mandamos los correos de la cuenta (confirmar el alta, cambiar la contraseña).</Li>
      </ul>
      <P>Si alguno guarda datos fuera del Espacio Económico Europeo, lo hace con las garantías que exige la ley (cláusulas contractuales tipo de la Comisión Europea).</P>
      <H>Cuánto tiempo</H>
      <P>Mientras tengas la cuenta. Si borras tu cuenta o tu hogar desde Ajustes, se borra al momento. Las copias de seguridad técnicas pueden tardar unos días más en desaparecer.</P>
      <H>Tus derechos</H>
      <P>Puedes ver, corregir y borrar tus datos desde la propia app, y descargar todos los de tu hogar en Ajustes › Tus datos. También puedes pedirnos acceso, corrección, borrado, portabilidad, limitación u oposición escribiendo a {mail}. Si crees que no lo hemos hecho bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</P>
    </>
  )
}

function Terms() {
  return (
    <>
      <P>Al crear una cuenta en {APP_NAME} aceptas estas condiciones. Son cortas, léelas.</P>
      <H>Qué es {APP_NAME}</H>
      <P>Una app para repartir las tareas de casa entre los miembros de un hogar, con estrellas, premios, menú y lista de la compra. La ofrece {OWNER}.</P>
      <H>Ahora mismo está en pruebas</H>
      <P>{APP_NAME} es gratis mientras esté en pruebas. Puede cambiar, tener fallos o dejar de estar disponible un rato. Si algún día pasa a tener partes de pago, te avisaremos antes y nunca te cobraremos sin que lo aceptes.</P>
      <H>Tu cuenta y tu hogar</H>
      <ul className="list-disc pl-5 mb-2">
        <Li>Tienes que tener al menos 14 años para crear una cuenta.</Li>
        <Li>Cuida tu contraseña: lo que se haga con tu cuenta es responsabilidad tuya.</Li>
        <Li>Quien crea un hogar es su admin: puede invitar a otras personas, crear perfiles de peques y borrar el hogar.</Li>
        <Li>Lo que escribís en la app es vuestro. Solo lo usamos para que la app os funcione.</Li>
      </ul>
      <H>Qué no se puede hacer</H>
      <P>Usar la app para algo ilegal, para molestar a otras personas, para meter contenido ofensivo, para intentar entrar en hogares que no son tuyos o para sobrecargarla a propósito. Si pasa, podemos cerrar la cuenta.</P>
      <H>Darte de baja</H>
      <P>Puedes borrar tu cuenta o tu hogar cuando quieras desde Ajustes. Antes puedes descargar vuestros datos.</P>
      <H>Responsabilidad</H>
      <P>Ponemos todo el cuidado en que la app funcione y en guardar bien vuestros datos, pero se ofrece tal cual y no respondemos de daños indirectos por usarla o por no poder usarla, salvo en lo que la ley no permita excluir.</P>
      <H>Cambios y ley</H>
      <P>Si cambiamos estas condiciones te avisaremos en la app. Se rigen por la ley española.</P>
    </>
  )
}

function Help() {
  const qa: [string, ReactNode][] = [
    ['¿Cómo invito a alguien a mi hogar?', 'En Ajustes › Hogar pulsa «Invitar a un adulto con su propia cuenta» y pásale el código o el enlace (por WhatsApp, por ejemplo).'],
    ['¿Y los peques?', 'Créalos en Ajustes › Miembros. No necesitan cuenta: pueden usar la app desde el móvil de un adulto eligiendo su perfil. Sus canjes de premios esperan a que un adulto los apruebe.'],
    ['¿Cómo se reparten las tareas?', 'La app reparte los minutos de tareas de cada semana entre los miembros según el peso que les des en Ajustes › Miembros. Las tareas fijas siempre van a la misma persona.'],
    ['Nos vamos de vacaciones', 'Ponlas en Ajustes › Vacaciones: esos días no hay tareas de casa para nadie y nadie pierde la racha.'],
    ['He olvidado la contraseña', 'En la pantalla de entrar pulsa «¿Has olvidado la contraseña?» y te mandaremos un enlace por email.'],
    ['¿Puedo llevarme mis datos?', 'Sí: Ajustes › Tus datos › Descargar los datos del hogar. Es un archivo con todo.'],
    ['Quiero borrar mi cuenta', 'Ajustes › Tus datos › Borrar mi cuenta. Si eras la única cuenta del hogar, el hogar se borra entero.'],
  ]
  return (
    <>
      {qa.map(([q, a]) => (
        <details key={q} className="rounded-xl border px-3 py-2 mb-2" style={{ borderColor: 'var(--color-border)', background: 'var(--color-surface)' }}>
          <summary className="text-sm font-semibold cursor-pointer">{q}</summary>
          <p className="text-sm leading-relaxed mt-1.5 text-[color:var(--color-text-dim)]">{a}</p>
        </details>
      ))}
      <H>¿Algo no funciona o tienes una idea?</H>
      <P>Escríbenos a {mail}. Cuéntanos qué hacías, qué esperabas y qué ha pasado, y si puedes manda una captura.</P>
    </>
  )
}

const TITLES: Record<LegalPageId, string> = {
  privacidad: '🔒 Privacidad',
  condiciones: '📜 Condiciones de uso',
  ayuda: '🙋 Ayuda y contacto',
}

export function LegalLinks({ className = '' }: { className?: string }) {
  return (
    <nav className={`flex gap-3 justify-center flex-wrap text-xs text-[color:var(--color-text-dim)] ${className}`}>
      <a className="underline" href={legalHref('ayuda')}>Ayuda</a>
      <a className="underline" href={legalHref('privacidad')}>Privacidad</a>
      <a className="underline" href={legalHref('condiciones')}>Condiciones</a>
    </nav>
  )
}

export default function LegalPage({ page }: { page: LegalPageId }) {
  return (
    <div className="min-h-screen safe-top safe-bottom px-5 py-6 max-w-2xl mx-auto">
      <a href={window.location.pathname} className="text-sm font-semibold underline">← Volver a {APP_NAME}</a>
      <h1 className="text-2xl font-bold mt-4 mb-1" style={{ fontFamily: 'var(--font-heading)' }}>{TITLES[page]}</h1>
      {page !== 'ayuda' && <p className="text-xs text-[color:var(--color-text-dim)] mb-3">Versión del {TERMS_VERSION}</p>}
      {LEGAL_IS_DRAFT && page !== 'ayuda' && (
        <p className="text-xs rounded-lg px-3 py-2 mb-3" style={{ background: 'var(--color-surface-2)', color: 'var(--color-danger)' }}>
          Borrador: faltan los datos del titular y el email de contacto.
        </p>
      )}
      {page === 'privacidad' && <Privacy />}
      {page === 'condiciones' && <Terms />}
      {page === 'ayuda' && <Help />}
      <LegalLinks className="mt-8" />
    </div>
  )
}
