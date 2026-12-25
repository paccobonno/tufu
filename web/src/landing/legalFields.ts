/** Identité de l'éditeur : nom, adresse et email sont indispensables, le reste s'affiche s'il est renseigné. */
export const LEGAL_FIELDS = ['name', 'form', 'address', 'rc', 'ice', 'director', 'email', 'phone', 'cndp'] as const
export type Legal = Partial<Record<(typeof LEGAL_FIELDS)[number], string>>
