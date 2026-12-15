import { ROLES, canUserSeeTool } from "@/constants/roles";
import {
  handleRecordedMessage,
  handleRecorderOnCommit,
  handleSNARecorderChromeMessage,
  initializeMessageHandler,
} from "@/utils/snaRecorderMessageHandler";
import { trackEvent } from "@Shared/GoogleAnalytics/MatomoAnalyticsCore";
import { googleBackstoryRequestUrl } from "@Shared/ReverseSearch/engines/googleBackstory";
import { metaDetectorRequestUrl } from "@Shared/ReverseSearch/engines/metaDetector";
import { openaiDetectorRequestUrl } from "@Shared/ReverseSearch/engines/openai";
import { synthIdRequestUrl } from "@Shared/ReverseSearch/engines/synthId";
import {
  SEARCH_ENGINE_SETTINGS,
  reverseImageSearch,
  reverseImageSearchAll,
} from "@Shared/ReverseSearch/reverseSearchUtils";
import { openTabs } from "@Shared/ReverseSearch/utils/openTabUtils";
import { getImgUrl } from "@Shared/ReverseSearch/utils/searchUtils";

export default defineBackground(() => {
  // Browser detection
  const isFirefox = import.meta.env.BROWSER === "firefox";
  const browserName = import.meta.env.BROWSER;

  // Initialize the message handler
  initializeMessageHandler();

  const page_name = "popup.html";

  const mediaAssistant = (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      openTabs({
        url: page_name + "#/app/assistant/" + encodeURIComponent(url),
      });
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "Assistant", url, "");
    }
  };

  const ocr = (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      openTabs({
        url: page_name + "#/app/tools/ocr/" + encodeURIComponent(url),
      });
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "OCR", url, "");
    }
  };

  const thumbnailsSearch = (info) => {
    let url = info.linkUrl;
    if (url !== "" && url.startsWith("http")) {
      openTabs({
        url: page_name + "#/app/tools/thumbnails/" + encodeURIComponent(url),
      });
      // Analytics
      trackEvent(
        "contextMenu",
        "contextMenuClick",
        "YouTubeThumbnails",
        url,
        "",
      );
    }
  };

  const analysisVideo = (info) => {
    let url = info.linkUrl;
    if (url !== "") {
      openTabs({
        url: page_name + "#/app/tools/Analysis/" + encodeURIComponent(url),
      });
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "Analysis", url, "");
    }
  };

  const imageMagnifier = (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      openTabs({
        url: page_name + "#/app/tools/magnifier/" + encodeURIComponent(url),
      });
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "Magnifier", url, "");
    }
  };

  const imageForensic = (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      openTabs({
        url: page_name + "#/app/tools/forensic/" + encodeURIComponent(url),
      });
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "Forensic", url, "");
    }
  };

  const synthIdCheck = async (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      try {
        await synthIdRequestUrl(url);
      } catch (error) {
        console.error(`${browserName}: SynthID request failed:`, error);
      }
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "SynthID", url, "");
    }
  };

  const metaDetectorCheck = async (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      try {
        await metaDetectorRequestUrl(url);
      } catch (error) {
        console.error(`${browserName}: Meta request failed:`, error);
      }
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "Meta", url, "");
    }
  };

  const openaiDetectorCheck = async (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      try {
        await openaiDetectorRequestUrl(url);
      } catch (error) {
        console.error(`${browserName}: Openai request failed:`, error);
      }
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "Meta", url, "");
    }
  };

  const googleBackstoryCheck = async (info) => {
    let url = getImgUrl(info);
    if (url !== "") {
      try {
        await googleBackstoryRequestUrl(url);
      } catch (error) {
        console.error(`${browserName}: Backstory request failed:`, error);
      }
      // Analytics
      trackEvent("contextMenu", "contextMenuClick", "Backstory", url, "");
    }
  };

  async function contextClick(info) {
    const { menuItemId } = info;

    if (!isMenuAllowed(menuItemId, await readUserSession())) return;

    switch (menuItemId) {
      // Handle both Chrome and Firefox assistant menu IDs
      case "assistant":
      case "assistant_image":
      case "assistant_video":
        mediaAssistant(info);
        break;
      case "ocr":
        ocr(info);
        break;
      case "thumbnail":
        thumbnailsSearch(info);
        break;
      // Handle both Chrome and Firefox DBKF menu IDs
      /*case "dbkf":
      case "dbkf_link":
      case "dbkf_video":
        videoReversesearchDBKF(info);
        break;*/
      case "video_analysis":
        analysisVideo(info);
        break;
      case "magnifier":
        imageMagnifier(info);
        break;
      case "forensic":
        imageForensic(info);
        break;
      case "synthid":
        synthIdCheck(info);
        break;
      case "metaDetector":
        metaDetectorCheck(info);
        break;
      case "openaiDetector":
        openaiDetectorCheck(info);
        break;
      case "backstory":
        googleBackstoryCheck(info);
        break;
      case SEARCH_ENGINE_SETTINGS.ALL.CONTEXT_MENU_ID:
        reverseImageSearchAll(info);
        break;
      case SEARCH_ENGINE_SETTINGS.GOOGLE_LENS_SEARCH.CONTEXT_MENU_ID:
        reverseImageSearch(
          info,
          SEARCH_ENGINE_SETTINGS.GOOGLE_LENS_SEARCH.NAME,
        );
        break;
      case SEARCH_ENGINE_SETTINGS.YANDEX_SEARCH.CONTEXT_MENU_ID:
        reverseImageSearch(info, SEARCH_ENGINE_SETTINGS.YANDEX_SEARCH.NAME);
        break;
      case SEARCH_ENGINE_SETTINGS.BING_SEARCH.CONTEXT_MENU_ID:
        reverseImageSearch(info, SEARCH_ENGINE_SETTINGS.BING_SEARCH.NAME);
        break;
      case SEARCH_ENGINE_SETTINGS.TINEYE_SEARCH.CONTEXT_MENU_ID:
        reverseImageSearch(info, SEARCH_ENGINE_SETTINGS.TINEYE_SEARCH.NAME);
        break;
      /*case SEARCH_ENGINE_SETTINGS.BAIDU_SEARCH.CONTEXT_MENU_ID:
      reverseImageSearch(info, SEARCH_ENGINE_SETTINGS.BAIDU_SEARCH.NAME);
      break;*/
      case SEARCH_ENGINE_SETTINGS.GOOGLE_FACT_CHECK.CONTEXT_MENU_ID:
        reverseImageSearch(info, SEARCH_ENGINE_SETTINGS.GOOGLE_FACT_CHECK.NAME);
        break;
      default:
        console.log(
          `⚠️ ${browserName}: Unknown context menu item: ${menuItemId}`,
        );
        break;
    }
  }

  // Helper function to safely create context menus with error handling
  const createContextMenu = (options) => {
    try {
      browser.contextMenus.create(options, () => {
        if (browser.runtime.lastError) {
          console.error(
            `❌ ${browserName}: Failed to create context menu "${options.id}":`,
            browser.runtime.lastError.message,
          );
        } else {
          // console.log(
          //   `✅ ${browserName}: Successfully created context menu: ${options.id}`,
          // );
        }
      });
    } catch (error) {
      console.error(
        `❌ ${browserName}: Error creating context menu "${options.id}":`,
        error,
      );
    }
  };

  const MENU_ROLES_NEEDED = {
    backstory: [ROLES.BACKSTORY],
  };

  // Written by the popup (see publishUserAccess in entrypoints/popup/index.jsx)
  const readUserSession = async () => {
    try {
      const { userAccess } = await browser.storage.local.get("userAccess");
      return {
        roles: userAccess?.roles ?? [],
        isAuthenticated: Boolean(userAccess?.isAuthenticated),
      };
    } catch (error) {
      console.error(`${browserName}: cannot read user session`, error);
      return { roles: [], isAuthenticated: false };
    }
  };

  const isMenuAllowed = (menuItemId, session) =>
    canUserSeeTool(
      { rolesNeeded: MENU_ROLES_NEEDED[menuItemId] ?? null },
      session.roles,
      session.isAuthenticated,
    );

  const makeAddMenu = (session) => (options) => {
    if (isMenuAllowed(options.id, session)) createContextMenu(options);
  };

  // Firefox-specific context menu setup
  const setupFirefoxContextMenus = async () => {
    const manifest = browser.runtime.getManifest();
    const extensionName = manifest.name;

    // Clear all existing context menus to prevent duplicates
    const addMenu = makeAddMenu(await readUserSession());
    return new Promise((resolve) =>
      browser.contextMenus.removeAll(() => {
        // Create parent menu for InVID tools on images, videos, and links
        addMenu({
          id: "invid_parent",
          title: extensionName,
          contexts: ["image", "link", "video"],
        });

        // Firefox needs separate menus for different contexts
        // These work on images and links (for images inside links)
        addMenu({
          id: "assistant_image",
          title: "Open with assistant",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        addMenu({
          id: "ocr",
          title: "Open with OCR",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        addMenu({
          id: "magnifier",
          title: "Image Magnifier",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        addMenu({
          id: "forensic",
          title: "Image Forensic",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        addMenu({
          id: "synthid",
          title: "SynthID Detector",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        addMenu({
          id: "metaDetector",
          title: "MetaAI Detector",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        addMenu({
          id: "openaiDetector",
          title: "OpenAI Detector",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        addMenu({
          id: "backstory",
          title: "Google Backstory",
          contexts: ["image", "link"],
          parentId: "invid_parent",
        });

        // Reverse search parent menu (works on images and links)
        if (SEARCH_ENGINE_SETTINGS && SEARCH_ENGINE_SETTINGS.ALL) {
          addMenu({
            id: "reverse_search_parent",
            title: "Reverse Image Search",
            contexts: ["image", "link"],
            parentId: "invid_parent",
          });

          addMenu({
            id: SEARCH_ENGINE_SETTINGS.ALL.CONTEXT_MENU_ID,
            title: SEARCH_ENGINE_SETTINGS.ALL.CONTEXT_MENU_TITLE,
            contexts: ["image", "link"],
            parentId: "reverse_search_parent",
          });

          // Add other search engines under parent menu
          Object.entries(SEARCH_ENGINE_SETTINGS).forEach(([key, setting]) => {
            if (
              key !== "ALL" &&
              setting.CONTEXT_MENU_ID &&
              setting.CONTEXT_MENU_TITLE
            ) {
              addMenu({
                id: setting.CONTEXT_MENU_ID,
                title: setting.CONTEXT_MENU_TITLE,
                contexts: ["image", "link"],
                parentId: "reverse_search_parent",
              });
            }
          });
        } else {
          console.error("❌ Firefox: SEARCH_ENGINE_SETTINGS.ALL is undefined!");
        }

        // Video menu under parent
        addMenu({
          id: "assistant_video",
          title: "Open with assistant (video)",
          contexts: ["video"],
          parentId: "invid_parent",
        });

        /* addMenu({
        id: "dbkf_video",
        title: "Video Reverse Search - DBKF (beta)",
        contexts: ["video"],
        parentId: "invid_parent",
      });

      // Link-specific menus under parent
     addMenu({
        id: "dbkf_link",
        title: "Video Reverse Search - DBKF (beta)",
        contexts: ["link"],
        parentId: "invid_parent",
      });*/

        addMenu({
          id: "thumbnail",
          title: "Youtube thumbnails",
          contexts: ["link"],
          targetUrlPatterns: ["https://www.youtube.com/*"],
          parentId: "invid_parent",
        });
        resolve();
      }),
    );
  };

  // Chrome-specific context menu setup
  const setupChromeContextMenus = async () => {
    // Clear all existing context menus to prevent duplicates
    const addMenu = makeAddMenu(await readUserSession());
    return new Promise((resolve) =>
      browser.contextMenus.removeAll(() => {
        // Chrome can handle combined contexts better
        addMenu({
          id: "assistant",
          title: "Open with assistant",
          contexts: ["image", "video"],
        });

        addMenu({
          id: "ocr",
          title: "Open with OCR",
          contexts: ["image"],
        });

        addMenu({
          id: "magnifier",
          title: "Image Magnifier",
          contexts: ["image"],
        });

        addMenu({
          id: "forensic",
          title: "Image Forensic",
          contexts: ["image"],
        });

        addMenu({
          id: "synthid",
          title: "SynthID Detector",
          contexts: ["image"],
        });

        addMenu({
          id: "metaDetector",
          title: "MetaAI Detector",
          contexts: ["image"],
        });

        addMenu({
          id: "openaiDetector",
          title: "OpenAI Detector",
          contexts: ["image"],
        });

        addMenu({
          id: "backstory",
          title: "Google Backstory",
          contexts: ["image", "link"],
        });

        /*addMenu({
        id: "dbkf",
        title: "Video Reverse Search - DBKF (beta)",
        contexts: ["link", "video"],
      });*/

        addMenu({
          id: "thumbnail",
          title: "Youtube thumbnails",
          contexts: ["link"],
          targetUrlPatterns: ["https://www.youtube.com/*"],
        });

        // Search engine context menus
        if (SEARCH_ENGINE_SETTINGS && SEARCH_ENGINE_SETTINGS.ALL) {
          addMenu({
            id: SEARCH_ENGINE_SETTINGS.ALL.CONTEXT_MENU_ID,
            title: SEARCH_ENGINE_SETTINGS.ALL.CONTEXT_MENU_TITLE,
            contexts: ["image"],
          });

          // Add other search engines for Chrome
          Object.entries(SEARCH_ENGINE_SETTINGS).forEach(([key, setting]) => {
            if (
              key !== "ALL" &&
              setting.CONTEXT_MENU_ID &&
              setting.CONTEXT_MENU_TITLE
            ) {
              addMenu({
                id: setting.CONTEXT_MENU_ID,
                title: setting.CONTEXT_MENU_TITLE,
                contexts: ["image"],
              });
            }
          });
        } else {
          console.error("❌ Chrome: SEARCH_ENGINE_SETTINGS.ALL is undefined!");
        }
        resolve();
      }),
    );
  };

  // Serialized so overlapping removeAll/create cycles never produce duplicate ids
  let menuQueue = Promise.resolve();
  const rebuildContextMenus = () => {
    menuQueue = menuQueue
      .then(() =>
        isFirefox ? setupFirefoxContextMenus() : setupChromeContextMenus(),
      )
      .catch((error) =>
        console.error(`${browserName}: context menu rebuild failed`, error),
      );
    return menuQueue;
  };

  browser.runtime.onInstalled.addListener(rebuildContextMenus);
  browser.runtime.onStartup.addListener(rebuildContextMenus);

  // Rebuild only when the auth state or roles actually change
  let lastSessionKey = null;
  browser.storage.onChanged.addListener((changes, area) => {
    const userAccess = changes.userAccess?.newValue;
    if (area !== "local" || !userAccess) return;
    const key = JSON.stringify([
      Boolean(userAccess.isAuthenticated),
      userAccess.roles ?? [],
    ]);
    if (key === lastSessionKey) return;
    lastSessionKey = key;
    rebuildContextMenus();
  });

  browser.contextMenus.onClicked.addListener(contextClick);

  browser.webNavigation.onCommitted.addListener(function (details) {
    handleRecorderOnCommit(details);
  });

  browser.runtime.onMessage.addListener(
    function (request, sender, sendResponse) {
      // Recorded messages from the content script bridge
      // TikTok: { prompt: "tiktokCapture", content: {...} }
      // Twitter: { data: {...GraphQL response}, _snaRecorderType: "timeline" | "singleTweet" | "communityNote" }
      const isTiktokCapture = request.prompt === "tiktokCapture";
      const isTwitterCapture = [
        "timeline",
        "singleTweet",
        "communityNote",
      ].includes(request._snaRecorderType);

      if (isTiktokCapture || isTwitterCapture) {
        handleRecordedMessage(request);
        return false;
      }

      // Handle other SNA messages from popup/UI
      handleSNARecorderChromeMessage(request, sender, sendResponse);
      return true;
    },
  );

  // Firefox MV3 requires a callback function for runtime.onStartup
  browser.runtime.onStartup.addListener(() => {
    //console.log("Extension startup");
  });
});
