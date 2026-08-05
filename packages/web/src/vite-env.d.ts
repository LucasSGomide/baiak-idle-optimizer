/// <reference types="vite/client" />

/**
 * Declares the browser-visible variables so `src/config` can read them with dot access — the only
 * form Vite statically replaces at build time. Optional on purpose: the config module validates.
 */
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_SPRITE_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
