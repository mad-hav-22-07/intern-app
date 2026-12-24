/** Checked facts only, because a student may repeat them in an interview. Leave out what we can't confirm. */
export type CompanyMeta = {
  /** Bare registrable domain, e.g. `adobe.com`. Drives the logo. */
  domain?: string
  /** What the company does, in one or two plain sentences of our own words. */
  about?: string
  /** What kind of firm it is: "Prop trading", "Consulting", "FMCG"… */
  sector?: string
  /** Real, checked URLs. Careers page, engineering blog, anything genuinely useful. */
  links?: { label: string; url: string }[]
}

export type CompanyMetaMap = Record<string, CompanyMeta>
