window.__ConvNav = window.__ConvNav || {};
window.__ConvNav.DEBUG = true; // Set to true to enable selector diagnostics

window.__ConvNav.Platforms = (() => {
  "use strict";

  const adapters = {};

  function register(platformId, config) {
    if (adapters[platformId]) {
      console.warn(`[ConvNav] Platform "${platformId}" already registered, overwriting`);
    }
    adapters[platformId] = config;
    if (window.__ConvNav.DEBUG) {
      console.debug(`[ConvNav] Registered platform: ${platformId}`);
    }
  }

  function detect() {
    const url = window.location.hostname + window.location.pathname;
    for (const key of Object.keys(adapters)) {
      for (const pattern of adapters[key].urlPatterns) {
        if (pattern.test(url)) return adapters[key];
      }
    }
    return null;
  }


  function findUserMessages(adapter) {
    const isGemini = adapter.id === "gemini";
    let found = [];
    let selectorUsed = null;

    try {
      found = document.querySelectorAll(adapter.userMessageSelector);
      selectorUsed = adapter.userMessageSelector;
      if (window.__ConvNav.DEBUG && found.length > 0) {
        console.debug(`[ConvNav] ✓ Matched full selector (${found.length} elements)`);
      }
    } catch (e) {
      if (window.__ConvNav.DEBUG) {
        console.debug(`[ConvNav] Full selector failed, trying split fallback: ${e.message}`);
      }
      
      const selectors = adapter.userMessageSelector.split(",").map((s) => s.trim());
      let accumulated = [];
      for (const sel of selectors) {
        try {
          const result = document.querySelectorAll(sel);
          if (result.length > 0) {
            accumulated = accumulated.concat(Array.from(result));
            if (!selectorUsed) selectorUsed = sel;
          }
        } catch (err) {
          if (window.__ConvNav.DEBUG) {
            console.warn(`[ConvNav] Invalid selector skipped: "${sel}"`, err.message);
          }
        }
      }
      found = accumulated;
    }

    if (found.length > 0) {
      const arr = Array.from(found);
      const filtered = filterOverlaps(arr);
      return {
        elements: filtered,
        selectorUsed: selectorUsed || adapter.userMessageSelector,
        rawCount: arr.length,
        count: filtered.length
      };
    }

    // Return empty result
    return {
      elements: [],
      selectorUsed: null,
      rawCount: 0,
      count: 0
    };
  }

  /**
   * Remove elements that are ancestors of other matched elements,
   * preventing a parent and child from both being treated as messages.
   */
  function filterOverlaps(elements) {
    if (elements.length <= 1) return elements;
    return elements.filter((el) => {
      return !elements.some((other) => other !== el && el.contains(other));
    });
  }

  return { register, adapters, detect, findUserMessages };
})();
