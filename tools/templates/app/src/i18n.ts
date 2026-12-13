import { createI18n, defineMessages } from '@factory/core-i18n';

const en = defineMessages({
  extName: { message: '__APP_NAME__' },
  items: { message: 'Items' },
  add: { message: 'Add' },
  saved: { message: 'Saved!' },
  emptyTitle: { message: 'Nothing here yet' },
  emptyDescription: { message: 'Click “Add” to create your first item.' },
  remaining: { message: '$1 free slot(s) left' },
  limitReached: { message: 'Free limit reached. Upgrade to Pro for unlimited items.' },
  proFeature: { message: 'Pro feature' },
  proBenefit: { message: 'Describe the Pro benefit in one sentence.' },
  proUnlocked: { message: 'Pro content unlocked.' },
  upgradeTitle: { message: 'Go Pro: unlimited items' },
  upgradeCta: { message: 'Upgrade' },
});

const pt_BR: { [K in keyof typeof en]: { message: string } } = {
  extName: { message: '__APP_NAME__' },
  items: { message: 'Itens' },
  add: { message: 'Adicionar' },
  saved: { message: 'Salvo!' },
  emptyTitle: { message: 'Nada por aqui ainda' },
  emptyDescription: { message: 'Clique em “Adicionar” para criar o primeiro item.' },
  remaining: { message: '$1 vaga(s) grátis restante(s)' },
  limitReached: { message: 'Limite grátis atingido. Assine o Pro para itens ilimitados.' },
  proFeature: { message: 'Recurso Pro' },
  proBenefit: { message: 'Descreva o benefício Pro em uma frase.' },
  proUnlocked: { message: 'Conteúdo Pro desbloqueado.' },
  upgradeTitle: { message: 'Seja Pro: itens ilimitados' },
  upgradeCta: { message: 'Assinar' },
};

export const messages = { en, pt_BR };
export const { t, locale } = createI18n(messages);
