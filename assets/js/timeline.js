(function () {
  var ENC_URL = "/assets/data/our-story.enc.json";
  var STORAGE_KEY = "our-story-decrypted";

  var gate = document.getElementById("gate");
  var page = document.getElementById("timeline-page");
  var mount = document.getElementById("timeline-mount");
  var storyTabs = document.getElementById("story-tabs");
  var storyPanel = document.getElementById("story-panel");
  var sharedPanel = document.getElementById("shared-panel");
  var calendarPanel = document.getElementById("calendar-panel");
  var tabsReady = false;

  function getSharedTimelineEntries() {
    if (sharedPanel._sharedTimeline) return sharedPanel._sharedTimeline.entries;
    return [];
  }

  function showPanel(panelId) {
    storyPanel.hidden = panelId !== "story-panel";
    sharedPanel.hidden = panelId !== "shared-panel";
    calendarPanel.hidden = panelId !== "calendar-panel";
    page.classList.toggle("timeline-page--wide", panelId !== "story-panel");

    if (panelId === "shared-panel" && window.SharedTimeline) {
      window.SharedTimeline.init(sharedPanel);
    }
    if (panelId === "calendar-panel" && calendarPanel && window.SharedCalendar) {
      var timeline = window.SharedTimeline ? window.SharedTimeline.init(sharedPanel) : null;
      var mountCalendar = function () {
        window.SharedCalendar.init(calendarPanel, getSharedTimelineEntries);
      };
      if (timeline && timeline.refreshEntries) {
        timeline.refreshEntries().then(mountCalendar).catch(mountCalendar);
      } else {
        mountCalendar();
      }
    }
  }
  var form = document.getElementById("gate-form");
  var input = document.getElementById("gate-password");
  var error = document.getElementById("gate-error");
  var gateCard = document.querySelector(".gate-card");

  var encPayload = null;

  function b64ToBytes(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function deriveKey(password, salt, iterations) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"]
    ).then(function (baseKey) {
      return crypto.subtle.deriveKey(
        {
          name: "PBKDF2",
          salt: salt,
          iterations: iterations,
          hash: "SHA-256",
        },
        baseKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"]
      );
    });
  }

  function decryptPayload(password, payload) {
    var salt = b64ToBytes(payload.salt);
    var iv = b64ToBytes(payload.iv);
    var tag = b64ToBytes(payload.tag);
    var ct = b64ToBytes(payload.ciphertext);
    var ciphertextWithTag = new Uint8Array(ct.length + tag.length);
    ciphertextWithTag.set(ct);
    ciphertextWithTag.set(tag, ct.length);
    var iterations = (payload.kdf && payload.kdf.iterations) || 250000;

    return deriveKey(password, salt, iterations).then(function (key) {
      return crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        key,
        ciphertextWithTag
      );
    }).then(function (buf) {
      return JSON.parse(new TextDecoder().decode(buf));
    });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function normalizeUnlockPayload(data) {
    if (data && data.story && data.story.header && data.story.events) {
      return data;
    }
    if (data && data.header && data.events) {
      return { story: data, sharedTimeline: null };
    }
    throw new Error("Invalid decrypted payload.");
  }

  function applySharedTimelineConfig(sharedTimeline) {
    if (sharedTimeline && sharedTimeline.supabaseUrl && sharedTimeline.supabaseAnonKey) {
      window.SHARED_TIMELINE_CONFIG = {
        supabaseUrl: sharedTimeline.supabaseUrl,
        supabaseAnonKey: sharedTimeline.supabaseAnonKey,
      };
    } else {
      window.SHARED_TIMELINE_CONFIG = null;
    }
    if (window.SharedTimeline && window.SharedTimeline.resetClient) {
      window.SharedTimeline.resetClient();
    }
  }

  function unlockPage(pkg) {
    var normalized = normalizeUnlockPayload(pkg);
    applySharedTimelineConfig(normalized.sharedTimeline);
    showTimeline(normalized.story);
    return normalized;
  }

  function renderStory(data) {
    mount.textContent = "";

    var header = el("header", "timeline-header");
    header.appendChild(el("h1", null, data.header.title));
    header.appendChild(el("p", null, data.header.subtitle));
    mount.appendChild(header);

    var list = el("ol", "timeline");
    data.events.forEach(function (event) {
      var item = el("li", "timeline-item" + (event.highlight ? " highlight" : ""));
      var card = el("div", "timeline-card");
      card.appendChild(el("div", "timeline-when", event.when));
      card.appendChild(el("h2", "timeline-title", event.title));
      card.appendChild(el("span", "timeline-place", event.place));
      card.appendChild(el("p", "timeline-text", event.text));
      item.appendChild(card);
      list.appendChild(item);
    });
    mount.appendChild(list);

    var footer = el("footer", "timeline-footer");
    footer.appendChild(el("p", null, data.footer));
    mount.appendChild(footer);
  }

  function revealTimelineItems() {
    var items = mount.querySelectorAll(".timeline-item");
    items.forEach(function (item, i) {
      setTimeout(function () {
        item.classList.add("revealed");
      }, 80 * i);
    });
  }

  function setupTabs() {
    if (tabsReady) return;
    tabsReady = true;
    storyTabs.hidden = false;

    var tabs = storyTabs.querySelectorAll(".story-tab");
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var panelId = tab.getAttribute("data-panel");
        tabs.forEach(function (t) {
          var active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", active ? "true" : "false");
        });
        showPanel(panelId);
      });
    });

    if (window.SharedTimeline) {
      window.SharedTimeline.init(sharedPanel);
    }
  }

  function showTimeline(data) {
    renderStory(data);
    gate.style.display = "none";
    page.classList.add("visible");
    setupTabs();
    revealTimelineItems();
  }

  function loadEncPayload() {
    if (encPayload) return Promise.resolve(encPayload);
    return fetch(ENC_URL).then(function (res) {
      if (!res.ok) throw new Error("Could not load encrypted story.");
      return res.json();
    }).then(function (json) {
      encPayload = json;
      return encPayload;
    });
  }

  function tryUnlock(password) {
    return loadEncPayload().then(function (payload) {
      return decryptPayload(password, payload);
    });
  }

  function bootFromSession() {
    var cached = sessionStorage.getItem(STORAGE_KEY);
    if (!cached) return;
    try {
      unlockPage(JSON.parse(cached));
    } catch (e) {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  }

  bootFromSession();

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var password = input.value;
    error.textContent = "";
    tryUnlock(password).then(function (data) {
      var pkg = unlockPage(data);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pkg));
      input.value = "";
    }).catch(function () {
      error.textContent = "Not quite — try again.";
      gateCard.classList.remove("shake");
      void gateCard.offsetWidth;
      gateCard.classList.add("shake");
      input.value = "";
      input.focus();
    });
  });
})();