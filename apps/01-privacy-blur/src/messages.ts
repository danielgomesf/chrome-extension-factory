import { createMessenger } from '@factory/core-messaging';
import type { DetectorKind } from './domain/detectors';
import type { Intensity } from './domain/blur-engine';

export interface BlurStatus {
  count: number;
  paused: boolean;
  picking: boolean;
  canUndo: boolean;
  intensity: Intensity;
}

/** Popup/background → content script (blur engine injected in the active tab). */
export type Protocol = {
  'blur:status': { req: void; res: BlurStatus };
  'blur:startPicker': { req: { intensity: Intensity; hint: string }; res: BlurStatus };
  'blur:stopPicker': { req: void; res: BlurStatus };
  'blur:undo': { req: void; res: BlurStatus };
  'blur:clear': { req: void; res: BlurStatus };
  'blur:setPaused': { req: { paused: boolean }; res: BlurStatus };
  'blur:togglePaused': { req: void; res: BlurStatus };
  'blur:setIntensity': { req: { intensity: Intensity }; res: BlurStatus };
  'blur:autoRegex': { req: { kinds: DetectorKind[]; intensity: Intensity }; res: BlurStatus & { added: number } };
  'blur:getSelectors': { req: void; res: string[] };
  'blur:applyRule': { req: { selectors: string[]; kinds: DetectorKind[]; intensity: Intensity; watch: boolean }; res: BlurStatus & { added: number } };
};

export const bus = createMessenger<Protocol>('privacy-blur');
