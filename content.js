/**
 * Entry point — detects the current platform and initializes the navigator.
 */
(() => {
  "use strict";

  function boot() {
    // Guard against running multiple times in the same tab
    if (window.__ConvNav.__initialized) return;
    window.__ConvNav.__initialized = true;

    const platform = window.__ConvNav.Platforms.detect();
    if (!platform) return;

    window.__ConvNav.Navigator.init(platform);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
