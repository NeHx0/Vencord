/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import {
    globalText,
    modalText,
    placeholders,
    plugins,
    riskyNames,
    statusLabels,
    tabText,
    tags,
    words
} from "./dictionary.js";

const risky = new Set(riskyNames);

export function splitIdentifier(name) {
    return name
        .replace(/([a-z\d])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .split(/[^A-Za-z0-9]+/)
        .filter(Boolean);
}

export function autoName(name) {
    const parts = splitIdentifier(name);
    let hits = 0;
    const translated = parts.map(part => {
        const word = words[part] ?? words[part.toLowerCase()];
        if (!word) return part;
        hits++;
        return word;
    });
    return hits ? translated.join(" ") : name;
}

export function pluginName(name) {
    return plugins[name]?.name ?? autoName(name);
}

export function pluginDescription(name, fallback) {
    return plugins[name]?.description ?? fallback;
}

export function fold(value) {
    return value.replace(/İ/g, "i").toLowerCase();
}

export function extraSearchTerms(name, description, pluginTags) {
    const terms = new Set();
    const translatedName = pluginName(name);
    const translatedDescription = pluginDescription(name, description);
    if (translatedName && translatedName !== name) {
        terms.add(translatedName);
        terms.add(fold(translatedName));
    }
    if (translatedDescription && translatedDescription !== description) {
        terms.add(translatedDescription);
        terms.add(fold(translatedDescription));
    }
    for (const tag of pluginTags ?? []) {
        if (!tags[tag]) continue;
        terms.add(tags[tag]);
        terms.add(fold(tags[tag]));
    }
    return [...terms];
}

export function translateSelectOptions(options) {
    if (!Array.isArray(options) || options.length === 0) return options;
    if (options.some(option => !option || typeof option.label !== "string")) return options;

    const labels = options.map(option => option.label);
    const isStatus = labels.includes("Show All") && labels.includes("Show Enabled");
    const isTags = labels.length >= 8 && labels.every(label => Object.prototype.hasOwnProperty.call(tags, label));
    if (!isStatus && !isTags) return options;

    let changed = false;
    const next = options.map(option => {
        const label = isTags ? tags[option.label] : statusLabels[option.label];
        if (!label || label === option.label) return option;
        changed = true;
        return { ...option, label };
    });
    return changed ? next : options;
}

function lookupScoped(trimmed, className) {
    if (globalText[trimmed]) return globalText[trimmed];
    if (placeholders[trimmed] && className.includes("vc-")) return placeholders[trimmed];
    if (className.includes("vc-plugin-modal-tag") && tags[trimmed]) return tags[trimmed];
    if (className.includes("vc-plugins-restart-button") && tabText[trimmed]) return tabText[trimmed];
    if (className.includes("vc-plugins-dep-text") && plugins[trimmed]) return plugins[trimmed].name;
    if ((className.includes("vc-addon-title") || className.includes("vc-plugin-modal-header")) && plugins[trimmed]) {
        return plugins[trimmed].name;
    }
    if (!risky.has(trimmed) && plugins[trimmed] && className.includes("vc-settings-tab")) return plugins[trimmed].name;
    return undefined;
}

export function replaceExact(value, lookup) {
    if (typeof value !== "string" || !value.trim()) return value;
    const trimmed = value.trim();
    const next = lookup(trimmed);
    if (!next || next === trimmed) return value;
    const start = value.indexOf(trimmed);
    if (start < 0) return value;
    return value.slice(0, start) + next + value.slice(start + trimmed.length);
}

export function mapNode(node, className) {
    if (typeof node === "string") {
        const next = replaceExact(node, trimmed => lookupScoped(trimmed, className));
        return next === node ? node : next;
    }
    if (!Array.isArray(node)) return node;

    let changed = false;
    const next = node.map(item => {
        const mapped = mapNode(item, className);
        if (mapped !== item) changed = true;
        return mapped;
    });
    return changed ? next : node;
}

export function translateProps(props, isKnownPlugin) {
    if (!props || typeof props !== "object") return props;

    let next = props;
    const assign = patch => {
        if (next === props) next = { ...props };
        Object.assign(next, patch);
    };

    if (
        typeof props.setEnabled === "function" &&
        typeof props.name === "string" &&
        typeof props.description === "string" &&
        isKnownPlugin(props.name)
    ) {
        const name = pluginName(props.name);
        const description = pluginDescription(props.name, props.description);
        if (name !== props.name || description !== props.description) assign({ name, description });
    }

    if (typeof props.placeholder === "string" && placeholders[props.placeholder]) {
        assign({ placeholder: placeholders[props.placeholder] });
    }

    if (typeof props.title === "string" && globalText[props.title]) {
        assign({ title: globalText[props.title] });
    }

    if (props.text === "NEW" && props.color === "#ED4245") {
        assign({ text: "YENİ" });
    } else if (typeof props.text === "string" && globalText[props.text]) {
        assign({ text: globalText[props.text] });
    }

    if (typeof props.message === "string" && globalText[props.message]) {
        assign({ message: globalText[props.message] });
    }

    if (Array.isArray(props.options)) {
        const options = translateSelectOptions(props.options);
        if (options !== props.options) assign({ options });
    }

    if (next.children != null) {
        const className = typeof next.className === "string" ? next.className : "";
        const children = mapNode(next.children, className);
        if (children !== next.children) assign({ children });
    }

    return next;
}

export function pageText(trimmed) {
    return globalText[trimmed] ?? tabText[trimmed];
}

export function modalLabel(trimmed) {
    return modalText[trimmed] ?? globalText[trimmed];
}

export { globalText, modalText, placeholders, plugins, statusLabels, tabText, tags };
