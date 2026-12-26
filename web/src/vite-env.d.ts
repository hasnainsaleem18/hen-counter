interface ImportMetaEnv {
  /** Where reports about problems go. Not a secret. Without it nothing is sent. */
  readonly VITE_SENTRY_DSN?: string
  /** 'production' for the real site, otherwise 'test'. Set by vite.config.ts. */
  readonly VITE_SITE: string
  /** The commit this app was built from. Set by vite.config.ts. */
  readonly VITE_RELEASE: string
}
