import { openNewTabWithUrl } from "../utils/openTabUtils";
import { IMAGE_FORMATS } from "../utils/searchUtils";

const GOOGLE_BACKSTORY_URL = "https://deepmind.google.com/backstory/start";
const UPLOAD_WAIT_MS = 15000;
const UPLOAD_SETTLE_MS = 400;
const EFFECT_WAIT_MS = 3000;

const blobToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

// Runs inside the backstory page. Tries each upload technique in order and
// stops at the first one that changes the page. Returns a detailed trace.
const injectImageInUpload = async (
  dataUrl,
  fileName,
  waitMs,
  settleMs,
  effectMs,
) => {
  const trace = [];
  const log = (step, detail) => {
    trace.push({ step, ...detail });
    console.log("[backstory-probe]", step, detail ?? "");
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const q = (s, root = document) => root.querySelector(s);

  const findFileInput = (root = document) => {
    const direct =
      q('input[type="file"][name="Filedata"]', root) ||
      q('input[type="file"]', root);
    if (direct) return direct;
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) {
        const found = findFileInput(el.shadowRoot);
        if (found) return found;
      }
    }
    return null;
  };
  const zone = () => q("[xapscottyuploaderdropzone]");
  const trigger = () => q("[xapscottyuploadertrigger]");

  const makeTransfer = () => {
    const [header, b64] = dataUrl.split(",");
    const mime = header.match(/data:(.*?);/)?.[1] || "image/png";
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], fileName, { type: mime }));
    return transfer;
  };
  const fire = (el, ev) => el.dispatchEvent(ev);
  const dragSeq = (el) =>
    ["dragenter", "dragover", "drop"].forEach((type) =>
      fire(
        el,
        new DragEvent(type, {
          bubbles: true,
          cancelable: true,
          dataTransfer: makeTransfer(),
        }),
      ),
    );
  const paste = (el) =>
    fire(
      el,
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: makeTransfer(),
      }),
    );
  const need = (el, what) => {
    if (!el) throw new Error(`${what} not found`);
    return el;
  };

  const techniques = {
    "A input.files + input/change": () => {
      const i = need(findFileInput(), "file input");
      i.files = makeTransfer().files;
      fire(i, new Event("input", { bubbles: true }));
      fire(i, new Event("change", { bubbles: true }));
    },
    "B input.files native setter + change": () => {
      const i = need(findFileInput(), "file input");
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "files",
      ).set.call(i, makeTransfer().files);
      fire(i, new Event("change", { bubbles: true }));
    },
    "C hover trigger then input.files + change": async () => {
      const t = need(trigger(), "trigger");
      ["pointerover", "mouseover", "mouseenter", "mousemove"].forEach((type) =>
        fire(t, new MouseEvent(type, { bubbles: true })),
      );
      await sleep(500);
      const i = need(findFileInput(), "file input after hover");
      i.files = makeTransfer().files;
      fire(i, new Event("change", { bubbles: true }));
    },
    "D drop on dropzone": () => dragSeq(need(zone(), "dropzone")),
    "E drop on bcks-select-image": () =>
      dragSeq(need(q("bcks-select-image"), "bcks-select-image")),
    "F drop on element at dropzone center": () => {
      const r = need(zone(), "dropzone").getBoundingClientRect();
      dragSeq(
        need(
          document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
          "element at point",
        ),
      );
    },
    "G drop on body": () => dragSeq(document.body),
    "H drop on document": () => dragSeq(document),
    "I paste on dropzone": () => {
      const z = need(zone(), "dropzone");
      z.focus?.();
      paste(z);
    },
    "J paste on document": () => paste(document),
    "K paste on activeElement/body": () =>
      paste(document.activeElement || document.body),
  };

  const snapshot = () => ({
    text: document.body.innerText.length,
    imgs: document.images.length,
    nodes: document.getElementsByTagName("*").length,
    zone: !!zone(),
    requests: performance.getEntriesByType("resource").length,
  });
  const changed = (a, b) =>
    a.text !== b.text ||
    a.imgs !== b.imgs ||
    a.zone !== b.zone ||
    a.requests !== b.requests ||
    Math.abs(a.nodes - b.nodes) > 5;

  // Wait until the uploader UI exists and the page has stopped changing.
  await new Promise((resolve) => {
    let settleTimer;
    const done = () => {
      observer.disconnect();
      clearTimeout(settleTimer);
      clearTimeout(timeout);
      resolve();
    };
    const trySettle = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        if (findFileInput() || zone() || trigger()) done();
      }, settleMs);
    };
    const observer = new MutationObserver(trySettle);
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
    });
    const timeout = setTimeout(done, waitMs);
    trySettle();
  });

  log("ready", {
    href: location.href,
    readyState: document.readyState,
    fileInputs: [...document.querySelectorAll('input[type="file"]')].map(
      (i) => i.name || "(no name)",
    ),
    hasTrigger: !!trigger(),
    hasDropzone: !!zone(),
    hasSelectImage: !!q("bcks-select-image"),
    bodyText: document.body?.innerText?.slice(0, 200),
  });

  for (const [name, run] of Object.entries(techniques)) {
    const before = snapshot();
    try {
      await run();
    } catch (error) {
      log(`SKIP ${name}`, { reason: error.message });
      continue;
    }
    await sleep(effectMs);
    const after = snapshot();
    if (changed(before, after)) {
      log(`WORKS ${name}`, { before, after });
      return { ok: true, technique: name, trace };
    }
    log(`no effect ${name}`, { before, after });
  }
  return { ok: false, trace };
};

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
    for (const world of ["ISOLATED", "MAIN"]) {
      try {
        const [injection] = await browser.scripting.executeScript({
          target: { tabId: tab.id },
          world,
          func: injectImageInUpload,
          args: [
            dataUrl,
            `image.${extension}`,
            UPLOAD_WAIT_MS,
            UPLOAD_SETTLE_MS,
            EFFECT_WAIT_MS,
          ],
        });
        const result = injection?.result;
        console.info(`[backstory] world=${world}`, result);
        if (result?.ok) {
          console.info(
            `[backstory] WORKING: ${result.technique} (world=${world})`,
          );
          stopListening();
          return;
        }
      } catch (error) {
        // Page navigated away (redirect/login): wait for the next load.
        console.error(`[backstory] injection failed (world=${world})`, error);
        return;
      }
    }
    console.error("[backstory] no technique worked");
  };
  browser.tabs.onUpdated.addListener(onUpdated);
  browser.tabs.onRemoved.addListener(function onRemoved(tabId) {
    if (tabId !== tab.id) return;
    stopListening();
    browser.tabs.onRemoved.removeListener(onRemoved);
  });
};
