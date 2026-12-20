/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** DSN projektu w Sentry; bez niego monitorowanie jest wyłączone */
  readonly VITE_SENTRY_DSN?: string;
  /** nazwa środowiska w Sentry (production, preview, …) */
  readonly VITE_SENTRY_ENV?: string;
}

declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}
