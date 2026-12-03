import { openNewTabWithUrl } from "../utils/openTabUtils";
import { IMAGE_FORMATS } from "../utils/searchUtils";

const GOOGLE_BACKSTORY_URL = "file:///Users/tguillet/Downloads/backstory.html";
const UPLOAD_WAIT_MS = 15000;
const UPLOAD_SETTLE_MS = 400;

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

// Runs inside the backstory page: waits for the file input and fills it.
const injectImageInUpload = (dataUrl, fileName, waitMs, settleMs) =>
  new Promise((resolve) => {
    // Must live inside this function: only its body is serialized into the page.
    const findFileInput = (root = document) => {
      // here we add "FileData" to make sure we select the right input file
      const direct =
        root.querySelector('input[type="file"][name="Filedata"]') ||
        root.querySelector('input[type="file"]');
      if (direct) return direct;
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot) {
          const found = findFileInput(el.shadowRoot);
          if (found) return found;
        }
      }
      return null;
    };

    const fill = (input) => {
      const [header, b64] = dataUrl.split(",");
      const mime = header.match(/data:(.*?);/)?.[1] || "image/png";
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const file = new File([bytes], fileName, { type: mime });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      resolve({ ok: true, href: location.href });
    };

    const report = () => ({
      ok: false,
      href: location.href,
      readyState: document.readyState,
      frames: document.querySelectorAll("iframe").length,
      fileInputs: [...document.querySelectorAll('input[type="file"]')].map(
        (i) => i.name || "(no name)",
      ),
    });

    // Fill only once the page has stopped changing, so the app has finished
    // loading the user session before it receives the file.
    let settleTimer;
    const trySettle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const input = findFileInput();
        if (input) {
          observer.disconnect();
          clearTimeout(timeout);
          fill(input);
        }
      }, settleMs);
    };
    const observer = new MutationObserver(trySettle);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
    });
    const timeout = setTimeout(() => {
      observer.disconnect();
      clearTimeout(settleTimer);
      const input = findFileInput();
      if (input) fill(input);
      else resolve(report());
    }, waitMs);
    trySettle();
  });

export const googleBackstoryRequestUrl = async (imgUrl) => {
  const response = await fetch(imgUrl);
  if (!response.ok) {
    throw new Error(`[backstory] Unable to fetch image: ${response.status}`);
  }
  const blob = await response.blob();
  const dataUrl = await blobToDataUrl(blob);
  const extension = (blob.type.split("/")[1] || "png").split("+")[0];

  const tab = await browser.tabs.create({ url: GOOGLE_BACKSTORY_URL });
  const stopListening = () => browser.tabs.onUpdated.removeListener(onUpdated);
  const onUpdated = async (tabId, changeInfo) => {
    if (tabId !== tab.id || changeInfo.status !== "complete") return;
    console.info("[backstory] tab loaded, injecting");
    try {
      const [injection] = await browser.scripting.executeScript({
        target: { tabId: tab.id },
        func: injectImageInUpload,
        args: [dataUrl, `image.${extension}`, UPLOAD_WAIT_MS, UPLOAD_SETTLE_MS],
      });
      if (injection?.result?.ok) {
        console.info("[backstory] file set on", injection.result.href);
        stopListening();
        return;
      }
      console.error("[backstory] file input not found", injection?.result);
    } catch (error) {
      // Page navigated away (redirect/login) or is not scriptable: wait for the next load.
      console.error("[backstory] injection failed", error);
    }
  };
  browser.tabs.onUpdated.addListener(onUpdated);
  browser.tabs.onRemoved.addListener(function onRemoved(tabId) {
    if (tabId !== tab.id) return;
    stopListening();
    browser.tabs.onRemoved.removeListener(onRemoved);
  });
};
