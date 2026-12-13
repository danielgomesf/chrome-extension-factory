import { createMessenger } from '@factory/core-messaging';

/** Typed protocol shared by background, UI and content scripts. */
export type Protocol = {
  ping: { req: void; res: 'pong' };
};

export const bus = createMessenger<Protocol>('__NAMESPACE__');
