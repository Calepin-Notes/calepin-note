/** Families of base components the catalogue lays out in every theme (`DesignSample`). */
export const designSampleNames = ['buttons', 'fields', 'choices', 'badges', 'messages', 'cards'] as const

export type DesignSampleName = (typeof designSampleNames)[number]
