/**
 * SPDX-License-Identifier: MPL-2.0
 * SPDX-FileCopyrightText: 2025-2026 Lutz Brückner <dev@kahuna.rocks>
 */

import { messageListener } from '#lib/background';
import { action, namespace, type NSPort } from '#lib/runtime';

const contentPorts: Map<number, NSPort> = new Map();

let tabsReady: Set<number> = new Set();
(async () => {
    tabsReady = await retrieveTabsReady();
})();

// the extensions action icon got clicked
action.onClicked.addListener(async (tab) => {
    if (tab.id === undefined || tab.url === undefined) {
        return;
    }
    const tabId = tab.id;
    if (tabsReady.has(tabId)) {
        await namespace.tabs.sendMessage(tabId, { type: 'toggleVisibility', tabId });
    } else {
        try {
            await chrome.scripting.executeScript({
                target: { tabId },
                files: ['kahuna.js'],
            });
        } catch (err) {
            throw Error(`browser action failed: ${err}`, { cause: err });
        }
        addToTabsReady(tabId);
    }
});

namespace.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo?.status === 'complete') {
        deleteFromTabsReady(tabId);
    }
});

namespace.runtime.onConnect.addListener((port) => {
    if (!port?.sender?.tab?.id) return;
    const tabId = port.sender.tab.id;
    if (port.name === 'content') {
        contentPorts.set(tabId, port);
    }
    port.onMessage.addListener(messageListener.bind(null, port, contentPorts));
    port.onDisconnect.addListener((port) => {
        if (port.name === 'content') {
            contentPorts.delete(tabId);
        }
    });
});

async function retrieveTabsReady(): Promise<Set<number>> {
    const tabsReady = (await namespace.storage.session.get('tabsReady'))?.['tabsReady'];
    if (Array.isArray(tabsReady) && tabsReady.every((entry) => Number.isInteger(entry))) {
        return new Set(tabsReady);
    }
    return new Set();
}

function storeTabsReady() {
    namespace.storage.session.set({ tabsReady: [...tabsReady.values()] });
}

function addToTabsReady(tabId: number) {
    tabsReady.add(tabId);
    storeTabsReady();
}

function deleteFromTabsReady(tabId: number) {
    tabsReady.delete(tabId);
    storeTabsReady();
}
