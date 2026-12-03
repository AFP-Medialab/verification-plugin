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

// Runs inside the backstory page. The upload input is only created by the
// uploader library once its trigger button is hovered, so hover it first.
const injectImageInUpload = (dataUrl, fileName, waitMs, settleMs) =>
  new Promise((resolve) => {
    const findFileInput = () =>
      document.querySelector('input[type="file"][name="Filedata"]') ||
      document.querySelector('input[type="file"]');

    const fill = (input) => {
      const [header, b64] = dataUrl.split(",");
      const mime = header.match(/data:(.*?);/)?.[1] || "image/png";
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], fileName, { type: mime }));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      resolve({ ok: true, href: location.href });
    };

    const fail = () =>
      resolve({
        ok: false,
        href: location.href,
        hasTrigger: !!document.querySelector("[xapscottyuploadertrigger]"),
        fileInputs: document.querySelectorAll('input[type="file"]').length,
      });

    const hoverTrigger = (trigger) =>
      ["pointerover", "mouseover", "mouseenter", "mousemove"].forEach((type) =>
        trigger.dispatchEvent(new MouseEvent(type, { bubbles: true })),
      );

    // Once the trigger exists and the page stopped changing, hover it and
    // poll until the input shows up.
    const onTriggerReady = (trigger) => {
      hoverTrigger(trigger);
      const poll = setInterval(() => {
        const input = findFileInput();
        if (!input) return;
        clearInterval(poll);
        clearTimeout(timeout);
        fill(input);
      }, 100);
      timeout = setTimeout(() => {
        clearInterval(poll);
        fail();
      }, waitMs);
    };

    let timeout;
    let settleTimer;
    const trySettle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        const trigger = document.querySelector("[xapscottyuploadertrigger]");
        if (!trigger) return;
        observer.disconnect();
        clearTimeout(timeout);
        onTriggerReady(trigger);
      }, settleMs);
    };
    const observer = new MutationObserver(trySettle);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
    });
    timeout = setTimeout(() => {
      observer.disconnect();
      clearTimeout(settleTimer);
      fail();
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
  const stopListening = () => {
    browser.tabs.onUpdated.removeListener(onUpdated);
    browser.tabs.onRemoved.removeListener(onRemoved);
  };
  const onRemoved = (tabId) => {
    if (tabId === tab.id) stopListening();
  };
  const onUpdated = async (tabId, changeInfo) => {
    if (tabId !== tab.id || changeInfo.status !== "complete") return;
    try {
      const [injection] = await browser.scripting.executeScript({
        target: { tabId: tab.id },
        func: injectImageInUpload,
        args: [dataUrl, `image.${extension}`, UPLOAD_WAIT_MS, UPLOAD_SETTLE_MS],
      });
      if (injection?.result?.ok) {
        stopListening();
        return;
      }
      console.error("[backstory] file input not found", injection?.result);
    } catch (error) {
      // Page navigated away (redirect/login): wait for the next load.
      console.error("[backstory] injection failed", error);
    }
  };
  browser.tabs.onUpdated.addListener(onUpdated);
  browser.tabs.onRemoved.addListener(onRemoved);
};
