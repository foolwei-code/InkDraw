let fallbackWindowId: number | null = null;

async function openFallbackPopupWindow(): Promise<void> {
  const boardUrl = chrome.runtime.getURL("board.html");

  if (fallbackWindowId !== null) {
    try {
      await chrome.windows.update(fallbackWindowId, { focused: true });
      return;
    } catch {
      fallbackWindowId = null;
    }
  }

  const created = await chrome.windows.create({
    url: boardUrl,
    type: "popup",
    width: 980,
    height: 680,
  });

  if (created?.id !== undefined) {
    fallbackWindowId = created.id;
  }
}

chrome.windows.onRemoved.addListener((windowId) => {
  if (windowId === fallbackWindowId) {
    fallbackWindowId = null;
  }
});

chrome.action.onClicked.addListener(async (tab) => {
  const tabId = tab.id;
  const url = tab.url ?? "";

  // Restricted browser pages cannot inject content scripts; open a compact popup window instead
  const isRestrictedPage =
    !tabId ||
    url.startsWith("chrome://") ||
    url.startsWith("chrome-extension://") ||
    url.startsWith("edge://") ||
    url.startsWith("about:") ||
    url.startsWith("https://chromewebstore.google.com") ||
    url.startsWith("https://chrome.google.com/webstore");

  if (isRestrictedPage) {
    await openFallbackPopupWindow();
    return;
  }

  try {
    // Check if InkDraw floating board is already mounted in this tab
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const toggle = (
          window as unknown as { __INKDRAW_TOGGLE__?: () => void }
        ).__INKDRAW_TOGGLE__;
        if (typeof toggle === "function") {
          toggle();
          return true;
        }
        return false;
      },
    });

    const alreadyMounted = Boolean(results?.[0]?.result);
    if (!alreadyMounted) {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      });
    }
  } catch {
    // If the page still blocks script injection (e.g. local PDF/file without permission),
    // fall back gracefully to a standalone popup window.
    await openFallbackPopupWindow();
  }
});
