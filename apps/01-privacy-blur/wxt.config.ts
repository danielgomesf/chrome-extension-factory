import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// Permission hygiene: keep string-literal arrays here (tools/check-cws.mjs reads them).
// The page is only touched after a click (activeTab + scripting). Host access is optional and
// requested per domain, only when a Pro user enables "auto-apply on this domain".
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['activeTab', 'scripting', 'storage'],
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    action: { default_title: '__MSG_extName__' },
    commands: {
      'toggle-pause': {
        suggested_key: { default: 'Alt+B' },
        description: '__MSG_cmdTogglePause__',
      },
    },
  },
});
