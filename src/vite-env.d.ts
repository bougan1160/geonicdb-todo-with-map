/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GEONICDB_URL?: string;
  readonly VITE_GEONICDB_TENANT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
