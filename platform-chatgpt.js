/**
 * ChatGPT Platform Adapter
 * Registers the ChatGPT-specific selectors and message extraction logic.
 */
(() => {
  "use strict";

  const chatgptAdapter = {
    id: "chatgpt",
    name: "ChatGPT",
    theme: "theme-chatgpt",
    urlPatterns: [/chat\.openai\.com/, /chatgpt\.com/],
    userMessageSelector: "[data-message-author-role='user']",
    messageContainerSelector: "[role='presentation'], main",
    getMessageText(el) {
      return (el.textContent || "").replace(/\s+/g, " ").trim();
    },
  };

  window.__ConvNav.Platforms.register("chatgpt", chatgptAdapter);
})();
