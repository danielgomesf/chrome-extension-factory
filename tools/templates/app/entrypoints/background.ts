import { defineBackground } from 'wxt/utils/define-background';

const UI = '__UI__' as 'popup' | 'sidepanel';

export default defineBackground(() => {
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') console.info('[__SLUG__] installed');
  });

  if (UI === 'sidepanel') {
    // Clicking the toolbar icon opens the side panel.
    void chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true });
  }
});
