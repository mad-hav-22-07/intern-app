import type { CompanyMeta, CompanyMetaMap } from './types'
import { META_A_L } from './a-l'
import { META_M_Z } from './m-z'

export type { CompanyMeta, CompanyMetaMap } from './types'

/** Keyed by the company's name exactly as the Blue Book prints it. */
const META: CompanyMetaMap = { ...META_A_L, ...META_M_Z }

export function metaFor(name: string): CompanyMeta | undefined {
  return META[name]
}
