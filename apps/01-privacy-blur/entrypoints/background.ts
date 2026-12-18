import { defineBackground } from 'wxt/utils/define-background';
import { createLicenseManager } from '@factory/core-licensing';
import { license } from '../src/config';
import { findRuleForUrl } from '../src/domain/rules';
import { rulesBucket } from '../src/storage';
import { callEngine, getActiveTab, isRestrictedUrl } from '../src/tab';

export default defineBackground(() => {
  const licenseManager = createLicenseManager(license);

  // Alt+B: pause/resume blur in the active tab. Keyboard commands grant activeTab.
  chrome.commands.onCommand.addListener(async (command) => {
    if (command !== 'toggle-pause') return;
    const tab = await getActiveTab();
    if (!tab?.id || isRestrictedUrl(tab.url)) return;
    try {
      const status = await callEngine(tab.id, 'blur:togglePaused');
      await chrome.action.setBadgeText({ tabId: tab.id, text: status.paused ? '❚❚' : '' });
    } catch {
      // restricted page: nothing to do
    }
  });

  // Pro: re-apply saved rules when a page of an authorized domain loads.
  // tab.url is only visible here for origins the user granted (optional_host_permissions).
  chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
    if (info.status !== 'complete' || !tab.url || isRestrictedUrl(tab.url)) return;
    const rule = findRuleForUrl(await rulesBucket.get(), tab.url);
    if (!rule?.autoApply) return;
    const origin = `${new URL(tab.url).origin}/*`;
    if (!(await chrome.permissions.contains({ origins: [origin] }))) return;
    if (!(await licenseManager.getSnapshot()).isPro) return;
    try {
      const status = await callEngine(tabId, 'blur:applyRule', {
        selectors: rule.selectors,
        kinds: rule.kinds,
        intensity: rule.intensity,
        watch: true,
      });
      await chrome.action.setBadgeText({ tabId, text: status.count ? String(Math.min(status.count, 99)) : '' });
    } catch {
      // page navigated away or blocked injection
    }
  });

  chrome.runtime.onStartup.addListener(() => void licenseManager.refresh().catch(() => undefined));
  void chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
});
