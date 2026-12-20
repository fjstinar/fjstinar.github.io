(function () {
  var START_DATE = new Date(2026, 5, 20);
  var WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

  function normalizeYmd(value) {
    if (value == null) return "";
    var s = String(value);
    if (s.length >= 10 && s.charAt(4) === "-" && s.charAt(7) === "-") return s.slice(0, 10);
    var d = new Date(s);
    if (!isNaN(d.getTime())) {
      var y = d.getFullYear();
      var m = String(d.getMonth() + 1).padStart(2, "0");
      var day = String(d.getDate()).padStart(2, "0");
      return y + "-" + m + "-" + day;
    }
    return s;
  }

  function dateToYmd(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function formatDisplayDate(ymd) {
    var p = normalizeYmd(ymd).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function groupEntriesByDate(entries) {
    var map = {};
    entries.forEach(function (entry) {
      var key = normalizeYmd(entry.date);
      if (!key) return;
      if (!map[key]) map[key] = [];
      map[key].push(entry);
    });
    return map;
  }

  function monthRange(entries) {
    var startMonth = new Date(2026, 5, 1);
    var endDay = new Date();
    endDay.setHours(0, 0, 0, 0);
    var timelineStart = new Date(2026, 5, 20);
    if (endDay < timelineStart) endDay = timelineStart;

    entries.forEach(function (entry) {
      var parts = normalizeYmd(entry.date).split("-");
      if (parts.length < 3) return;
      var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (!isNaN(d.getTime()) && d > endDay) endDay = d;
    });

    var lastMonth = new Date(endDay.getFullYear(), endDay.getMonth(), 1);
    if (lastMonth < startMonth) lastMonth = new Date(startMonth);

    var months = [];
    var cursor = new Date(startMonth);
    while (cursor <= lastMonth) {
      months.push(new Date(cursor));
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
    return months;
  }

  function buildMonthCells(year, month) {
    var first = new Date(year, month, 1);
    var lastDay = new Date(year, month + 1, 0).getDate();
    var cells = [];
    var pad = first.getDay();
    var i;
    for (i = 0; i < pad; i++) cells.push(null);
    for (i = 1; i <= lastDay; i++) cells.push(new Date(year, month, i));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }

  function SharedCalendar(root, getEntries) {
    this.root = root;
    this.getEntries = getEntries;
    this.pinnedCell = null;
    this.pinnedDayEntries = null;
    this.tooltip = el("div", "shared-calendar-tooltip");
    this.tooltip.hidden = true;
    document.body.appendChild(this.tooltip);
    this.buildChrome();
    this.render();
  }

  SharedCalendar.prototype.buildChrome = function () {
    this.root.textContent = "";
    var header = el("div", "calendar-header");
    header.appendChild(el("h2", "calendar-title", "Our Calendar"));
    header.appendChild(el("p", "calendar-subtitle", "Months side by side — dots are moments from our shared timeline."));
    this.root.appendChild(header);

    var legend = el("div", "calendar-legend");
    legend.innerHTML =
      '<span class="calendar-legend-item"><span class="calendar-legend-dot calendar-legend-dot-E"></span> E</span>' +
      '<span class="calendar-legend-item"><span class="calendar-legend-dot calendar-legend-dot-F"></span> F</span>';
    this.root.appendChild(legend);

    this.monthsMount = el("div", "calendar-months");
    this.root.appendChild(this.monthsMount);
  };

  SharedCalendar.prototype.clearPinnedTooltip = function () {
    if (this.pinnedCell) this.pinnedCell.classList.remove("calendar-day--pinned");
    this.pinnedCell = null;
    this.pinnedDayEntries = null;
    this.tooltip.classList.remove("shared-calendar-tooltip--pinned");
    this.tooltip.hidden = true;
  };

  SharedCalendar.prototype.hideTooltip = function () {
    if (this.pinnedCell) return;
    this.tooltip.hidden = true;
    this.tooltip.classList.remove("shared-calendar-tooltip--pinned");
  };

  SharedCalendar.prototype.setPinnedDayTooltip = function (entries, anchor) {
    if (this.pinnedCell && this.pinnedCell !== anchor) {
      this.pinnedCell.classList.remove("calendar-day--pinned");
    }
    this.pinnedCell = anchor;
    this.pinnedDayEntries = entries;
    anchor.classList.add("calendar-day--pinned");
    this.showDayTooltip(entries, anchor);
    this.tooltip.classList.add("shared-calendar-tooltip--pinned");
  };

  SharedCalendar.prototype.showDayTooltip = function (entries, anchor) {
    var self = this;
    this.tooltip.innerHTML = "";
    this.tooltip.appendChild(el("p", "shared-calendar-tooltip-date", formatDisplayDate(entries[0].date)));
    entries.forEach(function (entry) {
      var row = el("div", "shared-calendar-tooltip-row");
      row.appendChild(el("span", "shared-calendar-tooltip-badge shared-calendar-tooltip-badge-" + entry.author, entry.author));
      var text = el("div", "shared-calendar-tooltip-entry");
      text.appendChild(el("strong", null, entry.title));
      text.appendChild(el("p", null, entry.text));
      row.appendChild(text);
      self.tooltip.appendChild(row);
    });
    this.tooltip.hidden = false;
    this.tooltip.style.left = "-9999px";
    this.tooltip.style.top = "0";
    var rect = anchor.getBoundingClientRect();
    var tipRect = this.tooltip.getBoundingClientRect();
    var left = rect.left + rect.width / 2 - tipRect.width / 2;
    var top = rect.bottom + 8;
    if (left < 8) left = 8;
    if (left + tipRect.width > window.innerWidth - 8) left = window.innerWidth - tipRect.width - 8;
    if (top + tipRect.height > window.innerHeight - 8) top = rect.top - tipRect.height - 8;
    this.tooltip.style.left = left + "px";
    this.tooltip.style.top = top + "px";
  };

  SharedCalendar.prototype.render = function () {
    if (!this.monthsMount) this.buildChrome();

    var entries = this.getEntries ? this.getEntries() : [];
    var byDate = groupEntriesByDate(entries);
    var months = monthRange(entries);
    var self = this;

    this.monthsMount.textContent = "";
    this.clearPinnedTooltip();

    months.forEach(function (monthDate) {
      var y = monthDate.getFullYear();
      var m = monthDate.getMonth();
      var monthCard = el("article", "calendar-month");
      monthCard.appendChild(
        el(
          "h3",
          "calendar-month-title",
          monthDate.toLocaleString(undefined, { month: "long", year: "numeric" })
        )
      );

      var weekdayRow = el("div", "calendar-weekdays");
      WEEKDAYS.forEach(function (wd) {
        weekdayRow.appendChild(el("span", "calendar-weekday", wd));
      });
      monthCard.appendChild(weekdayRow);

      var daysGrid = el("div", "calendar-days");
      buildMonthCells(y, m).forEach(function (dayDate) {
        if (!dayDate) {
          daysGrid.appendChild(el("div", "calendar-day calendar-day--pad"));
          return;
        }

        var ymd = dateToYmd(dayDate);
        var dayEntries = byDate[ymd] || [];
        var beforeStart = dayDate < START_DATE;
        var cell = el("div", "calendar-day" + (beforeStart ? " calendar-day--muted" : "") + (dayEntries.length ? " calendar-day--has-events" : ""));
        cell.appendChild(el("span", "calendar-day-num", String(dayDate.getDate())));

        if (dayEntries.length && !beforeStart) {
          var dots = el("div", "calendar-day-dots");
          dayEntries.forEach(function (entry) {
            dots.appendChild(el("span", "calendar-day-dot calendar-day-dot-" + entry.author, entry.author));
          });
          cell.appendChild(dots);
          cell.tabIndex = 0;
          cell.setAttribute("role", "button");
          cell.setAttribute("aria-label", dayEntries.length + " moments on " + formatDisplayDate(ymd));
          var dayList = dayEntries.slice();
          cell.addEventListener("mouseenter", function () {
            self.showDayTooltip(dayList, cell);
          });
          cell.addEventListener("mouseleave", function () {
            if (self.pinnedCell === cell) return;
            if (self.pinnedCell && self.pinnedDayEntries) {
              self.showDayTooltip(self.pinnedDayEntries, self.pinnedCell);
              self.tooltip.classList.add("shared-calendar-tooltip--pinned");
            } else {
              self.hideTooltip();
            }
          });
          cell.addEventListener("click", function (e) {
            e.stopPropagation();
            if (self.pinnedCell === cell) {
              self.clearPinnedTooltip();
            } else {
              self.setPinnedDayTooltip(dayList, cell);
            }
          });
          cell.addEventListener("focus", function () {
            self.showDayTooltip(dayList, cell);
          });
          cell.addEventListener("blur", function () {
            if (self.pinnedCell === cell) return;
            if (self.pinnedCell && self.pinnedDayEntries) {
              self.showDayTooltip(self.pinnedDayEntries, self.pinnedCell);
              self.tooltip.classList.add("shared-calendar-tooltip--pinned");
            } else {
              self.hideTooltip();
            }
          });
        }

        daysGrid.appendChild(cell);
      });

      monthCard.appendChild(daysGrid);
      self.monthsMount.appendChild(monthCard);
    });
  };

  function init(container, getEntries) {
    if (!container) return null;
    if (!container._sharedCalendar) {
      container._sharedCalendar = new SharedCalendar(container, getEntries);
    } else {
      container._sharedCalendar.getEntries = getEntries;
      container._sharedCalendar.render();
    }
    return container._sharedCalendar;
  }

  function notifyEntriesChanged() {
    var panel = document.getElementById("calendar-panel");
    if (panel && panel._sharedCalendar) panel._sharedCalendar.render();
  }

  window.SharedCalendar = {
    init: init,
    notifyEntriesChanged: notifyEntriesChanged,
  };
})();