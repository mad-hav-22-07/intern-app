/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_COGNITO_REGION?: string
  readonly VITE_COGNITO_CLIENT_ID?: string
  /** Judge0 base URL for the coding rounds. Defaults to the public CE instance. */
  readonly VITE_JUDGE0_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
