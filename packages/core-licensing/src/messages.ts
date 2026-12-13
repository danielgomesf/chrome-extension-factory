import { createI18n, defineMessages, type Locale } from '@factory/core-i18n';

const en = defineMessages({
  proFeature: { message: 'Pro feature' },
  unlockPro: { message: 'Unlock Pro' },
  haveKey: { message: 'I already have a key' },
  licenseTitle: { message: 'Pro license' },
  pasteKey: { message: 'Paste your license key' },
  activate: { message: 'Activate' },
  deactivate: { message: 'Deactivate on this device' },
  activated: { message: 'Pro activated!' },
  active: { message: 'Pro is active' },
  offlineGrace: { message: 'Offline: Pro access kept for $1 more day(s)' },
  graceExpired: { message: 'Connect to the internet to re-validate your license' },
  devMock: { message: 'Pro unlocked (dev mode)' },
  err_empty_key: { message: 'Enter a license key' },
  err_invalid_key: { message: 'This license key is not valid' },
  err_wrong_product: { message: 'This key belongs to another extension' },
  err_activation_limit: { message: 'This key reached its activation limit. Deactivate it on another device first.' },
  err_expired: { message: 'This license has expired' },
  err_disabled: { message: 'This license was disabled' },
  err_network: { message: 'Could not reach the license server. Check your connection.' },
});

const pt_BR: { [K in keyof typeof en]: { message: string } } = {
  proFeature: { message: 'Recurso Pro' },
  unlockPro: { message: 'Desbloquear Pro' },
  haveKey: { message: 'Já tenho uma chave' },
  licenseTitle: { message: 'Licença Pro' },
  pasteKey: { message: 'Cole sua chave de licença' },
  activate: { message: 'Ativar' },
  deactivate: { message: 'Desativar neste dispositivo' },
  activated: { message: 'Pro ativado!' },
  active: { message: 'Pro ativo' },
  offlineGrace: { message: 'Offline: acesso Pro mantido por mais $1 dia(s)' },
  graceExpired: { message: 'Conecte-se à internet para revalidar sua licença' },
  devMock: { message: 'Pro desbloqueado (modo dev)' },
  err_empty_key: { message: 'Digite uma chave de licença' },
  err_invalid_key: { message: 'Esta chave de licença não é válida' },
  err_wrong_product: { message: 'Esta chave pertence a outra extensão' },
  err_activation_limit: { message: 'Esta chave atingiu o limite de ativações. Desative-a em outro dispositivo primeiro.' },
  err_expired: { message: 'Esta licença expirou' },
  err_disabled: { message: 'Esta licença foi desativada' },
  err_network: { message: 'Não foi possível contatar o servidor de licenças. Verifique sua conexão.' },
};

export const licensingMessages = { en, pt_BR };
export type LicensingMessageKey = keyof typeof en;

// Licensing strings live in the package, not in the app's _locales, so never ask chrome.i18n for them.
export const createLicensingI18n = (locale?: Locale) =>
  createI18n(licensingMessages, locale ? { locale, useChromeI18n: false } : { useChromeI18n: false });
