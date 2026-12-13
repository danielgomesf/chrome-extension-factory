import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// Permission hygiene: keep string-literal arrays here (tools/check-cws.mjs reads them).
// Broad access goes in optional_* and is requested at runtime with chrome.permissions.request().
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['storage'],
    optional_host_permissions: [],
    action: { default_title: '__MSG_extName__' },
  },
});
