import { openNewTabWithUrl } from "../utils/openTabUtils";
import { IMAGE_FORMATS } from "../utils/searchUtils";

const GOOGLE_BACKSTORY_URL = "https://deepmind.google.com/backstory/start";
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
    const fill = (input) => {
      const [header, b64] = dataUrl.split(",");
      const mime = header.match(/data:(.*?);/)?.[1] || "image/png";
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const file = new File([bytes], fileName, { type: mime });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      if (input) {
        input.files = transfer.files;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        const target = document.body;
        ["dragenter", "dragover", "drop"].forEach((type) =>
          target.dispatchEvent(
            new DragEvent(type, {
              bubbles: true,
              cancelable: true,
              dataTransfer: transfer,
            }),
          ),
        );
      }
      resolve(true);
    };

    // Fill only once the page has stopped changing, so the app has finished
    // loading the user session before it receives the file.
    let settleTimer;
    const trySettle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const input = document.querySelector('input[type="file"]');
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
      fill(document.querySelector('input[type="file"]'));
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
  const onUpdated = async (tabId, changeInfo) => {
    if (tabId !== tab.id || changeInfo.status !== "complete") return;
    browser.tabs.onUpdated.removeListener(onUpdated);
    await browser.scripting.executeScript({
      target: { tabId: tab.id },
      func: injectImageInUpload,
      args: [dataUrl, `image.${extension}`, UPLOAD_WAIT_MS, UPLOAD_SETTLE_MS],
    });
  };
  browser.tabs.onUpdated.addListener(onUpdated);
};
