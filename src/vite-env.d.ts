/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Reserved for the future backend. Not read by any code today. */
  readonly VITE_API_BASE_URL?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
