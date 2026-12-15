/** Datos para la privacidad, las condiciones y la ayuda.
 *
 * BORRADOR: rellena OWNER y CONTACT_EMAIL antes de abrir la app a gente de
 * fuera, y pide a alguien que sepa de protección de datos que lo revise.
 * Si cambias el texto de las condiciones o la privacidad, sube
 * TERMS_VERSION: queda guardada en cada cuenta nueva al darse de alta. */
export const TERMS_VERSION = '2026-12-15'
export const OWNER = '[TITULAR: nombre y apellidos o empresa, NIF y dirección]'
export const CONTACT_EMAIL = '[EMAIL DE CONTACTO]'

export const LEGAL_IS_DRAFT = OWNER.startsWith('[') || CONTACT_EMAIL.startsWith('[')

export type LegalPageId = 'privacidad' | 'condiciones' | 'ayuda'

/** Página de ?pagina= en la URL, si es una de las nuestras. */
export function legalPageFromUrl(): LegalPageId | null {
  try {
    const p = new URLSearchParams(window.location.search).get('pagina')
    return p === 'privacidad' || p === 'condiciones' || p === 'ayuda' ? p : null
  } catch {
    return null
  }
}

export function legalHref(page: LegalPageId) {
  return `${window.location.pathname}?pagina=${page}`
}
