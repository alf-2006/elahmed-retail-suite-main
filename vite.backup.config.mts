import { defineConfig, mergeConfig } from 'vite';
import baseConfig from './vite.config.mts';
export default defineConfig(async env => {
  const base = await (typeof baseConfig === 'function' ? baseConfig(env) : baseConfig);
  return mergeConfig(base, { cacheDir: '.vite-backup-acceptance' });
});
