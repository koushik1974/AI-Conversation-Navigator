/**
 * Core navigator UI â€” shared across all platforms.
 * Renders a sidebar with numbered navigation pills, scroll-spy,
 * collapse/expand toggle, and keyboard navigation.
 *
 * Stability features:
 *   - Navigation lock prevents scroll-spy from overriding manual clicks
 *   - Debounced mutation observer and rescan prevent duplicate indexing
 *   - Deduplication via stable IDs and ancestor filtering
 *   - Scroll-spy picks the topmost visible message (no flicker)
 */
window.__ConvNav = window.__ConvNav || {};

window.__ConvNav.Navigator = (() => {
  "use strict";

  const NAV_ID = "cnav-sidebar";
  const NAV_ITEM_CLASS = "cnav-item";
  const NAV_ATTR = "data-cnav-registered";
  const CNAV_UID_ATTR = "data-cnav-uid";
  const PREVIEW_LIMIT = 60;
  const MUTATION_DEBOUNCE_MS = 300;
  const NAV_LOCK_MS = 900;
  const SCROLL_SPY_THROTTLE_MS = 120;

  // Consolidated module state â€” single source of truth for reset()
  const state = {
    sidebar: null,
    list: null,
    badge: null,
    toggleBtn: null,
    prevBtn: null,
    nextBtn: null,
    logoTrigger: null,       // persistent collapsed-state re-open trigger
    collapsed: false,
    observer: null,
    urlCheckInterval: null,
    rescanInterval: null,
    scrollSpyObserver: null,
    lastUrl: "",
    messageCount: 0,
    currentPlatform: null,
    activeItem: null,
    uidCounter: 0,
    scrollContainer: null,
    navLocked: false,
    navLockTimer: null,
    scrollSpyPending: false,
    mutationTimer: null,
    visibleMessages: new Set(),
    keydownHandler: null,
    pendingNavObserver: null,
    messageNavMap: new WeakMap(),
    navItemMessageMap: new WeakMap(),  // reverse: navItem â†’ message (for highlighting)
    activeMessage: null,               // currently highlighted message element
    // Preview panel state
    previewPanel: null,
    previewHideTimer: null,
    previewCachedCount: -1,    // tracks when to re-render
  };

  // Convenience aliases to reduce refactoring scope
  // (can be removed in future iterations for full state.* access pattern)

  function lockNavigation() {
    state.navLocked = true;
    if (state.navLockTimer) clearTimeout(state.navLockTimer);
    state.navLockTimer = setTimeout(() => {
      state.navLocked = false;
      state.navLockTimer = null;
    }, NAV_LOCK_MS);
  }

  function generateUid() {
    return `cnav-${++state.uidCounter}-${Date.now()}`;
  }

  function getScrollContainer() {
    const selectors = [
      "[role='main']",                    // Semantic role (Gemini, accessibility)
      "[role='presentation'] > div",      // ChatGPT pattern
      "main .overflow-y-auto",            // Nested scrollable
      "main [class*='overflow-y']",       // Dynamic overflow class
      "main [style*='overflow']",         // Inline overflow style
      "main",                             // Default HTML main element
      ".conversation-container"           // Generic class fallback
    ];
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (el && el.scrollHeight > el.clientHeight) return el;
      } catch (_) { }
    }
    const firstSel = state.currentPlatform?.userMessageSelector?.split(",")[0]?.trim();
    if (firstSel) {
      try {
        const firstMsg = document.querySelector(firstSel);
        if (firstMsg) {
          let parent = firstMsg.parentElement;
          while (parent && parent !== document.body) {
            if (parent.scrollHeight > parent.clientHeight + 10) return parent;
            parent = parent.parentElement;
          }
        }
      } catch (_) { }
    }
    return document.documentElement;
  }

  function truncate(text) {
    if (!text || text.length <= PREVIEW_LIMIT) return text || "";
    const cut = text.slice(0, PREVIEW_LIMIT);
    const lastSpace = cut.lastIndexOf(" ");
    // Use the last space if it's at least 60% through the limit, otherwise use the full cut
    return (lastSpace > PREVIEW_LIMIT * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + "â€¦";
  }

  function buildSidebar(platform) {
    if (state.sidebar?.isConnected) return;

    // If sidebar exists but is disconnected, clean up stale references
    if (state.sidebar && !state.sidebar.isConnected) {
      state.list = null;
      state.badge = null;
      state.toggleBtn = null;
      state.prevBtn = null;
      state.nextBtn = null;
    }

    state.sidebar = document.createElement("aside");
    state.sidebar.id = NAV_ID;
    state.sidebar.className = platform.theme;
    state.sidebar.setAttribute("aria-label", "Conversation navigator");

    // Header
    const header = document.createElement("div");
    header.className = "cnav-header";

    state.badge = document.createElement("span");
    state.badge.className = "cnav-badge";
    state.badge.textContent = "0";
    state.badge.title = "Messages in this conversation";

    state.toggleBtn = document.createElement("button");
    state.toggleBtn.type = "button";
    state.toggleBtn.className = "cnav-toggle-logo";
    state.toggleBtn.setAttribute("aria-label", "Collapse navigator");

    const logoImg = document.createElement("img");
    logoImg.src = chrome.runtime.getURL("icons/icon48.png");
    logoImg.alt = "Navigator";
    logoImg.width = 34;
    logoImg.height = 34;
    logoImg.style.cssText = "border-radius: 50%; object-fit: contain; pointer-events: none;";
    state.toggleBtn.appendChild(logoImg);

    state.toggleBtn.addEventListener("click", () => {
      state.collapsed = !state.collapsed;
      state.sidebar.classList.toggle("cnav-collapsed", state.collapsed);
      state.toggleBtn.setAttribute(
        "aria-label",
        state.collapsed ? "Expand navigator" : "Collapse navigator"
      );
      // Show/hide logo trigger — mirrors collapsed state
      if (state.logoTrigger) {
        state.logoTrigger.classList.toggle("cnav-logo-visible", state.collapsed);
      }
    });

    header.appendChild(state.badge);
    header.appendChild(state.toggleBtn);

    // Scrollable list
    state.list = document.createElement("div");
    state.list.className = "cnav-list";
    state.list.setAttribute("role", "list");

    // Previous / Next message navigation
    const footerActions = document.createElement("div");
    footerActions.className = "cnav-footer";

    state.prevBtn = createActionButton(
      "Previous message (Alt+â†‘)",
      `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>`,
      () => navigateStep(-1)
    );
    state.nextBtn = createActionButton(
      "Next message (Alt+â†“)",
      `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`,
      () => navigateStep(1)
    );

    footerActions.appendChild(state.prevBtn);
    footerActions.appendChild(state.nextBtn);
    updateNavButtons();

    state.sidebar.appendChild(header);
    state.sidebar.appendChild(state.list);
    state.sidebar.appendChild(footerActions);
    document.body.appendChild(state.sidebar);

    // Build the persistent logo trigger (shown only when collapsed)
    buildLogoTrigger();

    requestAnimationFrame(() => state.sidebar.classList.add("cnav-visible"));

    // Attach preview hover events after sidebar + logo trigger exist
    requestAnimationFrame(() => attachPreviewHoverEvents());
  }

  function buildLogoTrigger() {
    // Guard: only one trigger per page
    if (state.logoTrigger?.isConnected) return;
    if (state.logoTrigger && !state.logoTrigger.isConnected) {
      state.logoTrigger = null;
    }

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.id = "cnav-logo-trigger";
    trigger.setAttribute("aria-label", "Open Navigator");
    trigger.title = "Open Navigator";
    // Use the extension's own brand icon
    const logoImg = document.createElement("img");
    logoImg.src = chrome.runtime.getURL("icons/icon48.png");
    logoImg.alt = "Navigator";
    logoImg.width = 34;
    logoImg.height = 34;
    logoImg.style.cssText = "border-radius: 50%; object-fit: contain; pointer-events: none;";
    trigger.appendChild(logoImg);

    // Reuse toggle button click â€” no duplicated state mutation
    trigger.addEventListener("click", () => {
      if (state.toggleBtn) state.toggleBtn.click();
    });

    document.body.appendChild(trigger);
    state.logoTrigger = trigger;
  }

  // ============================================================
  //  PREVIEW PANEL â€” hover-based conversation overview
  // ============================================================
  const PREVIEW_HIDE_DELAY = 180; // ms delay before hiding â€” prevents flicker

  function buildPreviewPanel() {
    if (state.previewPanel?.isConnected) return state.previewPanel;
    if (state.previewPanel && !state.previewPanel.isConnected) {
      state.previewPanel = null;
    }

    const panel = document.createElement("div");
    panel.id = "cnav-preview-panel";
    panel.setAttribute("role", "tooltip");
    panel.setAttribute("aria-label", "Conversation preview");

    // Copy platform theme class from sidebar for correct theming
    if (state.sidebar) {
      panel.className = state.sidebar.className.split(" ")
        .filter(c => c.startsWith("theme-")).join(" ");
    }

    document.body.appendChild(panel);
    state.previewPanel = panel;

    // Keep panel visible while the user hovers over it
    panel.addEventListener("mouseenter", () => cancelPreviewHide());
    panel.addEventListener("mouseleave", () => schedulePreviewHide());

    return panel;
  }

  function syncPreviewHighlight() {
    // Update preview item highlights to match active item (reactive sync)
    const items = getNavItems();
    const previewItems = state.previewPanel?.querySelectorAll(".cnav-preview-item") || [];

    if (previewItems.length === items.length) {
      previewItems.forEach((previewItem, idx) => {
        const isActive = items[idx] === state.activeItem;
        previewItem.classList.toggle("cnav-preview-active", isActive);
      });
    }
  }

  function scrollPreviewActiveIntoView() {
    const panel = state.previewPanel;
    if (!panel) return;

    const list = panel.querySelector(".cnav-preview-list");
    const activeItem = list?.querySelector(".cnav-preview-active");
    if (!list || !activeItem) return;

    // Use rAF to ensure panel has layout if it was just shown/populated
    requestAnimationFrame(() => {
      const panelHeight = list.clientHeight;
      if (panelHeight <= 0) return;

      const itemTop = activeItem.offsetTop;
      const itemHeight = activeItem.offsetHeight;
      const maxScrollTop = Math.max(list.scrollHeight - panelHeight, 0);
      const targetScroll = Math.max(
        0,
        Math.min(itemTop - panelHeight / 2 + itemHeight / 2, maxScrollTop)
      );

      // Only scroll if there's a meaningful difference
      if (Math.abs(list.scrollTop - targetScroll) < 1) return;

      list.scrollTo({
        top: targetScroll,
        behavior: "smooth"
      });
    });
  }

  function populatePreviewPanel() {
    const panel = state.previewPanel;
    if (!panel) return;

    // Skip re-render if nothing changed
    if (state.previewCachedCount === state.messageCount) return;
    state.previewCachedCount = state.messageCount;

    panel.innerHTML = "";

    // Header
    const header = document.createElement("div");
    header.className = "cnav-preview-header";
    header.textContent = `${state.messageCount} message${state.messageCount !== 1 ? "s" : ""}`;
    panel.appendChild(header);

    // Build list from existing nav items â€” zero DOM re-scanning
    const items = getNavItems();
    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "cnav-preview-empty";
      empty.textContent = "No messages yet";
      panel.appendChild(empty);
      return;
    }

    const listEl = document.createElement("div");
    listEl.className = "cnav-preview-list";

    items.forEach((navItem) => {
      const idx = navItem.dataset.index;
      // Read preview text from the tooltip already attached to the nav item
      const tooltip = navItem.querySelector(".cnav-tooltip");
      const text = tooltip ? tooltip.textContent : `Message ${idx}`;

      const row = document.createElement("button");
      row.type = "button";
      row.className = "cnav-preview-item";
      if (navItem === state.activeItem) row.classList.add("cnav-preview-active");

      const numSpan = document.createElement("span");
      numSpan.className = "cnav-preview-num";
      numSpan.textContent = idx;

      const textSpan = document.createElement("span");
      textSpan.className = "cnav-preview-text";
      textSpan.textContent = text;

      row.appendChild(numSpan);
      row.appendChild(textSpan);

      // Click â†’ navigate (reuses existing nav item click)
      row.addEventListener("click", (e) => {
        e.preventDefault();
        navItem.click();
        hidePreviewPanel();
      });

      listEl.appendChild(row);
    });

    panel.appendChild(listEl);
    // Ensure active item is visible in the freshly populated list
    scrollPreviewActiveIntoView();
  }

  function showPreviewPanel() {
    cancelPreviewHide();
    const panel = buildPreviewPanel();
    populatePreviewPanel();

    // Position: anchored to the left edge of the sidebar / logo trigger
    const anchor = state.collapsed ? state.logoTrigger : state.sidebar;
    if (anchor) {
      const rect = anchor.getBoundingClientRect();
      const panelWidth = 280;
      let left = rect.left - panelWidth - 10;

      // Viewport overflow guard â€” flip to right side if needed
      if (left < 8) left = rect.right + 10;

      panel.style.top = `${rect.top}px`;
      panel.style.left = `${left}px`;
      panel.style.maxHeight = `${rect.height > 100 ? rect.height : Math.min(window.innerHeight * 0.6, 420)}px`;
    }

    requestAnimationFrame(() => panel.classList.add("cnav-preview-visible"));
  }

  function hidePreviewPanel() {
    cancelPreviewHide();
    if (state.previewPanel) {
      state.previewPanel.classList.remove("cnav-preview-visible");
    }
  }

  function schedulePreviewHide() {
    cancelPreviewHide();
    state.previewHideTimer = setTimeout(hidePreviewPanel, PREVIEW_HIDE_DELAY);
  }

  function cancelPreviewHide() {
    if (state.previewHideTimer) {
      clearTimeout(state.previewHideTimer);
      state.previewHideTimer = null;
    }
  }

  function attachPreviewHoverEvents() {
    // Sidebar hover (expanded state)
    if (state.sidebar) {
      state.sidebar.addEventListener("mouseenter", () => {
        if (!state.collapsed) showPreviewPanel();
      });
      state.sidebar.addEventListener("mouseleave", () => schedulePreviewHide());
    }

    // Logo trigger hover (collapsed state)
    if (state.logoTrigger) {
      state.logoTrigger.addEventListener("mouseenter", () => {
        if (state.collapsed) showPreviewPanel();
      });
      state.logoTrigger.addEventListener("mouseleave", () => schedulePreviewHide());
    }
  }

  function createActionButton(label, svgHTML, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cnav-action-btn";
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.innerHTML = svgHTML;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      onClick();
    });
    return btn;
  }

  function createNavItem(message, index) {
    const text = state.currentPlatform.getMessageText(message);
    const preview = truncate(text);

    const item = document.createElement("button");
    item.type = "button";
    item.className = NAV_ITEM_CLASS;
    item.setAttribute("role", "listitem");
    item.setAttribute("aria-label", `Message ${index}: ${preview}`);
    item.dataset.index = index;

    const num = document.createElement("span");
    num.className = "cnav-item-num";
    num.textContent = index;

    const dot = document.createElement("span");
    dot.className = "cnav-item-dot";

    item.appendChild(num);
    item.appendChild(dot);

    if (preview) {
      const tooltip = document.createElement("span");
      tooltip.className = "cnav-tooltip";
      tooltip.textContent = preview;
      item.appendChild(tooltip);
    }

    item.addEventListener("click", (e) => {
      e.preventDefault();
      // Lock navigation BEFORE scrolling to prevent scroll-spy interference
      lockNavigation();
      message.scrollIntoView({ behavior: "smooth", block: "center" });
      setActive(item);
    });

    item.addEventListener("mousedown", () => {
      item.style.transform = "scale(0.93)";
    });
    item.addEventListener("mouseup", () => {
      item.style.transform = "";
    });

    observeMessage(message, item);
    return item;
  }

  function scrollNavItemIntoView(item) {
    const container = state.list;
    if (!container || !item) return;

    // Use rAF to ensure item layout is complete (especially for newly registered items)
    requestAnimationFrame(() => {
      const containerHeight = container.clientHeight;
      if (containerHeight <= 0) return;

      const itemTop = item.offsetTop;
      const itemHeight = item.offsetHeight;
      const maxScrollTop = Math.max(container.scrollHeight - containerHeight, 0);
      const targetScroll = Math.max(
        0,
        Math.min(itemTop - containerHeight / 2 + itemHeight / 2, maxScrollTop)
      );

      if (Math.abs(container.scrollTop - targetScroll) < 1) return;

      container.scrollTo({
        top: targetScroll,
        behavior: "smooth"
      });
    });
  }

  function setActive(item) {
    if (!item) return;

    if (state.activeItem !== item) {
      if (state.activeItem) state.activeItem.classList.remove("cnav-active");
      item.classList.add("cnav-active");
      state.activeItem = item;

      syncPreviewHighlight();
      updateNavButtons();

      const message = state.navItemMessageMap.get(item);
      if (message) highlightMessage(message);
    }

    scrollNavItemIntoView(item);
    scrollPreviewActiveIntoView();
  }

  /** Highlight the active message in the chat UI */
  function highlightMessage(message) {
    if (state.activeMessage === message) return;
    if (state.activeMessage) {
      state.activeMessage.classList.remove("cnav-active-message");
      state.activeMessage.removeAttribute("data-cnav-platform");
    }
    state.activeMessage = message || null;
    if (message) {
      message.classList.add("cnav-active-message");
      // Expose platform ID so CSS can use platform-specific colors
      // (message elements live outside #cnav-sidebar scope, so CSS vars don't reach them)
      if (state.currentPlatform) {
        message.setAttribute("data-cnav-platform", state.currentPlatform.id);
      }
    }
  }

  function getNavItems() {
    return state.list ? Array.from(state.list.querySelectorAll(`.${NAV_ITEM_CLASS}`)) : [];
  }

  function getActiveIndex() {
    if (!state.activeItem) return -1;
    const items = getNavItems();
    return items.indexOf(state.activeItem);
  }

  function navigateStep(direction) {
    const items = getNavItems();
    if (!items.length) return;

    let targetIdx;
    const currentIdx = getActiveIndex();

    if (currentIdx === -1) {
      targetIdx = direction > 0 ? 0 : items.length - 1;
    } else {
      targetIdx = currentIdx + direction;
    }

    if (targetIdx < 0 || targetIdx >= items.length) return;

    const targetItem = items[targetIdx];
    if (!targetItem) return;

    lockNavigation();
    setActive(targetItem);

    const message = state.navItemMessageMap.get(targetItem);
    if (message) {
      message.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function updateNavButtons() {
    const items = getNavItems();
    const idx = getActiveIndex();

    if (state.prevBtn) {
      const atStart = items.length === 0 || idx === 0;
      state.prevBtn.disabled = atStart;
      state.prevBtn.classList.toggle("cnav-action-disabled", atStart);
      // Highlight when there IS a previous message to navigate to
      state.prevBtn.style.borderColor = !atStart ? "var(--cnav-accent)" : "";
      state.prevBtn.style.color = !atStart ? "var(--cnav-accent)" : "";
    }
    if (state.nextBtn) {
      const atEnd = items.length === 0 || idx === items.length - 1;
      state.nextBtn.disabled = atEnd;
      state.nextBtn.classList.toggle("cnav-action-disabled", atEnd);
      state.nextBtn.style.borderColor = !atEnd ? "var(--cnav-accent)" : "";
      state.nextBtn.style.color = !atEnd ? "var(--cnav-accent)" : "";
    }
  }
  /**
   * Scroll-spy: picks the TOPMOST visible message to avoid flicker
   * when multiple messages are in view. Respects navigation lock.
   * Maintains visibleMessages Set to track all currently visible messages,
   * since IntersectionObserver entries only contain changed entries.
   * Uses cached scrollContainer as the root element for intersection detection.
   */
  function observeMessage(message, navItem) {
    if (!state.scrollContainer) {
      state.scrollContainer = getScrollContainer();
    }

    if (!state.scrollSpyObserver) {
      state.scrollSpyObserver = new IntersectionObserver(
        (entries) => {
          // Update visibility state for all entries
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              state.visibleMessages.add(entry.target);
            } else {
              state.visibleMessages.delete(entry.target);
            }
          });

          // Skip if user just clicked (navigation is locked)
          if (state.navLocked || state.scrollSpyPending) return;

          // Throttle rapid-fire observer callbacks
          state.scrollSpyPending = true;
          requestAnimationFrame(() => {
            state.scrollSpyPending = false;
            if (state.navLocked) return;

            // Find the topmost visible message from all currently visible messages
            const sorted = [...state.visibleMessages].sort(
              (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top
            );
            if (!sorted.length) return;

            const item = state.messageNavMap.get(sorted[0]);
            if (item && item !== state.activeItem) {
              setActive(item);
            }
          });
        },
        {
          root: state.scrollContainer !== document.documentElement ? state.scrollContainer : null,
          rootMargin: "-15% 0px -65% 0px",
          threshold: 0.1
        }
      );
    }
    state.messageNavMap.set(message, navItem);
    state.navItemMessageMap.set(navItem, message);
    state.scrollSpyObserver.observe(message);
  }


  /**
   * Scan for all user messages in the current page.
   * Uses platform adapter to find messages, deduplicates, and registers each one.
   * Called on init, after mutations, and after navigation.
   */
  function scanExisting(isInitial = false) {
    const result = window.__ConvNav.Platforms.findUserMessages(state.currentPlatform);
    if (!result.elements || result.elements.length === 0) {
      if (window.__ConvNav.DEBUG) {
        console.debug("[ConvNav] No messages found with selector:", result.selectorUsed);
      }
      return;
    }

    // Capture current last item to determine if we should auto-follow
    let lastItem = null;
    const existingItems = getNavItems();
    if (existingItems.length > 0) {
      lastItem = existingItems[existingItems.length - 1];
    }

    for (const el of result.elements) {
      const newItem = registerMessage(el, isInitial, lastItem);
      if (newItem) {
        lastItem = newItem;
      }
    }

    // Batch update after all registrations
    updateNavButtons();
  }

  function registerMessage(message, isInitial = false, lastItemBefore = null) {
    if (!message || message.nodeType !== Node.ELEMENT_NODE) return null;
    if (message.hasAttribute(NAV_ATTR)) return null;

    // Skip if an ancestor or descendant is already registered
    if (message.closest(`[${NAV_ATTR}]`)) return null;
    if (message.querySelector(`[${NAV_ATTR}]`)) return null;

    const text = state.currentPlatform.getMessageText(message);
    if (!text || text.trim().length === 0) return null;

    // Auto-focus logic:
    // Only auto-activate if:
    // 1. It's not an initial scan (prevents jumping on page load)
    // 2. AND (we have no active item OR the user was already looking at the last message)
    // This respects manual browsing of older messages.
    const shouldAutoActivate = !isInitial && (!state.activeItem || state.activeItem === lastItemBefore);

    // Assign a stable unique ID
    const uid = generateUid();
    message.setAttribute(CNAV_UID_ATTR, uid);
    message.setAttribute(NAV_ATTR, "true");

    state.messageCount++;
    const item = createNavItem(message, state.messageCount);
    item.dataset.uid = uid;
    state.list.appendChild(item);
    updateBadge();

    if (shouldAutoActivate) {
      // Small delay via setActive's internal rAF ensures DOM is ready
      setActive(item);
    }

    return item;
  }

  function updateBadge() {
    if (!state.badge) return;
    const newCount = String(state.messageCount);
    if (state.badge.textContent !== newCount) {
      state.badge.textContent = newCount;
      state.badge.style.transform = "scale(1.25)";
      state.badge.style.transition = "transform 200ms cubic-bezier(0.34,1.56,0.64,1)";
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          state.badge.style.transform = "";
        });
      });
    }
  }

  /**
   * Debounced mutation observer â€” batches rapid DOM changes to avoid
   * re-indexing on every minor Gemini/Claude re-render.
   */
  function startMutationObserver() {
    if (state.observer) state.observer.disconnect();

    const processMutations = () => {
      // Full rescan is safer than per-node matching, and debounce keeps it cheap
      scanExisting();
    };

    state.observer = new MutationObserver(() => {
      if (state.mutationTimer) clearTimeout(state.mutationTimer);
      state.mutationTimer = setTimeout(processMutations, MUTATION_DEBOUNCE_MS);
    });

    state.observer.observe(document.body, { childList: true, subtree: true });
  }

  function reset() {
    // Reset all state fields to defaults
    state.messageCount = 0;
    state.uidCounter = 0;
    if (state.list) state.list.innerHTML = "";
    if (state.scrollSpyObserver) {
      state.scrollSpyObserver.disconnect();
      state.scrollSpyObserver = null;
    }
    state.visibleMessages.clear();
    state.activeItem = null;
    // Clear message highlight
    if (state.activeMessage) {
      state.activeMessage.classList.remove("cnav-active-message");
      state.activeMessage.removeAttribute("data-cnav-platform");
      state.activeMessage = null;
    }
    // Remove all message highlights from DOM
    document.querySelectorAll(".cnav-active-message").forEach(el => {
      el.classList.remove("cnav-active-message");
      el.removeAttribute("data-cnav-platform");
    });
    state.navLocked = false;
    if (state.navLockTimer) { clearTimeout(state.navLockTimer); state.navLockTimer = null; }
    if (state.mutationTimer) { clearTimeout(state.mutationTimer); state.mutationTimer = null; }
    if (state.pendingNavObserver) { state.pendingNavObserver.disconnect(); state.pendingNavObserver = null; }
    state.scrollContainer = null; // Clear cached scroll container for fresh detection
    state.previewCachedCount = -1; // Force preview re-render on next hover
    updateBadge();
    updateNavButtons();

    document.querySelectorAll(`[${NAV_ATTR}]`).forEach((el) => {
      el.removeAttribute(NAV_ATTR);
      el.removeAttribute(CNAV_UID_ATTR);
    });
  }

  /**
   * Waits for the first matching message element to appear after a
   * navigation change, then fires callback. Safer than a fixed timeout.
   */
  function waitForFirstMessage(callback, timeout = 5000) {
    // Cancel any previous pending observer (handles rapid navigation)
    if (state.pendingNavObserver) {
      state.pendingNavObserver.disconnect();
      state.pendingNavObserver = null;
    }

    const sel = state.currentPlatform.userMessageSelector.split(",")[0].trim();

    // Already present â€” run immediately
    try {
      if (document.querySelector(sel)) {
        callback();
        return;
      }
    } catch (_) { }

    const start = Date.now();
    state.pendingNavObserver = new MutationObserver(() => {
      try {
        if (document.querySelector(sel)) {
          state.pendingNavObserver.disconnect();
          state.pendingNavObserver = null;
          callback();
        } else if (Date.now() - start > timeout) {
          state.pendingNavObserver.disconnect();
          state.pendingNavObserver = null;
        }
      } catch (_) {
        state.pendingNavObserver.disconnect();
        state.pendingNavObserver = null;
      }
    });
    state.pendingNavObserver.observe(document.body, { childList: true, subtree: true });
  }

  function watchUrlChanges() {
    state.lastUrl = location.href;
    state.urlCheckInterval = setInterval(() => {
      if (location.href !== state.lastUrl) {
        state.lastUrl = location.href;
        reset();
        waitForFirstMessage(() => scanExisting(true));
      }
    }, 500);
  }

  function startRescan() {
    let attempts = 0;
    const MAX = 8;
    const run = () => {
      if (attempts++ >= MAX) return;
      scanExisting();
      // Exponential backoff: 1s, 2s, 4s, 8s, 16s, 32s, capped at 30s
      state.rescanInterval = setTimeout(run, Math.min(1000 * Math.pow(2, attempts), 30000));
    };
    // Start first rescan after 1s
    state.rescanInterval = setTimeout(run, 1000);
  }

  function addKeyboardNav() {
    state.keydownHandler = (e) => {
      // Ignore if user is typing in an input, textarea, or contenteditable element
      if (
        e.target.tagName === "INPUT" ||
        e.target.tagName === "TEXTAREA" ||
        e.target.isContentEditable
      ) {
        return;
      }

      if (!e.altKey) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        navigateStep(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        navigateStep(-1);
      }
    };
    document.addEventListener("keydown", state.keydownHandler);
  }

  function init(platform) {
    state.currentPlatform = platform;
    state.scrollContainer = getScrollContainer(); // Cache scroll container once at init
    buildSidebar(platform);

    if (platform.id === "gemini") {
      if (window.__ConvNav.DEBUG) {
        console.debug("[ConvNav] Gemini detected — waiting for first message");
      }
      waitForFirstMessage(() => {
        startMutationObserver();
        scanExisting(true);
      });
    } else {
      startMutationObserver();
      scanExisting(true);
    }

    watchUrlChanges();
    startRescan();
    addKeyboardNav();
  }

  function destroy() {
    if (state.observer) state.observer.disconnect();
    if (state.scrollSpyObserver) state.scrollSpyObserver.disconnect();
    if (state.urlCheckInterval) clearInterval(state.urlCheckInterval);
    if (state.rescanInterval) clearTimeout(state.rescanInterval);
    if (state.navLockTimer) clearTimeout(state.navLockTimer);
    if (state.mutationTimer) clearTimeout(state.mutationTimer);
    if (state.pendingNavObserver) { state.pendingNavObserver.disconnect(); state.pendingNavObserver = null; }
    if (state.keydownHandler) {
      document.removeEventListener("keydown", state.keydownHandler);
      state.keydownHandler = null;
    }
    state.sidebar?.remove();
    state.logoTrigger?.remove();
    state.previewPanel?.remove();
    if (state.previewHideTimer) clearTimeout(state.previewHideTimer);
    state.observer = null;
    state.scrollSpyObserver = null;
    state.scrollContainer = null;
    state.sidebar = null;
    state.list = null;
    state.badge = null;
    state.prevBtn = null;
    state.nextBtn = null;
    state.logoTrigger = null;
    state.previewPanel = null;
    state.previewCachedCount = -1;
  }

  return { init, destroy, reset };
})();

