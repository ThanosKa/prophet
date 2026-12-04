/// <reference types="vite/client" />

// oxlint-disable-next-line typescript/consistent-type-definitions -- only an interface merges with Vite's `ImportMetaEnv`; a type alias would leave these keys `any`
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_CLERK_PUBLISHABLE_KEY: string;
  readonly VITE_CLERK_SYNC_HOST?: string;
  readonly VITE_USE_DEV_API?: string;
  readonly VITE_EXTENSION_ID?: string;
}
