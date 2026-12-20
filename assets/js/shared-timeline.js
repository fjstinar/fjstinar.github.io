(function () {
  var LEGACY_STORAGE_KEY = "our-story-shared-timeline-v1";
  var TABLE = "shared_timeline_entries";
  var START_DATE = parseLocalDate("2026-06-20");
  var PX_PER_DAY = 14;
  var DOT_STACK_STEP = 18;
  var E_LANE_BASE = 36;
  var F_LANE_BASE = 10;

  function normalizeYmd(value) {
    if (value == null) return "";
    var s = String(value);
    if (s.length >= 10 && s.charAt(4) === "-" && s.charAt(7) === "-") {
      return s.slice(0, 10);
    }
    var d = new Date(s);
    if (!isNaN(d.getTime())) return dateToYmd(d);
    return s;
  }

  function parseLocalDate(ymd) {
    var n = normalizeYmd(ymd);
    var p = n.split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function dateToYmd(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function formatDisplayDate(ymd) {
    return parseLocalDate(ymd).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function daysBetween(a, b) {
    return Math.round((b - a) / 86400000);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function resetSupabaseClient() {
    getSupabaseClient._client = null;
  }

  function getSupabaseClient() {
    var cfg = window.SHARED_TIMELINE_CONFIG;
    if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) return null;
    var lib = window.supabase;
    var createClient = lib && (lib.createClient || (lib.default && lib.default.createClient));
    if (!createClient) return null;
    if (!getSupabaseClient._client) {
      getSupabaseClient._client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    }
    return getSupabaseClient._client;
  }

  function rowToEntry(row) {
    return {
      id: row.id,
      date: normalizeYmd(row.entry_date),
      title: row.title,
      text: row.body,
      author: row.author,
    };
  }

  function loadLegacyEntries() {
    try {
      var raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return [];
      var list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function rangeEnd(entries) {
    var end = new Date();
    end.setHours(0, 0, 0, 0);
    entries.forEach(function (entry) {
      var d = parseLocalDate(entry.date);
      if (d > end) end = d;
    });
    end.setDate(end.getDate() + 21);
    return end;
  }

  function monthStarts(start, end) {
    var marks = [];
    var cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    if (cursor < start) cursor = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    while (cursor <= end) {
      marks.push(new Date(cursor));
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return marks;
  }

  function SharedTimeline(root) {
    this.root = root;
    this.entries = [];
    this.tooltip = null;
    this.pinnedDot = null;
    this.pinnedEntry = null;
    this.client = getSupabaseClient();
    this.realtimeChannel = null;
    this.buildChrome();
    this.refreshEntries();
    this.subscribeRealtime();
  }

  SharedTimeline.prototype.setStatus = function (message, isError) {
    this.statusEl.textContent = message || "";
    this.statusEl.classList.toggle("shared-status-error", !!isError);
  };

  SharedTimeline.prototype.buildChrome = function () {
    this.root.textContent = "";
    var header = el("div", "shared-header");
    header.appendChild(el("h2", "shared-title", "Our Shared Timeline"));
    header.appendChild(el("p", "shared-subtitle", "Moments we add together — hover a dot to read it."));
    this.root.appendChild(header);

    this.statusEl = el("p", "shared-status");
    this.root.appendChild(this.statusEl);

    var toolbar = el("div", "shared-toolbar");
    this.addBtn = el("button", "shared-add-btn", "Add to timeline");
    this.addBtn.type = "button";
    toolbar.appendChild(this.addBtn);
    this.root.appendChild(toolbar);

    this.scroll = el("div", "shared-scroll");
    this.track = el("div", "shared-track");
    this.axis = el("div", "shared-axis");
    this.dotsLayer = el("div", "shared-dots");
    this.track.appendChild(this.axis);
    this.track.appendChild(this.dotsLayer);
    this.scroll.appendChild(this.track);
    this.root.appendChild(this.scroll);

    this.modal = el("div", "shared-modal");
    this.modal.hidden = true;
    this.modal.innerHTML =
      '<div class="shared-modal-card" role="dialog" aria-labelledby="shared-modal-title">' +
      '<h3 id="shared-modal-title">New moment</h3>' +
      '<form class="shared-form" id="shared-add-form">' +
      '<label>Date<input type="date" name="date" required min="2026-06-20"></label>' +
      '<label>Title<input type="text" name="title" required maxlength="120" placeholder="Short title"></label>' +
      '<label>Text<textarea name="text" required rows="4" maxlength="2000" placeholder="What happened?"></textarea></label>' +
      '<fieldset class="shared-author-field"><legend>Who</legend>' +
      '<label class="shared-author-opt"><input type="radio" name="author" value="E" required> E</label>' +
      '<label class="shared-author-opt"><input type="radio" name="author" value="F"> F</label>' +
      "</fieldset>" +
      '<div class="shared-form-actions">' +
      '<button type="button" class="shared-cancel-btn">Cancel</button>' +
      '<button type="submit" id="shared-submit-btn">Add</button>' +
      "</div></form></div>";
    this.root.appendChild(this.modal);

    this.submitBtn = this.modal.querySelector("#shared-submit-btn");

    this.tooltip = el("div", "shared-tooltip");
    this.tooltip.hidden = true;
    if (!document.querySelector(".shared-tooltip")) {
      document.body.appendChild(this.tooltip);
    }

    var self = this;
    this.addBtn.addEventListener("click", function () {
      if (!self.client) {
        self.setStatus("Timeline backend is not configured yet.", true);
        return;
      }
      self.openModal();
    });
    this.modal.querySelector(".shared-cancel-btn").addEventListener("click", function () {
      self.closeModal();
    });
    this.modal.addEventListener("click", function (e) {
      if (e.target === self.modal) self.closeModal();
    });
    this.modal.querySelector("#shared-add-form").addEventListener("submit", function (e) {
      e.preventDefault();
      self.handleAdd(new FormData(e.target));
    });

    if (!this.client) {
      this.setStatus(
        "Supabase keys unlock with the page password. Re-run encrypt-our-story.mjs if the shared timeline was just set up.",
        true
      );
      this.addBtn.disabled = true;
    }
  };

  SharedTimeline.prototype.subscribeRealtime = function () {
    var self = this;
    if (!this.client || this.realtimeChannel) return;
    this.realtimeChannel = this.client
      .channel("shared_timeline_live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: TABLE },
        function () {
          self.refreshEntries();
        }
      )
      .subscribe();
  };

  SharedTimeline.prototype.refreshEntries = function () {
    var self = this;
    if (!this.client) return Promise.resolve();

    this.setStatus("Loading…");
    return this.client
      .from(TABLE)
      .select("id, entry_date, title, body, author")
      .order("entry_date", { ascending: true })
      .order("created_at", { ascending: true })
      .then(function (result) {
        if (result.error) throw result.error;
        self.entries = (result.data || []).map(rowToEntry);
        self.setStatus("");
        self.render();
        if (window.SharedCalendar) window.SharedCalendar.notifyEntriesChanged();
        return self.maybeMigrateLegacy();
      })
      .catch(function (err) {
        console.error("Shared timeline load error:", err);
        var msg = "Could not load timeline. Check Supabase setup and try again.";
        if (err && (err.code === "42501" || String(err.message || "").indexOf("permission denied") !== -1)) {
          msg = "Database permissions missing. Run the GRANT lines in supabase/shared_timeline.sql (SQL Editor).";
        } else if (err && err.code === "PGRST205") {
          msg = "Table shared_timeline_entries not found. Run supabase/shared_timeline.sql in SQL Editor.";
        } else if (err && err.message) {
          msg = "Could not load timeline: " + err.message;
        }
        self.setStatus(msg, true);
      });
  };

  SharedTimeline.prototype.maybeMigrateLegacy = function () {
    var self = this;
    if (this.entries.length > 0) return Promise.resolve();
    var legacy = loadLegacyEntries();
    if (legacy.length === 0) return Promise.resolve();

    this.setStatus("Saving your previous local entries…");
    var rows = legacy.map(function (entry) {
      return {
        entry_date: entry.date,
        title: entry.title,
        body: entry.text,
        author: entry.author,
      };
    });

    return this.client
      .from(TABLE)
      .insert(rows)
      .select("id, entry_date, title, body, author")
      .then(function (result) {
        if (result.error) throw result.error;
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        self.entries = (result.data || []).map(rowToEntry);
        self.setStatus("");
        self.render();
        if (window.SharedCalendar) window.SharedCalendar.notifyEntriesChanged();
      })
      .catch(function () {
        self.setStatus("Loaded cloud timeline; could not migrate old local entries.", true);
      });
  };

  SharedTimeline.prototype.openModal = function () {
    var form = this.modal.querySelector("#shared-add-form");
    form.reset();
    var dateInput = form.querySelector('[name="date"]');
    dateInput.value = dateToYmd(new Date());
    if (dateInput.value < "2026-06-20") dateInput.value = "2026-06-20";
    this.modal.hidden = false;
    dateInput.focus();
  };

  SharedTimeline.prototype.closeModal = function () {
    this.modal.hidden = true;
  };

  SharedTimeline.prototype.handleAdd = function (data) {
    var self = this;
    if (!this.client) return;

    var date = String(data.get("date"));
    var title = String(data.get("title")).trim();
    var text = String(data.get("text")).trim();
    var author = String(data.get("author"));
    if (!date || !title || !text || (author !== "E" && author !== "F")) return;
    if (date < "2026-06-20") return;

    this.submitBtn.disabled = true;
    this.setStatus("Saving…");

    return this.client
      .from(TABLE)
      .insert({
        entry_date: date,
        title: title,
        body: text,
        author: author,
      })
      .select("id, entry_date, title, body, author")
      .single()
      .then(function (result) {
        if (result.error) throw result.error;
        self.closeModal();
        self.setStatus("");
        self.entries.push(rowToEntry(result.data));
        self.entries.sort(function (a, b) {
          return a.date.localeCompare(b.date) || a.title.localeCompare(b.title);
        });
        self.render();
        if (window.SharedCalendar) window.SharedCalendar.notifyEntriesChanged();
      })
      .catch(function () {
        self.setStatus("Could not save this entry. Try again.", true);
      })
      .finally(function () {
        self.submitBtn.disabled = false;
      });
  };

  SharedTimeline.prototype.clearPinnedTooltip = function () {
    if (this.pinnedDot) this.pinnedDot.classList.remove("shared-dot--pinned");
    this.pinnedDot = null;
    this.pinnedEntry = null;
    this.tooltip.classList.remove("shared-tooltip--pinned");
    this.tooltip.hidden = true;
  };

  SharedTimeline.prototype.hideTooltip = function () {
    if (this.pinnedDot) return;
    this.tooltip.hidden = true;
    this.tooltip.classList.remove("shared-tooltip--pinned");
  };

  SharedTimeline.prototype.setPinnedTooltip = function (entry, dotEl) {
    if (this.pinnedDot && this.pinnedDot !== dotEl) {
      this.pinnedDot.classList.remove("shared-dot--pinned");
    }
    this.pinnedDot = dotEl;
    this.pinnedEntry = entry;
    dotEl.classList.add("shared-dot--pinned");
    this.showTooltip(entry, dotEl);
    this.tooltip.classList.add("shared-tooltip--pinned");
  };

  SharedTimeline.prototype.showTooltip = function (entry, dotEl) {
    this.tooltip.innerHTML = "";
    var head = el("div", "shared-tooltip-head");
    head.appendChild(el("strong", null, entry.title));
    head.appendChild(el("span", "shared-tooltip-author shared-tooltip-author-" + entry.author, entry.author));
    this.tooltip.appendChild(head);
    this.tooltip.appendChild(el("p", "shared-tooltip-date", formatDisplayDate(entry.date)));
    this.tooltip.appendChild(el("p", "shared-tooltip-text", entry.text));
    this.tooltip.hidden = false;
    this.tooltip.style.left = "-9999px";
    this.tooltip.style.top = "0";

    var rect = dotEl.getBoundingClientRect();
    var tipRect = this.tooltip.getBoundingClientRect();
    var left = rect.left + rect.width / 2 - tipRect.width / 2;
    var top = rect.top - tipRect.height - 12;
    if (left < 8) left = 8;
    if (left + tipRect.width > window.innerWidth - 8) {
      left = window.innerWidth - tipRect.width - 8;
    }
    if (top < 8) top = rect.bottom + 12;
    this.tooltip.style.left = left + "px";
    this.tooltip.style.top = top + "px";
  };

  SharedTimeline.prototype.render = function () {
    var end = rangeEnd(this.entries);
    var totalDays = Math.max(1, daysBetween(START_DATE, end));
    var trackWidth = Math.max(720, totalDays * PX_PER_DAY);

    this.track.style.width = trackWidth + "px";
    this.axis.textContent = "";
    this.dotsLayer.textContent = "";
    this.clearPinnedTooltip();

    var self = this;

    monthStarts(START_DATE, end).forEach(function (monthDate) {
      var dayOffset = daysBetween(START_DATE, monthDate);
      var tick = el("div", "shared-tick shared-tick-month");
      tick.style.left = (dayOffset / totalDays) * 100 + "%";
      tick.appendChild(el("span", "shared-tick-label", monthDate.toLocaleString(undefined, { month: "short" })));
      self.axis.appendChild(tick);
    });

    for (var d = 0; d <= totalDays; d += 7) {
      var tickDay = el("div", "shared-tick shared-tick-day");
      tickDay.style.left = (d / totalDays) * 100 + "%";
      self.axis.appendChild(tickDay);
    }

    var startLabel = el("div", "shared-range-label shared-range-start", "Jun 20, 2026");
    startLabel.style.left = "0";
    var endLabel = el("div", "shared-range-label shared-range-end", formatDisplayDate(dateToYmd(end)));
    endLabel.style.right = "0";
    this.axis.appendChild(startLabel);
    this.axis.appendChild(endLabel);

    var stackSize = {};
    var maxEStack = 1;
    var maxFStack = 1;
    this.entries.forEach(function (entry) {
      var dateKey = normalizeYmd(entry.date);
      var stackKey = dateKey + "|" + entry.author;
      stackSize[stackKey] = (stackSize[stackKey] || 0) + 1;
    });
    Object.keys(stackSize).forEach(function (key) {
      if (key.slice(-2) === "|E") maxEStack = Math.max(maxEStack, stackSize[key]);
      if (key.slice(-2) === "|F") maxFStack = Math.max(maxFStack, stackSize[key]);
    });
    var extraHeight = (maxEStack - 1 + maxFStack - 1) * DOT_STACK_STEP;
    this.track.style.height = 128 + extraHeight + "px";

    var stackIndex = {};

    this.entries.forEach(function (entry) {
      var dayOffset = daysBetween(START_DATE, parseLocalDate(entry.date));
      if (dayOffset < 0) return;
      var dateKey = normalizeYmd(entry.date);
      var stackKey = dateKey + "|" + entry.author;
      var idx = stackIndex[stackKey] || 0;
      stackIndex[stackKey] = idx + 1;

      var dot = el("button", "shared-dot shared-dot-" + entry.author);
      dot.type = "button";
      dot.style.left = (dayOffset / totalDays) * 100 + "%";
      dot.style.setProperty("--stagger", "0px");
      dot.style.bottom = (entry.author === "E" ? E_LANE_BASE : F_LANE_BASE) + "px";
      var stackOffset = idx * DOT_STACK_STEP;
      dot.style.setProperty("--stack-y", (entry.author === "E" ? -stackOffset : stackOffset) + "px");
      dot.style.zIndex = String(idx + 1);
      dot.setAttribute("aria-label", entry.title + ", " + formatDisplayDate(entry.date));
      dot.addEventListener("mouseenter", function () {
        self.showTooltip(entry, dot);
      });
      dot.addEventListener("mouseleave", function () {
        if (self.pinnedDot === dot) return;
        if (self.pinnedDot && self.pinnedEntry) {
          self.showTooltip(self.pinnedEntry, self.pinnedDot);
          self.tooltip.classList.add("shared-tooltip--pinned");
        } else {
          self.hideTooltip();
        }
      });
      dot.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (self.pinnedDot === dot) {
          self.clearPinnedTooltip();
        } else {
          self.setPinnedTooltip(entry, dot);
        }
      });
      dot.addEventListener("focus", function () {
        self.showTooltip(entry, dot);
      });
      dot.addEventListener("blur", function () {
        if (self.pinnedDot === dot) return;
        if (self.pinnedDot && self.pinnedEntry) {
          self.showTooltip(self.pinnedEntry, self.pinnedDot);
          self.tooltip.classList.add("shared-tooltip--pinned");
        } else {
          self.hideTooltip();
        }
      });
      self.dotsLayer.appendChild(dot);
    });
  };

  function init(container) {
    if (!container) return null;
    if (container._sharedTimeline) {
      container._sharedTimeline.client = getSupabaseClient();
      container._sharedTimeline.addBtn.disabled = !container._sharedTimeline.client;
      container._sharedTimeline.refreshEntries();
      return container._sharedTimeline;
    }
    container._sharedTimeline = new SharedTimeline(container);
    return container._sharedTimeline;
  }

  window.SharedTimeline = { init: init, resetClient: resetSupabaseClient };
})();