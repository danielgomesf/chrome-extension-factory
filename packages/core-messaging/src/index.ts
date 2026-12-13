/**
 * Typed request/response bus between background, popup/side panel and content scripts.
 *
 * ```ts
 * // src/messages.ts (shared by every context of the app)
 * export type Protocol = {
 *   'blur:toggle': { req: { paused: boolean }; res: { count: number } };
 *   'blur:clear': { req: void; res: void };
 * };
 * export const bus = createMessenger<Protocol>('privacy-blur');
 *
 * // content.ts
 * bus.onMessage('blur:toggle', async ({ paused }) => ({ count: setPaused(paused) }));
 * // popup
 * const { count } = await bus.sendToTab(tabId, 'blur:toggle', { paused: true });
 * ```
 */

export type ProtocolMap = Record<string, { req: unknown; res: unknown }>;

export interface Envelope<K extends string = string, P = unknown> {
  __factory: string;
  type: K;
  payload: P;
}

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string };

export type Sender = chrome.runtime.MessageSender;

type Handler<P extends ProtocolMap, K extends keyof P> = (
  payload: P[K]['req'],
  sender: Sender,
) => P[K]['res'] | Promise<P[K]['res']>;

/** Parameters for a message: the payload is optional when `req` is `void`/`undefined`. */
type PayloadArgs<T> = [T] extends [void] | [undefined] ? [payload?: T] : [payload: T];

export class MessagingError extends Error {
  constructor(
    message: string,
    readonly type: string,
  ) {
    super(message);
    this.name = 'MessagingError';
  }
}

export interface MessagingDeps {
  runtime?: Pick<typeof chrome.runtime, 'sendMessage' | 'onMessage'>;
  tabs?: Pick<typeof chrome.tabs, 'sendMessage'>;
}

export function isEnvelope(value: unknown, namespace: string): value is Envelope {
  return typeof value === 'object' && value !== null && (value as Envelope).__factory === namespace && typeof (value as Envelope).type === 'string';
}

/**
 * @param namespace unique per app, so two factory extensions (or other code) never
 *                  answer each other's messages.
 */
export function createMessenger<P extends ProtocolMap>(namespace: string, deps: MessagingDeps = {}) {
  const runtime = () => deps.runtime ?? chrome.runtime;
  const tabs = () => deps.tabs ?? chrome.tabs;
  const handlers = new Map<keyof P, Handler<P, keyof P>>();
  let listening = false;

  const listener = (message: unknown, sender: Sender, sendResponse: (r: Reply<unknown>) => void): boolean | undefined => {
    if (!isEnvelope(message, namespace)) return undefined;
    const handler = handlers.get(message.type);
    if (!handler) return undefined; // let another context answer
    Promise.resolve()
      .then(() => handler(message.payload, sender))
      .then(
        (data) => sendResponse({ ok: true, data }),
        (err: unknown) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
    return true; // keep the channel open for the async response
  };

  function unwrap<K extends keyof P & string>(type: K, reply: unknown): P[K]['res'] {
    if (reply === undefined) throw new MessagingError(`No handler answered "${type}"`, type);
    const r = reply as Reply<P[K]['res']>;
    if (!r.ok) throw new MessagingError(r.error, type);
    return r.data;
  }

  const envelope = <K extends keyof P & string>(type: K, payload: unknown): Envelope<K> => ({ __factory: namespace, type, payload });

  return {
    namespace,
    /** Sends to the extension runtime (background service worker, popup, side panel). */
    async send<K extends keyof P & string>(type: K, ...[payload]: PayloadArgs<P[K]['req']>): Promise<P[K]['res']> {
      const reply = await runtime().sendMessage(envelope(type, payload));
      return unwrap(type, reply);
    },
    /** Sends to the content script(s) running in a tab. */
    async sendToTab<K extends keyof P & string>(tabId: number, type: K, ...[payload]: PayloadArgs<P[K]['req']>): Promise<P[K]['res']> {
      const reply = await tabs().sendMessage(tabId, envelope(type, payload));
      return unwrap(type, reply);
    },
    /** Registers the handler for `type` in the current context. Returns an unsubscribe function. */
    onMessage<K extends keyof P & string>(type: K, handler: Handler<P, K>): () => void {
      if (handlers.has(type)) throw new MessagingError(`Handler for "${type}" already registered`, type);
      handlers.set(type, handler as unknown as Handler<P, keyof P>);
      if (!listening) {
        runtime().onMessage.addListener(listener);
        listening = true;
      }
      return () => {
        handlers.delete(type);
        if (handlers.size === 0 && listening) {
          runtime().onMessage.removeListener(listener);
          listening = false;
        }
      };
    },
  };
}

export type Messenger<P extends ProtocolMap> = ReturnType<typeof createMessenger<P>>;
