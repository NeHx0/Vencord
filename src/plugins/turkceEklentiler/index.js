/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";

import {
    extraSearchTerms,
    globalText,
    modalLabel,
    pageText,
    pluginName,
    plugins,
    replaceExact,
    statusLabels,
    tags,
    translateProps
} from "./translate.js";

const logger = new Logger("Türkçe Eklentiler", "#e8a87c");
const originalSearchTerms = new Map();
const PAGE = ".vc-settings-tab";
const MODAL = ".vc-settings-modal-content, .vc-plugin-modal-header, .vc-plugin-modal-info, .vc-plugin-ui-elements-button, .vc-plugin-ui-elements-modal-content";
const NAME_NODES = ".vc-addon-title, .vc-plugin-modal-header, .vc-plugins-dep-text, .vc-settings-tab b";
const TAG_NODES = ".vc-plugin-modal-tag";
const DESCRIPTION_NODES = ".vc-addon-note, .vc-plugin-modal-info";

let restoreCreateElement = () => {};
let observer = null;
let scheduled = false;
let scanMenus = false;
let descriptionMap = new Map();

function knownPlugins() {
    return Vencord?.Plugins?.plugins ?? {};
}

function isKnownPlugin(name) {
    return Object.prototype.hasOwnProperty.call(knownPlugins(), name);
}

function rebuildDescriptionMap() {
    descriptionMap = new Map();
    for (const plugin of Object.values(knownPlugins())) {
        const translated = plugins[plugin.name]?.description;
        if (translated && translated !== plugin.description) descriptionMap.set(plugin.description, translated);
    }
}

function applySearchTerms() {
    for (const plugin of Object.values(knownPlugins())) {
        if (originalSearchTerms.has(plugin.name)) continue;
        const extra = extraSearchTerms(plugin.name, plugin.description, plugin.tags);
        if (!extra.length) continue;
        originalSearchTerms.set(plugin.name, plugin.searchTerms ? [...plugin.searchTerms] : null);
        plugin.searchTerms = [...new Set([...(plugin.searchTerms ?? []), ...extra])];
    }
}

function restoreSearchTerms() {
    for (const [name, previous] of originalSearchTerms) {
        const plugin = knownPlugins()[name];
        if (plugin) plugin.searchTerms = previous ?? undefined;
    }
    originalSearchTerms.clear();
}

function replaceIn(root, lookup) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
        const current = node.nodeValue ?? "";
        const next = replaceExact(current, lookup);
        if (next !== current) node.nodeValue = next;
        node = walker.nextNode();
    }
}

function lookupName(trimmed) {
    if (isKnownPlugin(trimmed)) return pluginName(trimmed);
    return plugins[trimmed]?.name;
}

function translateStatusMenus() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const anchors = [];
    let node = walker.nextNode();
    while (node) {
        const value = node.nodeValue ?? "";
        if (value.includes("Show API Plugins") || value.includes("Customisation")) anchors.push(node);
        node = walker.nextNode();
    }

    for (const anchor of anchors) {
        let container = anchor.parentElement;
        for (let depth = 0; depth < 8 && container && container !== document.body; depth++) {
            const text = container.textContent ?? "";
            if (text.includes("Show API Plugins") && text.includes("Show All")) {
                replaceIn(container, trimmed => statusLabels[trimmed]);
                break;
            }
            const tagHits = Object.keys(tags).filter(tag => text.includes(tag)).length;
            if (tagHits >= 8) {
                replaceIn(container, trimmed => tags[trimmed]);
                break;
            }
            container = container.parentElement;
        }
    }
}

function translateSidebar() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
        if ((node.nodeValue ?? "").trim() !== "Vencord Settings") {
            node = walker.nextNode();
            continue;
        }
        let container = node.parentElement;
        for (let depth = 0; depth < 6 && container && container !== document.body; depth++) {
            if ((container.textContent ?? "").includes("Plugins")) {
                replaceIn(container, trimmed => trimmed === "Plugins" ? "Eklentiler" : undefined);
                break;
            }
            container = container.parentElement;
        }
        node = walker.nextNode();
    }
}

function applyDom(includeMenus) {
    rebuildDescriptionMap();
    for (const root of document.querySelectorAll(PAGE)) {
        replaceIn(root, pageText);
    }
    for (const root of document.querySelectorAll(MODAL)) {
        replaceIn(root, modalLabel);
    }
    for (const root of document.querySelectorAll(NAME_NODES)) {
        replaceIn(root, lookupName);
    }
    for (const root of document.querySelectorAll(DESCRIPTION_NODES)) {
        replaceIn(root, trimmed => descriptionMap.get(trimmed));
    }
    for (const root of document.querySelectorAll(TAG_NODES)) {
        replaceIn(root, trimmed => tags[trimmed]);
    }
    for (const root of document.querySelectorAll(".vc-plugins-info-card, .vc-plugin-ui-elements-button, .vc-plugin-ui-elements-modal-content")) {
        replaceIn(root, trimmed => globalText[trimmed]);
    }
    if (!includeMenus) return;
    translateStatusMenus();
    translateSidebar();
}

function schedule(includeMenus = false) {
    scanMenus = scanMenus || includeMenus;
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
        scheduled = false;
        const menus = scanMenus;
        scanMenus = false;
        try {
            applyDom(menus);
        } catch (error) {
            logger.error("Arayüz çevrilirken hata", error);
        }
    });
}

function relevant(records) {
    for (const record of records) {
        const element = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (element?.closest?.(".vc-settings-tab, .vc-plugin-modal-header, .vc-plugin-modal-info, .vc-plugin-modal-tag, .vc-settings-modal-content, .vc-plugin-ui-elements-button, .vc-plugin-ui-elements-modal-content, .vc-addon-card, .vc-plugins-dep-text")) {
            return true;
        }
        const blobs = [];
        if (record.target.nodeType === 3) blobs.push(record.target.nodeValue ?? "");
        for (const added of record.addedNodes) {
            if (added.nodeType === 1) {
                if (added.querySelector?.(".vc-settings-tab, .vc-addon-card, .vc-plugin-modal-header, .vc-plugin-ui-elements-button")) return true;
                blobs.push(added.textContent ?? "");
            } else if (added.nodeType === 3) {
                blobs.push(added.nodeValue ?? "");
            }
        }
        if (blobs.some(text => text.includes("Show API Plugins") || text.includes("Customisation") || text.includes("Vencord Settings") || text.includes("Plugin Management"))) {
            return "menus";
        }
    }
    return false;
}

function installCreateElementPatch() {
    const React = Vencord?.Webpack?.Common?.React;
    const original = React?.createElement;
    if (typeof original !== "function" || original.__turkceEklentiler) return () => {};

    function patched(type, props, ...children) {
        const nextProps = translateProps(props, isKnownPlugin);
        const className = typeof nextProps?.className === "string" ? nextProps.className : "";
        const nextChildren = children.map(child => typeof child === "string"
            ? replaceExact(child, trimmed => {
                if (globalText[trimmed] && className.includes("vc-")) return globalText[trimmed];
                if (className.includes("vc-plugin-modal-tag")) return tags[trimmed];
                if (className.includes("vc-plugins-dep-text") || className.includes("vc-addon-title")) return lookupName(trimmed);
                return undefined;
            })
            : child);
        return original.call(this, type, nextProps, ...nextChildren);
    }
    patched.__turkceEklentiler = true;
    React.createElement = patched;

    return () => {
        if (React.createElement === patched) React.createElement = original;
    };
}

export default definePlugin({
    name: "Türkçe Eklentiler",
    description: "Eklenti listesini, açıklamaları, etiketleri ve bu sayfanın yazılarını Türkçe gösterir.",
    authors: [{ name: "Türkçe Eklentiler", id: 0n }],
    tags: ["Utility"],
    enabledByDefault: true,

    start() {
        applySearchTerms();
        restoreCreateElement = installCreateElementPatch();
        observer = new MutationObserver(records => {
            const hit = relevant(records);
            if (hit) schedule(hit === "menus");
        });
        if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        try {
            // The JSX factory copies React.createElement on its first call.
            // Calling it after the patch makes that copy the wrapped function
            // when no Vencord component has rendered yet.
            VencordCreateElement("noscript", null);
        } catch {
            // The factory was already bound. The DOM pass still translates the page.
        }
        schedule(true);
    },

    stop() {
        observer?.disconnect();
        observer = null;
        restoreCreateElement();
        restoreCreateElement = () => {};
        restoreSearchTerms();
    }
});
