/**
 * SPDX-License-Identifier: MPL-2.0
 * SPDX-FileCopyrightText: 2025-2026 Lutz Brückner <dev@kahuna.rocks>
 */

import { namespace, NSPort } from '#lib/runtime';
import { sleep } from '#lib/utils';
import { type Message } from '#types';

let backgroundPort: NSPort | null = null;

export async function postToBackground(
    message: Message,
    handler: (msg: unknown) => void,
    realm: 'main' | 'content',
) {
    const port = await ensureBackgroundConnection(handler, realm);
    if (!port) return;
    try {
        port.postMessage(message);
    } catch (_error) {
        // port dead, retry...
        backgroundPort = null;
        postToBackground(message, handler, realm);
    }
}

async function ensureBackgroundConnection(
    handler: (msg: unknown) => void,
    realm: 'main' | 'content',
) {
    if (backgroundPort) {
        return backgroundPort;
    }
    try {
        backgroundPort = namespace.runtime.connect({ name: realm });
        backgroundPort.onMessage.addListener(handler);
        backgroundPort.onDisconnect.addListener(() => {
            backgroundPort = null;
        });
        // the bg wakes up immediately,
        // but dexie throws on the first select if it doesn't get a little time
        await sleep(100);
        return backgroundPort;
    } catch (error) {
        console.error('Failed to connect to background:', error); // eslint-disable-line no-console
        backgroundPort = null;
        return null;
    }
}
