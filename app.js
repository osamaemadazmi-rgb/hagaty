/* حاجاتي — app logic (vanilla, offline) */
(function () {
  "use strict";

  var KEY = "hagaty.data.v1";
  var S = null;                       // data
  var ui = { tab: "today", level: "l2", term: "t1", openCourse: null, openDay: null, sheet: null, sheetOn: null };

  /* ---------- helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function uid(p) { return (p || "id") + "-" + Math.random().toString(36).slice(2, 8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !d.levels) return null;
      return d;
    } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
    catch (e) { toast("مش قادر أحفظ على الجهاز"); return false; }
  }

  var toastT;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("show"); }, 1900);
  }

  var AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  var AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  function parseDate(s) {
    if (!s) return null;
    var p = String(s).split("-");
    if (p.length !== 3) return null;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }
  function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function dayDiff(dateStr) {
    var d = parseDate(dateStr);
    if (!d) return null;
    var today = startOfDay(new Date());
    return Math.round((startOfDay(d) - today) / 86400000);
  }
  function fmtDate(dateStr) {
    var d = parseDate(dateStr);
    if (!d) return "بدون تاريخ";
    return AR_DAYS[d.getDay()] + " " + d.getDate() + " " + AR_MONTHS[d.getMonth()] + " " + d.getFullYear();
  }
  function fmtShort(dateStr) {
    var d = parseDate(dateStr);
    if (!d) return "بدون تاريخ";
    return d.getDate() + " " + AR_MONTHS[d.getMonth()];
  }
  function fmtTime(t) {
    if (!t) return "";
    var p = String(t).split(":");
    var h = +p[0], m = +p[1];
    var suffix = h < 12 ? "ص" : "م";
    var hh = h % 12; if (hh === 0) hh = 12;
    return hh + ":" + pad(m) + " " + suffix;
  }
  function daysLabel(n) {
    if (n === null) return "";
    if (n < 0) return "فات";
    if (n === 0) return "النهاردة";
    if (n === 1) return "باقي يوم";
    if (n === 2) return "باقي يومين";
    if (n <= 10) return "باقي " + n + " أيام";
    return "باقي " + n + " يوم";
  }

  function activeTerm() {
    var lv = S.levels.find(function (l) { return l.id === ui.level; }) || S.levels[0];
    var tm = lv.terms.find(function (t) { return t.id === ui.term; }) || lv.terms[0];
    return { level: lv, term: tm };
  }
  function allCourses() {
    var out = [];
    S.levels.forEach(function (l) {
      l.terms.forEach(function (t) {
        (t.courses || []).forEach(function (c) { out.push({ c: c, l: l, t: t }); });
      });
    });
    return out;
  }
  function allExams() {
    var out = [];
    S.levels.forEach(function (l) {
      l.terms.forEach(function (t) {
        (t.exams || []).forEach(function (e) { out.push({ exam: e, term: t }); });
      });
    });
    return out;
  }
  function nextExam() {
    var best = null;
    allExams().forEach(function (x) {
      var e = x.exam;
      if (e.kind !== "theory" || !e.date || e.status === "done") return;
      var d = dayDiff(e.date);
      if (d === null || d < 0) return;
      if (!best || d < best.days) best = { exam: e, days: d, course: e.course };
    });
    return best;
  }
  function openTasks() { return (S.tasks || []).filter(function (t) { return !t.done; }); }
  function backupAgeDays() {
    if (!S.settings.lastBackup) return null;
    var d = new Date(S.settings.lastBackup);
    return Math.floor((Date.now() - d.getTime()) / 86400000);
  }
  function needsBackup() {
    var a = backupAgeDays();
    return a === null || a >= 7;
  }

  /* ---------- status vocab ---------- */
  var SHEET_STATUS = {
    todo: "لسه", active: "شغال", submitted: "مرفوع", late: "متأخر", unknown: "غير محدد"
  };
  var SHEET_ORDER = ["todo", "active", "submitted", "late", "unknown"];
  var EP_STATUS = { todo: "لسه", active: "شغالة", done: "خلصت" };
  var EP_ORDER = ["todo", "active", "done"];
  var STAGE_STATUS = { todo: "لسه", active: "شغالة", done: "خلصت" };
  var LEAD_STATUS = { notsent: "مش مرسل", sent: "اترسل", replied: "رد", meeting: "اجتماع", client: "عميل" };
  var LEAD_ORDER = ["notsent", "sent", "replied", "meeting", "client"];
  var KIND_LABEL = { book: "كتاب", lecture: "محاضرة", sheet: "شيت", section: "سكشن", report: "تقرير", solution: "حل", file: "ملف", link: "رابط", folder: "فولدر", quiz: "كويز" };

  /* ---------- icons ---------- */
  var IC = {
    today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/><path d="M8 15h3"/></svg>',
    inst: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l9-6 9 6"/><path d="M5 10v9h14v-9"/><path d="M10 19v-5h4v5"/></svg>',
    courses: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M4 20.5A2.5 2.5 0 016.5 18H20v3H6.5"/></svg>',
    work: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0110.5 4h3A1.5 1.5 0 0115 5.5V7"/><path d="M3 12h18"/></svg>',
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4"/></svg>',
    exam: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    warn: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 8v5"/><circle cx="12" cy="16.5" r=".8" fill="currentColor"/><path d="M10.3 3.8L2.6 17.2A1.6 1.6 0 004 19.6h16a1.6 1.6 0 001.4-2.4L13.7 3.8a1.6 1.6 0 00-2.8 0z"/></svg>',
    ok: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    dot: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/></svg>',
    link: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 007 0l2-2a5 5 0 00-7-7l-1 1"/><path d="M14 11a5 5 0 00-7 0l-2 2a5 5 0 007 7l1-1"/></svg>'
  };

  /* ---------- chrome ---------- */
  function renderImport() {
    var v = $("#view");
    v.innerHTML = '<div class="welcome">' +
      '<div class="welcome-mark" aria-hidden="true"></div>' +
      '<h1 class="welcome-title">حاجاتي</h1>' +
      '<p class="welcome-text">التطبيق فاضي على الجهاز ده. استورد ملف النسخة الاحتياطية اللي معاك عشان كل حاجتك تظهر: المواد والامتحانات والشغل والأهداف.</p>' +
      '<button class="btn primary wide" data-act="import">استورد نسخة احتياطية</button>' +
      '<p class="tiny muted welcome-note">الملف بيتقري على جهازك بس. مفيش حاجة بتتبعت لأي مكان ومفيش حساب.</p>' +
      "</div>";
  }

  function renderTopDate() {
    var d = new Date();
    $("#topbar-date").textContent = AR_DAYS[d.getDay()] + " " + d.getDate() + " " + AR_MONTHS[d.getMonth()];
  }
  function renderTabs() {
    if (!S) { $("#tabbar").innerHTML = ""; $("#tabbar").style.display = "none"; return; }
    $("#tabbar").style.display = "";
    var tabs = [
      { id: "today", label: "النهاردة", icon: IC.today },
      { id: "inst", label: "المعهد", icon: IC.inst },
      { id: "courses", label: "كورسات", icon: IC.courses },
      { id: "work", label: "شغل", icon: IC.work },
      { id: "me", label: "شخصي", icon: IC.me }
    ];
    $("#tabbar").innerHTML = tabs.map(function (t) {
      return '<button data-act="tab" data-tab="' + t.id + '"' + (ui.tab === t.id ? ' aria-current="page"' : "") + '>' +
        t.icon + "<span>" + t.label + "</span></button>";
    }).join("");
  }
  function render() {
    var fab = $("#fab");
    var talk = $("#talk-btn");
    if (!S) {
      if (fab) fab.style.display = "none";
      if (talk) talk.style.display = "none";
      renderImport();
      renderTabs();
      return;
    }
    if (fab) fab.style.display = "";
    if (talk) talk.style.display = "";
    var v = $("#view");
    var html = "";
    if (ui.tab === "today") html = viewToday();
    else if (ui.tab === "inst") html = viewInst();
    else if (ui.tab === "courses") html = viewCourses();
    else if (ui.tab === "work") html = viewWork();
    else html = viewMe();
    v.innerHTML = html;
    renderTabs();
    startCountdown();
  }
  function go(tab) { ui.tab = tab; render(); window.scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" }); }

  /* ---------- countdown ---------- */
  var cdTimer = null;
  function startCountdown() {
    clearInterval(cdTimer);
    var el = $("#cd");
    if (!el) return;
    var target = el.getAttribute("data-target");
    var hasTime = el.getAttribute("data-hastime") === "1";
    function tick() {
      var node = $("#cd");
      if (!node) { clearInterval(cdTimer); return; }
      var d = parseDate(target);
      if (!d) return;
      var t = new Date(d.getTime());
      if (hasTime) {
        var hm = node.getAttribute("data-hm").split(":");
        t.setHours(+hm[0], +hm[1], 0, 0);
      }
      var ms = t.getTime() - Date.now();
      if (ms < 0) ms = 0;
      var days = Math.floor(ms / 86400000);
      var hours = Math.floor((ms % 86400000) / 3600000);
      var mins = Math.floor((ms % 3600000) / 60000);
      var secs = Math.floor((ms % 60000) / 1000);
      var numEl = $("#cd-num"), clockEl = $("#cd-clock");
      if (numEl) numEl.textContent = days;
      if (clockEl) clockEl.textContent = pad(hours) + ":" + pad(mins) + ":" + pad(secs);
    }
    tick();
    cdTimer = setInterval(tick, 1000);
  }

  /* ---------- view: النهاردة ---------- */
  function viewToday() {
    var nx = nextExam();
    var out = [];

    // hero: nearest exam
    if (nx) {
      var e = nx.exam;
      out.push('<button class="card hero" data-act="exam-edit" data-id="' + e.id + '" style="display:block;width:100%;text-align:right">' +
        '<div class="kicker">أقرب امتحان</div>' +
        '<div class="exam-name">' + esc(e.course) + "</div>" +
        '<div class="exam-meta">' + esc(fmtDate(e.date)) + (e.time ? " — " + esc(fmtTime(e.time)) : " — الوقت مش محدد") + "</div>" +
        '<div class="countdown" id="cd" data-target="' + esc(e.date) + '" data-hastime="' + (e.time ? "1" : "0") + '" data-hm="' + esc(e.time || "00:00") + '">' +
        '<span class="num" id="cd-num">' + nx.days + "</span>" +
        '<span class="unit">' + (nx.days === 1 ? "يوم" : "أيام") + "</span>" +
        (e.time ? '<span class="clock" id="cd-clock">--:--:--</span>' : "") +
        "</div></button>");
    } else {
      out.push('<div class="card hero none"><div class="kicker muted">مفيش امتحان مسجل</div>' +
        '<div class="exam-name">مفيش امتحان جاي</div>' +
        '<div class="exam-meta muted">ضيف مواعيد الامتحانات من المعهد</div></div>');
    }

    // needs you today
    var needs = [];
    openTasks().forEach(function (t) {
      needs.push({
        icon: IC.dot, cls: "", title: t.title, sub: "مهمة",
        act: 'data-act="task-toggle" data-id="' + t.id + '"', tapIcon: true
      });
    });
    var drama = S.work.ours.drama;
    var activeEp = (drama.episodes || []).find(function (x) { return x.status === "active"; });
    var dramaDone = (drama.episodes || []).filter(function (x) { return x.status === "done"; }).length;
    if (activeEp) {
      needs.push({
        icon: IC.warn, cls: "warn", title: "حلقة " + activeEp.n + " لسه شغالة",
        sub: "سيزون " + drama.season + " — " + dramaDone + " من " + drama.total + " حلقات خلصت",
        act: 'data-act="tab" data-tab="work"'
      });
    }
    var cafe = S.personal.cafe;
    var untouched = (cafe.total || 0) - (cafe.leads || []).filter(function (l) { return l.status !== "notsent"; }).length;
    if (untouched > 0) {
      needs.push({
        icon: IC.dot, cls: "", title: untouched + " ليد كافيهات لسه ما اتواصلتش معاهم",
        sub: "خدمة محتوى الكافيهات", act: 'data-act="tab" data-tab="me"'
      });
    }
    if (needsBackup()) {
      var age = backupAgeDays();
      needs.push({
        icon: IC.warn, cls: "warn", title: "خد نسخة احتياطية",
        sub: age === null ? "ما عملتش نسخة ولا مرة — البيانات على الموبايل بس" : "آخر نسخة من " + age + " يوم",
        act: 'data-act="export"'
      });
    }

    out.push('<div class="section"><div class="section-head"><div class="section-title">محتاج منك النهاردة</div>' +
      '<span class="badge-count">' + needs.length + "</span></div>");
    if (!needs.length) {
      out.push('<div class="card"><div class="empty">مفيش حاجة مستعجلة النهاردة.<br>وقتك حر.</div></div>');
    } else {
      out.push('<div class="card"><div class="list">' + needs.map(function (n) {
        return '<div class="item"><div class="ico ' + n.cls + '">' + n.icon + "</div>" +
          '<button class="item-tap grow" ' + n.act + ">" +
          '<span class="grow"><span class="t" style="display:block">' + esc(n.title) + "</span>" +
          (n.sub ? '<span class="s" style="display:block">' + esc(n.sub) + "</span>" : "") + "</span>" +
          '<span class="chev">›</span></button></div>';
      }).join("") + "</div></div>");
    }
    out.push("</div>");

    return out.join("");
  }

  /* ---------- view: المعهد ---------- */
  function viewInst() {
    var cur = activeTerm();
    var lv = cur.level, tm = cur.term;
    var out = [];

    out.push('<div class="seg" role="tablist">' + S.levels.map(function (l) {
      return '<button role="tab" aria-selected="' + (l.id === lv.id) + '" data-act="level" data-id="' + l.id + '">' + esc(l.name) + "</button>";
    }).join("") + "</div>");

    out.push('<div class="seg" role="tablist">' + lv.terms.map(function (t) {
      return '<button role="tab" aria-selected="' + (t.id === tm.id) + '" data-act="term" data-id="' + t.id + '">' + esc(t.name) + "</button>";
    }).join("") + "</div>");

    var courses = tm.courses || [];
    if (!courses.length) {
      out.push('<div class="card"><div class="empty">الترم ده لسه فاضي.<br>ضيف مواده وامتحاناته وأنت في ثانية.</div>' +
        '<button class="btn primary wide" data-act="course-add">ضيف مادة</button></div>');
      return out.join("");
    }

    // courses
    out.push('<div class="section"><div class="section-head"><div class="section-title">المواد</div>' +
      '<span class="muted small">' + courses.length + " مواد</span></div>");
    out.push(courses.map(function (c) { return courseCard(c); }).join(""));
    out.push('<button class="btn wide ghost" data-act="course-add">+ مادة جديدة</button></div>');

    // timetable
    var days = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
    var slots = tm.timetable || [];
    out.push('<div class="section"><div class="section-head"><div class="section-title">الجدول</div>' +
      '<button class="btn ghost small" data-act="tt-add">+ محاضرة</button></div><div class="card">');
    var anySlot = false;
    days.forEach(function (d) {
      var list = slots.filter(function (s) { return s.day === d; }).sort(function (a, b) { return (a.time || "").localeCompare(b.time || ""); });
      if (!list.length) return;
      anySlot = true;
      out.push('<div class="tiny muted" style="font-weight:800;margin:10px 0 2px">' + d + "</div>");
      list.forEach(function (s) {
        out.push('<div class="pitem"><span class="kind" style="direction:ltr">' + esc(s.time || "--:--") + "</span>" +
          '<button class="nm" style="text-align:right" data-act="tt-edit" data-id="' + s.id + '">' + esc(s.course) +
          (s.place ? ' <span class="muted tiny">· ' + esc(s.place) + "</span>" : "") + "</button></div>");
      });
    });
    if (!anySlot) out.push('<div class="empty">مفيش جدول مسجل للترم ده.</div>');
    out.push("</div></div>");

    // exams
    var exams = tm.exams || [];
    var theory = exams.filter(function (e) { return e.kind === "theory"; })
      .sort(function (a, b) { return (a.date || "9999").localeCompare(b.date || "9999"); });
    var practical = exams.filter(function (e) { return e.kind !== "theory"; });
    out.push('<div class="section"><div class="section-head"><div class="section-title">الامتحانات</div>' +
      '<button class="btn ghost small" data-act="exam-add">+ امتحان</button></div><div class="card"><div class="list">');
    theory.forEach(function (e) {
      var d = e.date ? dayDiff(e.date) : null;
      var cls = d === null ? "" : (d < 0 ? "muted" : d <= 7 ? "late" : d <= 21 ? "active" : "");
      out.push('<div class="item"><div class="ico">' + IC.exam + "</div>" +
        '<button class="item-tap grow" data-act="exam-edit" data-id="' + e.id + '">' +
        '<span class="grow"><span class="t" style="display:block">' + esc(e.course) + "</span>" +
        '<span class="s" style="display:block">' + esc(fmtDate(e.date)) + (e.time ? " — " + esc(fmtTime(e.time)) : " — الوقت مش محدد") + "</span></span>" +
        (d === null ? "" : '<span class="chip ' + cls + '">' + esc(daysLabel(d)) + "</span>") +
        '<span class="chev">›</span></button></div>');
    });
    practical.forEach(function (e) {
      out.push('<div class="item"><div class="ico ok">' + IC.ok + "</div>" +
        '<button class="item-tap grow" data-act="exam-edit" data-id="' + e.id + '">' +
        '<span class="grow"><span class="t" style="display:block">' + esc(e.course) + "</span>" +
        '<span class="s" style="display:block">' + esc(e.note || "عملي") + "</span></span>" +
        '<span class="chip done">خلص</span><span class="chev">›</span></button></div>');
    });
    if (!theory.length && !practical.length) out.push('<div class="empty">مفيش امتحانات مسجلة.</div>');
    out.push("</div></div></div>");

    // grades
    var grades = tm.grades || [];
    out.push('<div class="section"><div class="section-head"><div class="section-title">الدرجات</div>' +
      '<button class="btn ghost small" data-act="grade-add">+ درجة</button></div><div class="card">');
    if (!grades.length) {
      out.push('<div class="empty">مفيش درجات مسجلة.<br>أول ما تظهر نتيجة، سجلها هنا.</div>');
    } else {
      grades.forEach(function (g) {
        out.push('<div class="kv"><button class="k" data-act="grade-edit" data-id="' + g.id + '" style="text-align:right">' + esc(g.course) + "</button>" +
          '<span class="v">' + esc(g.grade) + (g.max ? " / " + esc(g.max) : "") + "</span></div>");
      });
    }
    out.push("</div></div>");

    if (tm.lms) {
      out.push('<div class="section"><a class="btn wide" href="' + esc(tm.lms) + '" target="_blank" rel="noopener">' + IC.link + " افتح منصة المعهد</a></div>");
    }
    return out.join("");
  }

  function courseCard(c) {
    var open = ui.openCourse === c.id;
    var items = c.items || [];
    var sheets = items.filter(function (i) { return i.kind === "sheet" || i.kind === "report"; });
    var doneSheets = sheets.filter(function (i) { return i.status === "submitted"; }).length;
    var d = c.examDate ? dayDiff(c.examDate) : null;
    var out = [];

    out.push('<div class="card">');
    out.push('<button class="course-head" data-act="course-toggle" data-id="' + c.id + '">' +
      '<span class="grow"><span class="course-name" style="display:block">' + esc(c.ar) + "</span>" +
      '<span class="course-en" style="display:block">' + esc(c.en || "") + "</span>" +
      '<span class="course-sub">' +
      (c.examDate ? '<span class="chip ' + (d !== null && d <= 7 ? "late" : d !== null && d <= 21 ? "active" : "") + '">امتحان ' + esc(fmtShort(c.examDate)) + "</span>" : '<span class="chip">مفيش تاريخ امتحان</span>') +
      (sheets.length ? '<span class="chip ' + (doneSheets > 0 ? "done" : "") + '">' + doneSheets + " من " + sheets.length + " مرفوع</span>" : "") +
      '<span class="chip">' + items.length + " حاجة</span>" +
      "</span></span>" +
      '<span class="chev">' + (open ? "\u2303" : "\u2304") + "</span></button>");

    if (open) {
      out.push('<div class="divider"></div>');
      var groups = [];
      items.forEach(function (i) {
        var k = i.sec || "";
        var g = null;
        for (var gi = 0; gi < groups.length; gi++) { if (groups[gi].k === k) g = groups[gi]; }
        if (!g) { g = { k: k, items: [] }; groups.push(g); }
        g.items.push(i);
      });
      groups.forEach(function (g) {
        if (g.k) out.push('<div class="sec-label">' + esc(g.k) + "</div>");
        g.items.forEach(function (i) { out.push(itemRow(c, i)); });
      });
      if (!items.length) out.push('<div class="empty">مفيش حاجات مسجلة للمادة دي.</div>');
      out.push('<div class="row" style="gap:8px;margin-top:12px">' +
        '<button class="btn grow" data-act="item-add" data-course="' + c.id + '">+ حاجة</button>' +
        '<button class="btn grow" data-act="course-edit" data-id="' + c.id + '">تعديل المادة</button></div>');
      if (c.notes) out.push('<div class="tiny muted" style="margin-top:8px">' + esc(c.notes) + "</div>");
    }
    out.push("</div>");
    return out.join("");
  }

  function itemRow(c, i) {
    var st = (i.kind === "sheet" || i.kind === "report") && i.status;
    var name = i.url
      ? '<a class="nm" style="text-align:right;display:block" href="' + esc(i.url) + '" target="_blank" rel="noopener">' + esc(i.name) + "</a>"
      : '<span class="nm" style="text-align:right;display:block">' + esc(i.name) + "</span>";
    return '<div class="pitem"><span class="kind">' + esc(KIND_LABEL[i.kind] || "بند") + "</span>" +
      '<div class="grow">' + name +
      (i.note ? '<span class="tiny muted" style="display:block">' + esc(i.note) + "</span>" : "") +
      ((i.files || []).length ? '<span class="tiny muted" style="display:block">' + i.files.map(function (f) { return "\u2022 " + esc(f); }).join("<br>") + "</span>" : "") +
      "</div>" +
      (st ? '<button class="chip ' + esc(i.status) + '" data-act="sheet-cycle" data-course="' + c.id + '" data-id="' + i.id + '">' + esc(SHEET_STATUS[i.status] || "\u2014") + "</button>" : "") +
      '<button class="icon-btn" data-act="item-edit" data-course="' + c.id + '" data-id="' + i.id + '" aria-label="تعديل">\u270e</button>' +
      "</div>";
  }

  /* ---------- view: كورسات (ريد تيم) ---------- */
  function viewCourses() {
    var stages = S.roadmap || [];
    function flat(st) {
      var o = [];
      (st.tracks || []).forEach(function (t) { (t.resources || []).forEach(function (r) { o.push(r); }); });
      return o;
    }
    var all = stages.reduce(function (a, s) { return a.concat(flat(s)); }, []);
    var done = all.filter(function (r) { return r.done; }).length;
    var pct = all.length ? Math.round((done / all.length) * 100) : 0;
    var out = [];

    out.push('<div class="card"><div class="row between"><div class="grow">' +
      '<div class="course-name">خطة الريد تيم</div>' +
      '<div class="small muted">مسار متدرّج. كل مرحلة فيها مسارين كاملين لوحدهم: مواقع، ويوتيوب. خلصت ' + done + " من " + all.length + " مصدر.</div>" +
      '</div><span class="badge-count">' + pct + "%</span></div>" +
      '<div class="progress"><span style="width:' + pct + '%"></span></div></div>');

    out.push('<div class="section">' + stages.map(function (st) {
      var res = flat(st);
      var doneN = res.filter(function (r) { return r.done; }).length;
      return '<div class="card"><div class="stage ' + esc(st.status) + '">' +
        '<div class="stage-dot"></div>' +
        '<div class="row between" style="align-items:flex-start;gap:8px">' +
        '<div class="grow"><div class="course-name" style="font-size:17px">' + esc(st.title) + "</div>" +
        '<div class="small muted" style="margin-top:2px">' + esc(st.goal || "") + "</div></div>" +
        '<button class="chip ' + esc(st.status) + '" data-act="stage-cycle" data-id="' + st.id + '">' + esc(STAGE_STATUS[st.status] || "لسه") + "</button></div>" +
        '<div class="tiny muted" style="margin:8px 0 2px">خلصت ' + doneN + " من " + res.length + "</div>" +
        (st.tracks || []).map(function (t) {
          var tr = t.resources || [];
          var tDone = tr.filter(function (r) { return r.done; }).length;
          return '<div class="track"><div class="track-head">' +
            '<span class="track-name">' + esc(t.label) + "</span>" +
            '<span class="tiny muted">' + tDone + " من " + tr.length + "</span></div>" +
            tr.map(function (r) { return resRow(r); }).join("") + "</div>";
        }).join("") +
        "</div></div>";
    }).join("") + "</div>");

    out.push('<div class="section"><div class="card flat"><div class="tiny muted">كل اللينكات دي اتأكدت إنها شغالة. المدفوع مكتوب عليه، ومش لازم تدفع في حاجة قبل ما تخلص المجاني.</div></div></div>');
    return out.join("");
  }

  function resRow(r) {
    return '<div class="res">' +
      '<button class="check ' + (r.done ? "on" : "") + '" data-act="res-toggle" data-id="' + r.id + '" aria-label="خلصته">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></button>' +
      '<div class="nm"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.name) + "</a>" +
      '<div class="tags"><span class="tag">' + esc(r.type) + "</span>" +
      '<span class="tag ' + (r.cost === "free" ? "free" : r.cost === "paid" ? "paid" : "") + '">' +
      (r.cost === "free" ? "مجاني" : r.cost === "paid" ? "مدفوع" : "مجاني جزئيًا") + "</span></div></div></div>";
  }

  /* ---------- view: شغل ---------- */
  function viewWork() {
    var ours = S.work.ours, d = ours.drama, out = [];
    var done = (d.episodes || []).filter(function (e) { return e.status === "done"; }).length;
    var pct = Math.round((done / (d.total || 12)) * 100);

    out.push('<div class="section"><div class="section-head"><div class="section-title big">شغلنا مع بعض</div></div>');
    out.push('<div class="card"><div class="row between"><div class="grow">' +
      '<div class="course-name">' + esc(d.title) + "</div>" +
      '<div class="small muted">سيزون ' + d.season + " — " + done + " من " + d.total + " حلقات خلصت</div></div>" +
      '<span class="badge-count">' + pct + "%</span></div>" +
      '<div class="progress"><span style="width:' + pct + '%"></span></div>' +
      '<div class="eps">' + (d.episodes || []).map(function (e) {
        return '<button class="ep ' + esc(e.status) + '" data-act="ep-cycle" data-n="' + e.n + '">' + e.n + "</button>";
      }).join("") + "</div>" +
      '<div class="divider"></div>' +
      '<div class="row between"><span class="small muted">دوس على أي حلقة تغيّر حالتها</span>' +
      '<button class="btn ghost small" data-act="drama-note">تعديل الملاحظة</button></div>' +
      (d.note ? '<div class="small" style="margin-top:6px">' + esc(d.note) + "</div>" : "") +
      ((d.links || []).length ? '<div class="divider"></div>' + d.links.map(function (l) {
        return '<a class="link-row" href="' + esc(l.url) + '" target="_blank" rel="noopener"><span class="grow"><span class="nm" style="display:block">' + esc(l.name) + "</span></span>" + IC.link + "</a>";
      }).join("") : "") +
      "</div>");

    out.push('<div class="card"><div class="row between" style="margin-bottom:6px"><div class="section-title">حاجات تانية بنعملها</div>' +
      '<button class="btn ghost small" data-act="extra-add">+ حاجة</button></div>' +
      ((ours.extras || []).length ? '<div class="list">' + ours.extras.map(function (x) {
        return '<div class="item"><div class="ico">' + IC.dot + "</div>" +
          '<button class="item-tap grow" data-act="extra-edit" data-id="' + x.id + '">' +
          '<span class="grow"><span class="t" style="display:block">' + esc(x.title) + "</span>" +
          (x.note ? '<span class="s" style="display:block">' + esc(x.note) + "</span>" : "") + "</span>" +
          '<span class="chev">›</span></button></div>';
      }).join("") + "</div>" : '<div class="empty">مفيش حاجة تانية شغالة معايا دلوقتي.</div>') +
      "</div></div>");

    out.push('<div class="section"><div class="section-head"><div class="section-title big">شغلي أنا</div>' +
      '<button class="btn ghost small" data-act="mine-add">+ حاجة</button></div>');
    out.push('<div class="card">' + ((S.work.mine || []).length ? '<div class="list">' + S.work.mine.map(function (x) {
      return '<div class="item"><div class="ico">' + IC.dot + "</div>" +
        '<button class="item-tap grow" data-act="mine-edit" data-id="' + x.id + '">' +
        '<span class="grow"><span class="t" style="display:block">' + esc(x.title) + "</span>" +
        (x.note ? '<span class="s" style="display:block">' + esc(x.note) + "</span>" : "") + "</span>" +
        '<span class="chev">›</span></button></div>';
    }).join("") + "</div>" : '<div class="empty">المساحة دي ليك.<br>أي شغل مش بينا — حطّه هنا.</div>') + "</div></div>");

    return out.join("");
  }

  /* ---------- view: شخصي ---------- */
  function viewMe() {
    var P = S.personal, out = [];

    // goals
    out.push('<div class="section">');
    (P.goals || []).forEach(function (g) {
      var steps = g.steps || [];
      var doneN = steps.filter(function (s) { return s.done; }).length;
      out.push('<div class="card ' + (g.top ? "goal-top" : "") + '">' +
        '<div class="row between" style="align-items:flex-start">' +
        '<div class="grow"><div class="course-name">' + esc(g.title) + "</div>" +
        (g.why ? '<div class="small muted">' + esc(g.why) + "</div>" : "") + "</div>" +
        '<span class="badge-count">' + doneN + " من " + steps.length + "</span></div>" +
        (steps.length ? '<div class="divider"></div>' + steps.map(function (s) {
          return '<div class="step ' + (s.done ? "done" : "") + '">' +
            '<button class="check ' + (s.done ? "on" : "") + '" data-act="step-toggle" data-goal="' + g.id + '" data-id="' + s.id + '" aria-label="خلصته">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></button>' +
            '<button class="grow" style="text-align:right" data-act="step-edit" data-goal="' + g.id + '" data-id="' + s.id + '">' +
            '<span class="t" style="display:block">' + esc(s.title) + "</span>" +
            (s.progress ? '<span class="s" style="display:block">' + esc(s.progress) + "</span>" : "") + "</button></div>";
        }).join("") : "") +
        '<div class="row" style="gap:8px;margin-top:10px">' +
        '<button class="btn grow" data-act="step-add" data-goal="' + g.id + '">+ خطوة</button>' +
        '<button class="btn grow" data-act="goal-edit" data-id="' + g.id + '">تعديل الهدف</button></div>' +
        "</div>");
    });
    out.push('<button class="btn wide ghost" data-act="goal-add">+ هدف جديد</button></div>');

    // cafe
    var cafe = P.cafe, leads = cafe.leads || [];
    var counts = {};
    LEAD_ORDER.forEach(function (k) { counts[k] = leads.filter(function (l) { return l.status === k; }).length; });
    var contacted = leads.filter(function (l) { return l.status !== "notsent"; }).length;
    out.push('<div class="section"><div class="section-head"><div class="section-title">خدمة محتوى الكافيهات</div>' +
      '<button class="btn ghost small" data-act="lead-add">+ ليد</button></div>' +
      '<div class="card">' +
      '<button class="course-name" style="display:block;width:100%;text-align:right;font-size:17px" data-act="cafe-total">' + (cafe.total || 0) + " ليد</button>" +
      '<div class="small muted">' + contacted + " اتواصلت معاهم · " + ((cafe.total || 0) - contacted) + " لسه</div>" +
      (leads.length ? '<div class="row wrap" style="gap:6px;margin-top:10px">' + LEAD_ORDER.map(function (k) {
        return '<span class="chip ' + k + '">' + LEAD_STATUS[k] + " " + counts[k] + "</span>";
      }).join("") + "</div>" : "") +
      (leads.length ? '<div class="divider"></div><div class="list">' + leads.map(function (l) {
        return '<div class="item"><div class="ico">' + IC.dot + "</div>" +
          '<button class="item-tap grow" data-act="lead-edit" data-id="' + l.id + '">' +
          '<span class="grow"><span class="t" style="display:block">' + esc(l.name) + "</span>" +
          (l.place ? '<span class="s" style="display:block">' + esc(l.place) + "</span>" : "") + "</span>" +
          '<span class="chip ' + esc(l.status) + '">' + esc(LEAD_STATUS[l.status] || "—") + "</span></button></div>";
      }).join("") + "</div>" : '<div class="empty">الـ' + (cafe.total || 0) + ' ليد مسجلين كعدد بس.<br>ضيفهم بالاسم لما تبدأ، وتابع كل واحد هنا.</div>') +
      "</div></div>");

    // translation
    var tr = P.translation || {};
    out.push('<div class="card"><div class="row between"><div class="grow">' +
      '<div class="course-name" style="font-size:17px">الترجمة</div>' +
      '<div class="small muted">' + esc(tr.note || "") + "</div></div>" +
      '<button class="chip ' + (tr.status === "active" ? "active" : "") + '" data-act="tr-cycle">' + (tr.status === "active" ? "شغالة" : "متوقفة") + "</button></div>" +
      (tr.link ? '<div class="divider"></div><a class="link-row" href="' + esc(tr.link) + '" target="_blank" rel="noopener"><span class="grow"><span class="nm" style="display:block">خطة الترجمة — سنة كاملة</span></span>' + IC.link + "</a>" : "") +
      "</div></div>");

    // notes
    out.push('<div class="section"><div class="section-head"><div class="section-title">ملاحظاتي</div>' +
      '<button class="btn ghost small" data-act="note-add">+ ملاحظة</button></div><div class="card">');
    if (!(S.notes || []).length) out.push('<div class="empty">مفيش ملاحظات.</div>');
    else out.push('<div class="list">' + S.notes.map(function (n) {
      return '<div class="item"><div class="ico">' + IC.dot + "</div>" +
        '<button class="item-tap grow" data-act="note-edit" data-id="' + n.id + '">' +
        '<span class="grow"><span class="t" style="display:block;font-weight:500">' + esc(n.text) + "</span>" +
        '<span class="s" style="display:block">' + esc((n.at || "").slice(0, 10)) + "</span></span>" +
        '<span class="chev">›</span></button></div>';
    }).join("") + "</div>");
    out.push("</div></div>");

    // links
    out.push('<div class="section"><div class="section-head"><div class="section-title">روابط مهمة</div>' +
      '<button class="btn ghost small" data-act="link-add">+ رابط</button></div><div class="card">' +
      ((P.links || []).length ? P.links.map(function (l) {
        return '<a class="link-row" href="' + esc(l.url) + '" target="_blank" rel="noopener"><span class="grow"><span class="nm" style="display:block">' + esc(l.name) + "</span>" +
          '<span class="host" style="display:block">' + esc(hostOf(l.url)) + "</span></span>" + IC.link + "</a>";
      }).join("") : '<div class="empty">مفيش روابط.</div>') + "</div></div>");

    // settings
    var age = backupAgeDays();
    out.push('<div class="section"><div class="section-head"><div class="section-title">الإعدادات</div></div><div class="card">' +
      '<div class="kv"><span class="k">المظهر</span><button class="v" data-act="theme-toggle">' + (S.settings.theme === "dark" ? "ليلي" : "نهاري") + " ›</button></div>" +
      '<div class="kv"><span class="k">آخر نسخة احتياطية</span><span class="v">' + (age === null ? "ولا مرة" : "من " + age + " يوم") + "</span></div>" +
      '<div class="row" style="gap:8px;margin-top:12px">' +
      '<button class="btn grow" data-act="export">نسخة احتياطية</button>' +
      '<button class="btn grow" data-act="import">استرجاع نسخة</button></div>' +
      '<div class="tiny muted" style="margin-top:8px">النسخة بتطلعلك في قائمة المشاركة — اختار Google Drive أو واتساب أو أي حاجة. ولو المشاركة مش متاحة، بتتنزّل على الجهاز.</div>' +
      '<div class="divider"></div>' +
      '<button class="btn danger wide" data-act="reset">امسح كل البيانات</button>' +
      '<div class="tiny muted" style="margin-top:10px">كل حاجة على موبايلك. مفيش سيرفر ومفيش حساب، ومفيش باسوردات ولا أرقام كروت في التطبيق.</div>' +
      "</div></div>");

    return out.join("");
  }

  function hostOf(u) {
    try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
  }

  /* ---------- forms ---------- */
  function fieldHtml(f, val) {
    val = val == null ? "" : val;
    var id = "f-" + f.key;
    var input;
    if (f.type === "textarea") {
      input = '<textarea id="' + id + '" name="' + f.key + '" placeholder="' + esc(f.ph || "") + '">' + esc(val) + "</textarea>";
    } else if (f.type === "select") {
      input = '<select id="' + id + '" name="' + f.key + '">' + (f.options || []).map(function (o) {
        return '<option value="' + esc(o.v) + '"' + (String(o.v) === String(val) ? " selected" : "") + ">" + esc(o.l) + "</option>";
      }).join("") + "</select>";
    } else {
      var t = f.type === "date" ? "date" : f.type === "time" ? "time" : f.type === "number" ? "number" : "text";
      var extra = f.type === "url" ? ' inputmode="url" dir="ltr"' : "";
      if (f.type === "number") extra += ' inputmode="numeric"';
      input = '<input id="' + id + '" name="' + f.key + '" type="' + t + '"' + extra + ' value="' + esc(val) + '" placeholder="' + esc(f.ph || "") + '">';
    }
    return '<div class="field"><label for="' + id + '">' + esc(f.label) + "</label>" + input + "</div>";
  }

  function openForm(o) {
    var root = $("#sheet");
    var fields = o.fields || [];
    var values = o.values || {};
    var html = '<div class="sheet-backdrop" data-act="close-sheet"></div>' +
      '<form class="sheet" id="sheet-form" novalidate>' +
      '<div class="sheet-head"><h2>' + esc(o.title) + '</h2><button type="button" class="icon-btn" data-act="close-sheet" aria-label="إغلاق">✕</button></div>' +
      '<div class="sheet-body">' + fields.map(function (f) { return fieldHtml(f, values[f.key]); }).join("") + "</div>" +
      '<div class="sheet-foot">' +
      (o.onDelete ? '<button type="button" class="btn danger" data-act="sheet-delete">حذف</button>' : "") +
      '<button type="submit" class="btn primary grow">' + esc(o.submit || "حفظ") + "</button></div></form>";
    root.innerHTML = html;
    root.classList.add("open");
    var form = $("#sheet-form");
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var data = {};
      fields.forEach(function (f) {
        var el = form.querySelector('[name="' + f.key + '"]');
        data[f.key] = el ? el.value.trim() : "";
      });
      closeSheet();
      if (o.onSubmit) o.onSubmit(data);
    });
    var del = form.querySelector('[data-act="sheet-delete"]');
    if (del) del.addEventListener("click", function () {
      closeSheet();
      if (o.onDelete) o.onDelete();
    });
    var first = form.querySelector("input,textarea,select");
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 160);
  }

  function openSheetHtml(title, bodyHtml) {
    var root = $("#sheet");
    root.innerHTML = '<div class="sheet-backdrop" data-act="close-sheet"></div>' +
      '<div class="sheet"><div class="sheet-head"><h2>' + esc(title) + '</h2>' +
      '<button type="button" class="icon-btn" data-act="close-sheet" aria-label="إغلاق">✕</button></div>' +
      bodyHtml + "</div>";
    root.classList.add("open");
  }

  function closeSheet() {
    var root = $("#sheet");
    root.classList.remove("open");
    setTimeout(function () { if (!root.classList.contains("open")) root.innerHTML = ""; }, 240);
  }

  function confirmSheet(o) {
    openSheetHtml(o.title, '<div class="small muted" style="margin-bottom:14px">' + esc(o.text || "") + "</div>" +
      '<div class="sheet-foot"><button class="btn ghost" data-act="close-sheet">إلغاء</button>' +
      '<button class="btn ' + (o.danger === false ? "primary" : "danger") + ' grow" id="confirm-ok">' + esc(o.ok || "تأكيد") + "</button></div>");
    var b = $("#confirm-ok");
    if (b) b.addEventListener("click", function () { closeSheet(); if (o.onOk) o.onOk(); });
  }

  function quickMenu() {
    openSheetHtml("إضافة سريعة",
      '<div class="quick-list">' +
      '<button class="btn" data-act="quick-task">مهمة للنهاردة</button>' +
      '<button class="btn" data-act="quick-note">ملاحظة سريعة</button>' +
      '<button class="btn" data-act="quick-lead">ليد كافيه</button>' +
      '<button class="btn" data-act="quick-mine">حاجة في شغلي</button>' +
      "</div>");
  }

  /* ---------- mutations ---------- */
  function findCourse(id) {
    var found = null;
    S.levels.forEach(function (l) { l.terms.forEach(function (t) { (t.courses || []).forEach(function (c) { if (c.id === id) found = c; }); }); });
    return found;
  }
  function findTermData() { return activeTerm().term; }

  var A = {}; // actions

  A.tab = function (b) { go(b.getAttribute("data-tab")); };
  A.level = function (b) { ui.level = b.getAttribute("data-id"); ui.openCourse = null; render(); };
  A.term = function (b) { ui.term = b.getAttribute("data-id"); ui.openCourse = null; render(); };

  A["course-toggle"] = function (b) {
    var id = b.getAttribute("data-id");
    ui.openCourse = ui.openCourse === id ? null : id;
    render();
  };

  A["course-add"] = function () {
    openForm({
      title: "مادة جديدة", submit: "إضافة",
      fields: [
        { key: "ar", label: "اسم المادة بالعربي", ph: "مثال: الإلكترونيات" },
        { key: "en", label: "الاسم بالإنجليزي (اختياري)" },
        { key: "examDate", label: "تاريخ الامتحان (اختياري)", type: "date" }
      ],
      onSubmit: function (d) {
        if (!d.ar) return toast("اكتب اسم المادة");
        var t = findTermData();
        t.courses = t.courses || [];
        t.courses.push({ id: uid("c"), ar: d.ar, en: d.en, examDate: d.examDate, examTime: "", notes: "", items: [] });
        save(); render(); toast("اتضافت");
      }
    });
  };

  A["course-edit"] = function (b) {
    var c = findCourse(b.getAttribute("data-id"));
    if (!c) return;
    openForm({
      title: c.ar, submit: "حفظ",
      values: { ar: c.ar, en: c.en, examDate: c.examDate, examTime: c.examTime },
      fields: [
        { key: "ar", label: "الاسم بالعربي" },
        { key: "en", label: "الاسم بالإنجليزي" },
        { key: "examDate", label: "تاريخ الامتحان", type: "date" },
        { key: "examTime", label: "وقت الامتحان (لو معروف)", type: "time" }
      ],
      onSubmit: function (d) {
        c.ar = d.ar || c.ar; c.en = d.en; c.examDate = d.examDate; c.examTime = d.examTime;
        save(); render(); toast("اتحفظ");
      },
      onDelete: function () {
        S.levels.forEach(function (l) {
          l.terms.forEach(function (t) {
            t.courses = (t.courses || []).filter(function (x) { return x.id !== c.id; });
          });
        });
        save(); render(); toast("اتحذفت");
      }
    });
  };

  A["item-add"] = function (b) {
    var c = findCourse(b.getAttribute("data-course"));
    if (!c) return;
    openForm({
      title: "حاجة في " + c.ar, submit: "إضافة",
      fields: [
        { key: "name", label: "الاسم", ph: "شيت 6 / محاضرة 5 / ملف" },
        { key: "kind", label: "النوع", type: "select", options: Object.keys(KIND_LABEL).map(function (k) { return { v: k, l: KIND_LABEL[k] }; }) },
        { key: "status", label: "الحالة (للشيتات والتقارير)", type: "select", options: SHEET_ORDER.map(function (k) { return { v: k, l: SHEET_STATUS[k] }; }) },
        { key: "note", label: "ملاحظة (اختياري)" }
      ],
      values: { kind: "sheet", status: "todo" },
      onSubmit: function (d) {
        if (!d.name) return toast("اكتب الاسم");
        c.items = c.items || [];
        var it = { id: uid("i"), name: d.name, kind: d.kind };
        if (d.kind === "sheet" || d.kind === "report") it.status = d.status || "todo";
        if (d.note) it.note = d.note;
        c.items.push(it);
        save(); render(); toast("اتضافت");
      }
    });
  };

  A["item-edit"] = function (b) {
    var c = findCourse(b.getAttribute("data-course"));
    if (!c) return;
    var it = (c.items || []).find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!it) return;
    openForm({
      title: it.name, submit: "حفظ",
      values: it,
      fields: [
        { key: "name", label: "الاسم" },
        { key: "kind", label: "النوع", type: "select", options: Object.keys(KIND_LABEL).map(function (k) { return { v: k, l: KIND_LABEL[k] }; }) },
        { key: "status", label: "الحالة", type: "select", options: SHEET_ORDER.map(function (k) { return { v: k, l: SHEET_STATUS[k] }; }) },
        { key: "note", label: "ملاحظة" }
      ],
      onSubmit: function (d) {
        it.name = d.name || it.name; it.kind = d.kind;
        if (it.kind === "sheet" || it.kind === "report") it.status = d.status; else delete it.status;
        it.note = d.note || "";
        save(); render(); toast("اتحفظ");
      },
      onDelete: function () {
        c.items = (c.items || []).filter(function (x) { return x.id !== it.id; });
        save(); render(); toast("اتحذف");
      }
    });
  };

  A["sheet-cycle"] = function (b) {
    var c = findCourse(b.getAttribute("data-course"));
    if (!c) return;
    var it = (c.items || []).find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!it) return;
    var i = SHEET_ORDER.indexOf(it.status);
    it.status = SHEET_ORDER[(i + 1) % SHEET_ORDER.length];
    save(); render(); toast(SHEET_STATUS[it.status]);
  };

  A["exam-add"] = function () {
    openForm({
      title: "امتحان جديد", submit: "إضافة",
      fields: [
        { key: "course", label: "المادة" },
        { key: "date", label: "التاريخ", type: "date" },
        { key: "time", label: "الوقت (لو معروف)", type: "time" },
        { key: "kind", label: "النوع", type: "select", options: [{ v: "theory", l: "نظري" }, { v: "practical", l: "عملي" }] },
        { key: "note", label: "ملاحظة (اختياري)" }
      ],
      values: { kind: "theory" },
      onSubmit: function (d) {
        if (!d.course) return toast("اكتب اسم المادة");
        var t = findTermData();
        t.exams = t.exams || [];
        t.exams.push({ id: uid("x"), course: d.course, date: d.date, time: d.time, kind: d.kind, status: "todo", note: d.note });
        save(); render(); toast("اتضاف");
      }
    });
  };

  A["exam-edit"] = function (b) {
    var t = findTermData();
    var e = (t.exams || []).find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!e) return;
    openForm({
      title: e.course, submit: "حفظ",
      values: e,
      fields: [
        { key: "course", label: "المادة" },
        { key: "date", label: "التاريخ", type: "date" },
        { key: "time", label: "الوقت", type: "time" },
        { key: "kind", label: "النوع", type: "select", options: [{ v: "theory", l: "نظري" }, { v: "practical", l: "عملي" }] },
        { key: "status", label: "الحالة", type: "select", options: [{ v: "todo", l: "جاي" }, { v: "done", l: "خلص" }] },
        { key: "note", label: "ملاحظة" }
      ],
      onSubmit: function (d) {
        e.course = d.course; e.date = d.date; e.time = d.time; e.kind = d.kind; e.status = d.status; e.note = d.note;
        save(); render(); toast("اتحفظ");
      },
      onDelete: function () {
        t.exams = (t.exams || []).filter(function (x) { return x.id !== e.id; });
        save(); render(); toast("اتحذف");
      }
    });
  };

  A["tt-add"] = function () {
    openForm({
      title: "محاضرة في الجدول", submit: "إضافة",
      fields: [
        { key: "day", label: "اليوم", type: "select", options: ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"].map(function (d) { return { v: d, l: d }; }) },
        { key: "time", label: "الوقت", type: "time" },
        { key: "course", label: "المادة" },
        { key: "place", label: "المكان" }
      ],
      onSubmit: function (d) {
        if (!d.course) return toast("اكتب اسم المادة");
        var t = findTermData();
        t.timetable = t.timetable || [];
        t.timetable.push({ id: uid("tt"), day: d.day, time: d.time, course: d.course, place: d.place });
        save(); render(); toast("اتضافت");
      }
    });
  };

  A["tt-edit"] = function (b) {
    var t = findTermData();
    var s = (t.timetable || []).find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!s) return;
    openForm({
      title: s.course, submit: "حفظ", values: s,
      fields: [
        { key: "day", label: "اليوم", type: "select", options: ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"].map(function (d) { return { v: d, l: d }; }) },
        { key: "time", label: "الوقت", type: "time" },
        { key: "course", label: "المادة" },
        { key: "place", label: "المكان" }
      ],
      onSubmit: function (d) {
        s.day = d.day; s.time = d.time; s.course = d.course; s.place = d.place;
        save(); render(); toast("اتحفظ");
      },
      onDelete: function () {
        t.timetable = (t.timetable || []).filter(function (x) { return x.id !== s.id; });
        save(); render(); toast("اتحذف");
      }
    });
  };

  A["grade-add"] = function () {
    openForm({
      title: "درجة", submit: "إضافة",
      fields: [
        { key: "course", label: "المادة" },
        { key: "grade", label: "الدرجة", type: "number" },
        { key: "max", label: "من كام (اختياري)", type: "number" }
      ],
      onSubmit: function (d) {
        if (!d.course) return toast("اكتب اسم المادة");
        var t = findTermData();
        t.grades = t.grades || [];
        t.grades.push({ id: uid("g"), course: d.course, grade: d.grade, max: d.max });
        save(); render(); toast("اتضافت");
      }
    });
  };

  A["grade-edit"] = function (b) {
    var t = findTermData();
    var g = (t.grades || []).find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!g) return;
    openForm({
      title: g.course, submit: "حفظ", values: g,
      fields: [
        { key: "course", label: "المادة" },
        { key: "grade", label: "الدرجة", type: "number" },
        { key: "max", label: "من كام", type: "number" }
      ],
      onSubmit: function (d) { g.course = d.course; g.grade = d.grade; g.max = d.max; save(); render(); toast("اتحفظ"); },
      onDelete: function () {
        t.grades = (t.grades || []).filter(function (x) { return x.id !== g.id; });
        save(); render(); toast("اتحذفت");
      }
    });
  };

  /* ---------- roadmap actions ---------- */
  A["stage-cycle"] = function (b) {
    var st = S.roadmap.find(function (s) { return s.id === b.getAttribute("data-id"); });
    if (!st) return;
    var i = EP_ORDER.indexOf(st.status);
    st.status = EP_ORDER[(i + 1) % EP_ORDER.length];
    save(); render(); toast(STAGE_STATUS[st.status]);
  };
  A["res-toggle"] = function (b) {
    var id = b.getAttribute("data-id");
    var hit = null, stage = null;
    (S.roadmap || []).forEach(function (st) {
      (st.tracks || []).forEach(function (t) {
        (t.resources || []).forEach(function (r) { if (r.id === id) { hit = r; stage = st; } });
      });
    });
    if (!hit) return;
    hit.done = !hit.done;
    if (hit.done && stage && stage.status === "todo") stage.status = "active";
    save(); render();
    if (hit.done) toast("تمام");
  };

  /* ---------- work actions ---------- */
  A["ep-cycle"] = function (b) {
    var d = S.work.ours.drama;
    var ep = (d.episodes || []).find(function (x) { return String(x.n) === b.getAttribute("data-n"); });
    if (!ep) return;
    var i = EP_ORDER.indexOf(ep.status);
    ep.status = EP_ORDER[(i + 1) % EP_ORDER.length];
    save(); render(); toast("حلقة " + ep.n + ": " + EP_STATUS[ep.status]);
  };
  A["drama-note"] = function () {
    var d = S.work.ours.drama;
    openForm({
      title: "ملاحظة الدراما", submit: "حفظ", values: { note: d.note, title: d.title },
      fields: [{ key: "title", label: "الاسم" }, { key: "note", label: "الملاحظة", type: "textarea" }],
      onSubmit: function (v) { d.title = v.title || d.title; d.note = v.note; save(); render(); toast("اتحفظ"); }
    });
  };
  A["extra-add"] = function () {
    openForm({
      title: "حاجة بنعملها مع بعض", submit: "إضافة",
      fields: [{ key: "title", label: "الاسم" }, { key: "note", label: "ملاحظة (اختياري)", type: "textarea" }],
      onSubmit: function (d) {
        if (!d.title) return toast("اكتب الاسم");
        S.work.ours.extras.push({ id: uid("e"), title: d.title, note: d.note });
        save(); render(); toast("اتضافت");
      }
    });
  };
  A["extra-edit"] = function (b) {
    var x = S.work.ours.extras.find(function (i) { return i.id === b.getAttribute("data-id"); });
    if (!x) return;
    openForm({
      title: x.title, submit: "حفظ", values: x,
      fields: [{ key: "title", label: "الاسم" }, { key: "note", label: "ملاحظة", type: "textarea" }],
      onSubmit: function (d) { x.title = d.title || x.title; x.note = d.note; save(); render(); toast("اتحفظ"); },
      onDelete: function () {
        S.work.ours.extras = S.work.ours.extras.filter(function (i) { return i.id !== x.id; });
        save(); render(); toast("اتحذفت");
      }
    });
  };
  A["mine-add"] = function () {
    openForm({
      title: "حاجة في شغلي", submit: "إضافة",
      fields: [{ key: "title", label: "الاسم" }, { key: "note", label: "ملاحظة (اختياري)", type: "textarea" }],
      onSubmit: function (d) {
        if (!d.title) return toast("اكتب الاسم");
        S.work.mine.push({ id: uid("m"), title: d.title, note: d.note });
        save(); render(); toast("اتضافت");
      }
    });
  };
  A["mine-edit"] = function (b) {
    var x = S.work.mine.find(function (i) { return i.id === b.getAttribute("data-id"); });
    if (!x) return;
    openForm({
      title: x.title, submit: "حفظ", values: x,
      fields: [{ key: "title", label: "الاسم" }, { key: "note", label: "ملاحظة", type: "textarea" }],
      onSubmit: function (d) { x.title = d.title || x.title; x.note = d.note; save(); render(); toast("اتحفظ"); },
      onDelete: function () {
        S.work.mine = S.work.mine.filter(function (i) { return i.id !== x.id; });
        save(); render(); toast("اتحذفت");
      }
    });
  };

  /* ---------- personal actions ---------- */
  A["goal-add"] = function () {
    openForm({
      title: "هدف جديد", submit: "إضافة",
      fields: [{ key: "title", label: "الهدف" }, { key: "why", label: "ليه (اختياري)", type: "textarea" }],
      onSubmit: function (d) {
        if (!d.title) return toast("اكتب الهدف");
        S.personal.goals.push({ id: uid("g"), title: d.title, why: d.why, steps: [] });
        save(); render(); toast("اتضاف");
      }
    });
  };
  A["goal-edit"] = function (b) {
    var g = S.personal.goals.find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!g) return;
    openForm({
      title: g.title, submit: "حفظ", values: g,
      fields: [{ key: "title", label: "الهدف" }, { key: "why", label: "ليه", type: "textarea" }],
      onSubmit: function (d) { g.title = d.title || g.title; g.why = d.why; save(); render(); toast("اتحفظ"); },
      onDelete: function () {
        S.personal.goals = S.personal.goals.filter(function (x) { return x.id !== g.id; });
        save(); render(); toast("اتحذف");
      }
    });
  };
  A["step-add"] = function (b) {
    var g = S.personal.goals.find(function (x) { return x.id === b.getAttribute("data-goal"); });
    if (!g) return;
    openForm({
      title: "خطوة جديدة", submit: "إضافة",
      fields: [{ key: "title", label: "الخطوة" }, { key: "progress", label: "الوضع الحالي (اختياري)" }],
      onSubmit: function (d) {
        if (!d.title) return toast("اكتب الخطوة");
        g.steps = g.steps || [];
        g.steps.push({ id: uid("s"), title: d.title, progress: d.progress, done: false });
        save(); render(); toast("اتضافت");
      }
    });
  };
  A["step-edit"] = function (b) {
    var g = S.personal.goals.find(function (x) { return x.id === b.getAttribute("data-goal"); });
    if (!g) return;
    var s = (g.steps || []).find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!s) return;
    openForm({
      title: s.title, submit: "حفظ", values: s,
      fields: [{ key: "title", label: "الخطوة" }, { key: "progress", label: "الوضع الحالي" }],
      onSubmit: function (d) { s.title = d.title || s.title; s.progress = d.progress; save(); render(); toast("اتحفظ"); },
      onDelete: function () {
        g.steps = g.steps.filter(function (x) { return x.id !== s.id; });
        save(); render(); toast("اتحذفت");
      }
    });
  };
  A["step-toggle"] = function (b) {
    var g = S.personal.goals.find(function (x) { return x.id === b.getAttribute("data-goal"); });
    if (!g) return;
    var s = (g.steps || []).find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!s) return;
    s.done = !s.done; save(); render(); if (s.done) toast("خلصت خطوة");
  };

  A["lead-add"] = function () {
    openForm({
      title: "ليد جديد", submit: "إضافة",
      fields: [
        { key: "name", label: "اسم الكافيه" },
        { key: "place", label: "المكان (اختياري)" },
        { key: "status", label: "الحالة", type: "select", options: LEAD_ORDER.map(function (k) { return { v: k, l: LEAD_STATUS[k] }; }) },
        { key: "note", label: "ملاحظة (اختياري)" }
      ],
      values: { status: "notsent" },
      onSubmit: function (d) {
        if (!d.name) return toast("اكتب الاسم");
        S.personal.cafe.leads.push({ id: uid("l"), name: d.name, place: d.place, status: d.status, note: d.note });
        save(); render(); toast("اتضاف");
      }
    });
  };
  A["lead-edit"] = function (b) {
    var l = S.personal.cafe.leads.find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!l) return;
    openForm({
      title: l.name, submit: "حفظ", values: l,
      fields: [
        { key: "name", label: "الاسم" },
        { key: "place", label: "المكان" },
        { key: "status", label: "الحالة", type: "select", options: LEAD_ORDER.map(function (k) { return { v: k, l: LEAD_STATUS[k] }; }) },
        { key: "note", label: "ملاحظة" }
      ],
      onSubmit: function (d) { l.name = d.name || l.name; l.place = d.place; l.status = d.status; l.note = d.note; save(); render(); toast("اتحفظ"); },
      onDelete: function () {
        S.personal.cafe.leads = S.personal.cafe.leads.filter(function (x) { return x.id !== l.id; });
        save(); render(); toast("اتحذف");
      }
    });
  };
  A["cafe-total"] = function () {
    openForm({
      title: "عدد الليدز", submit: "حفظ", values: { total: S.personal.cafe.total },
      fields: [{ key: "total", label: "إجمالي عدد الليدز", type: "number" }],
      onSubmit: function (d) { S.personal.cafe.total = parseInt(d.total || "0", 10) || 0; save(); render(); toast("اتحفظ"); }
    });
  };
  A["tr-cycle"] = function () {
    var tr = S.personal.translation;
    tr.status = tr.status === "active" ? "paused" : "active";
    save(); render(); toast(tr.status === "active" ? "شغالة" : "متوقفة");
  };

  A["note-add"] = function () {
    openForm({
      title: "ملاحظة", submit: "حفظ",
      fields: [{ key: "text", label: "الملاحظة", type: "textarea" }],
      onSubmit: function (d) {
        if (!d.text) return;
        S.notes.unshift({ id: uid("n"), text: d.text, at: new Date().toISOString() });
        save(); render(); toast("اتحفظت");
      }
    });
  };
  A["note-edit"] = function (b) {
    var n = S.notes.find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!n) return;
    openForm({
      title: "ملاحظة", submit: "حفظ", values: { text: n.text },
      fields: [{ key: "text", label: "الملاحظة", type: "textarea" }],
      onSubmit: function (d) { n.text = d.text; n.at = new Date().toISOString(); save(); render(); toast("اتحفظت"); },
      onDelete: function () {
        S.notes = S.notes.filter(function (x) { return x.id !== n.id; });
        save(); render(); toast("اتحذفت");
      }
    });
  };
  A["link-add"] = function () {
    openForm({
      title: "رابط", submit: "حفظ",
      fields: [{ key: "name", label: "الاسم" }, { key: "url", label: "اللينك", type: "url", ph: "https://" }],
      onSubmit: function (d) {
        if (!d.name || !d.url) return toast("اكتب الاسم واللينك");
        var url = d.url.indexOf("http") === 0 ? d.url : "https://" + d.url;
        S.personal.links.push({ id: uid("k"), name: d.name, url: url });
        save(); render(); toast("اتضاف");
      }
    });
  };

  /* ---------- tasks / quick ---------- */
  A["quick-open"] = function () { quickMenu(); };
  A["quick-task"] = function () {
    openForm({
      title: "مهمة للنهاردة", submit: "إضافة",
      fields: [{ key: "title", label: "المهمة" }],
      onSubmit: function (d) {
        if (!d.title) return;
        S.tasks.unshift({ id: uid("t"), title: d.title, done: false, at: new Date().toISOString() });
        save(); go("today"); toast("اتضافت للنهاردة");
      }
    });
  };
  A["quick-note"] = function () {
    openForm({
      title: "ملاحظة سريعة", submit: "حفظ",
      fields: [{ key: "text", label: "الملاحظة", type: "textarea" }],
      onSubmit: function (d) {
        if (!d.text) return;
        S.notes.unshift({ id: uid("n"), text: d.text, at: new Date().toISOString() });
        save(); render(); toast("اتحفظت");
      }
    });
  };
  A["quick-lead"] = function () { A["lead-add"](); };
  A["quick-mine"] = function () { A["mine-add"](); };
  A["task-toggle"] = function (b) {
    var t = S.tasks.find(function (x) { return x.id === b.getAttribute("data-id"); });
    if (!t) return;
    t.done = true;
    save(); render(); toast("خلصت");
  };

  /* ---------- talk to ياسمين ---------- */
  function talkText() {
    var out = ["ياسمين،"];
    if (!S) return "ياسمين، التطبيق لسه فاضي عندي.";

    if (ui.tab === "today") {
      var nx = nextExam();
      out.push(nx
        ? "أقرب امتحان: " + nx.exam.course + "، " + daysLabel(nx.days) + " (" + fmtShort(nx.exam.date) + ")"
        : "مفيش امتحان مسجل عندي.");
      var mine = openTasks().length;
      if (mine) out.push("عندي " + mine + " مهمة مفتوحة النهاردة.");
      var d0 = S.work.ours.drama;
      var act0 = (d0.episodes || []).find(function (x) { return x.status === "active"; });
      if (act0) out.push("الدراما: حلقة " + act0.n + " لسه شغالة من " + d0.total + ".");
    } else if (ui.tab === "inst") {
      var cur = activeTerm();
      var c = ui.openCourse ? findCourse(ui.openCourse) : null;
      if (c) {
        var sheets = (c.items || []).filter(function (i) { return i.kind === "sheet" || i.kind === "report"; });
        var done = sheets.filter(function (i) { return i.status === "submitted"; }).length;
        out.push("أنا في مادة " + c.ar + ".");
        if (c.examDate) out.push("امتحانها " + fmtDate(c.examDate) + (c.examTime ? " الساعة " + fmtTime(c.examTime) : "") + ".");
        if (sheets.length) out.push("الشيتات: " + done + " من " + sheets.length + " مرفوع، وفيه " + (c.items || []).length + " حاجة على المنصة.");
      } else {
        out.push("أنا في المعهد: " + cur.level.name + "، " + cur.term.name + "، وعندي " + (cur.term.courses || []).length + " مواد.");
        var nx2 = nextExam();
        if (nx2) out.push("أقرب امتحان: " + nx2.exam.course + "، " + daysLabel(nx2.days) + ".");
      }
    } else if (ui.tab === "courses") {
      var all = [], doneR = 0;
      (S.roadmap || []).forEach(function (st) {
        (st.tracks || []).forEach(function (t) {
          (t.resources || []).forEach(function (r) { all.push(r); if (r.done) doneR++; });
        });
      });
      out.push("أنا في خطة الريد تيم: خلصت " + doneR + " من " + all.length + " مصدر.");
      var act = (S.roadmap || []).find(function (st) { return st.status === "active"; });
      if (act) out.push("المرحلة الشغالة: " + act.title + ".");
    } else if (ui.tab === "work") {
      var d = S.work.ours.drama;
      var dn = (d.episodes || []).filter(function (x) { return x.status === "done"; }).length;
      out.push("شغلنا: " + d.title + "، سيزون " + d.season + "، " + dn + " من " + d.total + " حلقات خلصت.");
      var a = (d.episodes || []).find(function (x) { return x.status === "active"; });
      if (a) out.push("حلقة " + a.n + " لسه شغالة.");
      if ((S.work.mine || []).length) out.push("وعندي " + S.work.mine.length + " حاجة في شغلي أنا.");
    } else {
      var P = S.personal, g = (P.goals || [])[0];
      if (g) {
        var sd = (g.steps || []).filter(function (x) { return x.done; }).length;
        out.push("هدفي: " + g.title + "، خلصت " + sd + " من " + (g.steps || []).length + " خطوات.");
      }
      var cafe = P.cafe || {};
      var leads = cafe.leads || [];
      out.push("الكافيهات: " + (cafe.total || 0) + " ليد، اتواصلت مع " + leads.filter(function (l) { return l.status !== "notsent"; }).length + ".");
      if ((S.notes || []).length) out.push("عندي " + S.notes.length + " ملاحظة مسجلة.");
    }
    return out.slice(0, 4).join("\n");
  }

  function talkFallback(text) {
    openSheetHtml("كلمي ياسمين",
      '<div class="small muted" style="margin-bottom:10px">المشاركة مش متاحة هنا. الكلام جاهز تحت — انسخه وابعته.</div>' +
      '<textarea class="talk-out" readonly rows="6">' + esc(text) + "</textarea>" +
      '<div class="sheet-foot"><button class="btn primary grow" id="talk-copy">انسخ الكلام</button></div>');
    var ta = document.querySelector(".talk-out");
    if (ta) { try { ta.focus(); ta.select(); } catch (e) {} }
    var b = document.getElementById("talk-copy");
    if (b) b.addEventListener("click", function () {
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      toast(ok ? "اتنسخ" : "حدد الكلام وانسخه بنفسك");
    });
  }

  A["talk"] = function () {
    var text = talkText();
    if (navigator.share) {
      try {
        navigator.share({ text: text, title: "حاجاتي" }).then(function () {
          toast("اتفتحت قائمة المشاركة");
        }).catch(function (err) {
          if (err && err.name === "AbortError") { return; }
          talkFallback(text);
        });
        return;
      } catch (e) { /* fall through */ }
    }
    talkFallback(text);
  };

  /* ---------- settings ---------- */
  A["theme-toggle"] = function () {
    S.settings.theme = S.settings.theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", S.settings.theme);
    save(); render();
  };

  function backupPayload() {
    return JSON.stringify({ app: "hagaty", version: 2, exportedAt: new Date().toISOString(), data: S }, null, 2);
  }

  function downloadBackup(json, name) {
    var blob = new Blob([json], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }

  function markBackedUp(msg) {
    S.settings.lastBackup = new Date().toISOString();
    save(); render(); toast(msg);
  }

  function doExport() {
    var json, name, file = null;
    try {
      json = backupPayload();
      name = "hagaty-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      if (typeof File === "function") {
        try { file = new File([json], name, { type: "application/json" }); } catch (e) { file = null; }
      }
    } catch (e) { toast("مش قادر أعمل نسخة هنا"); return; }

    var canShareFiles = false;
    try {
      canShareFiles = !!(file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] }));
    } catch (e) { canShareFiles = false; }

    if (canShareFiles) {
      navigator.share({ files: [file], title: "نسخة احتياطية — حاجاتي" }).then(function () {
        markBackedUp("اتشيرت النسخة");
      }).catch(function (err) {
        if (err && err.name === "AbortError") { toast("اتلغت المشاركة"); return; }
        try { downloadBackup(json, name); markBackedUp("النسخة اتنزلت"); }
        catch (e) { toast("مش قادر أعمل نسخة هنا"); }
      });
      return;
    }
    try { downloadBackup(json, name); markBackedUp("النسخة اتنزلت"); }
    catch (e) { toast("مش قادر أعمل نسخة هنا"); }
  }

  A["export"] = function () { doExport(); };

  A["import"] = function () {
    var inp = $("#import-input");
    if (!inp) return;
    inp.value = "";
    inp.click();
  };

  function handleImportFile(f) {
    if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var obj = JSON.parse(String(fr.result));
        var data = obj && obj.data ? obj.data : obj;
        if (!data || !data.levels) throw new Error("bad");
        S = data;
        S.settings = S.settings || {};
        S.settings.lastBackup = new Date().toISOString();
        document.documentElement.setAttribute("data-theme", S.settings.theme || "light");
        save(); render();
        toast("البيانات اتستوردت");
      } catch (e) { toast("الملف مش نسخة صحيحة"); }
    };
    fr.readAsText(f);
  }

  A["reset"] = function () {
    confirmSheet({
      title: "امسح كل البيانات؟",
      text: "كل حاجة على الجهاز هتتشال والتطبيق يرجع فاضي. اعمل نسخة احتياطية الأول لو مش متأكد.",
      ok: "امسح",
      onOk: function () {
        try { localStorage.removeItem(KEY); } catch (e) {}
        S = null;
        document.documentElement.setAttribute("data-theme", "light");
        render(); toast("اتمسحت");
      }
    });
  };

  /* ---------- wiring ---------- */
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest ? ev.target.closest("[data-act]") : null;
    if (!b) return;
    var act = b.getAttribute("data-act");
    if (act === "close-sheet") { closeSheet(); return; }
    if (A[act]) {
      if (b.tagName !== "A" || act.indexOf("quick") === 0) ev.preventDefault();
      A[act](b);
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") closeSheet();
  });

  /* ---------- v10: لينكات يوتيوب كانت بتفتح قناة بدل فيديو ---------- */
  var YT_FIX = {
    y0a: ["Professor Messer — كورس Network+ كامل (87 فيديو)", "https://www.youtube.com/playlist?list=PLG49S3nxzAnl_tQe3kvnmeMid0mjF8Le8"],
    y0b: ["NetworkChuck — Linux for Hackers (كورس كامل)", "https://www.youtube.com/playlist?list=PLIhvC56v63IJIujb5cyE13oLuyORZpdkL"],
    y0c: ["Learn Linux TV — Linux Crash Course", "https://www.youtube.com/playlist?list=PLT98CRl2KxKHKd_tH3ssq0HPrThx2hESW"],
    y0d: ["David Bombal — كورس CCNA مجاني كامل", "https://www.youtube.com/playlist?list=PLhfrWIlLOoKPc2RecyiM_A9nf3fUU3e6g"],
    y1a: ["The Cyber Mentor — Ethical Hacking in 12 Hours (فيديو واحد)", "https://www.youtube.com/watch?v=fNzpcB7ODxQ"],
    y1b: ["HackerSploit — TryHackMe (غرف كاملة بشرح)", "https://www.youtube.com/playlist?list=PLBf0hzazHTGMaLYlIX25wdXboA6XwiZSw"],
    y1c: ["David Bombal + John Hammond — Ethical Hacking", "https://www.youtube.com/playlist?list=PLhfrWIlLOoKNP7fKz3plu1AtHeaNabD1G"],
    y2a: ["Rana Khalil — Web Security Academy: SQL Injection", "https://www.youtube.com/playlist?list=PLuyTk2_mYISLaZC4fVqDuW_hOk0dd5rlf"],
    y2b: ["InsiderPhD — New to bug hunting? Start Here", "https://www.youtube.com/playlist?list=PLbyncTkpno5FAC0DJYuJrEqHSMdudEffw"],
    y2c: ["STÖK — Bug bounty / webapp pentesting tutorials", "https://www.youtube.com/playlist?list=PLF7JR1a3dLONdkRYU_8-5OcgOzrWe2549"],
    y3a: ["IppSec — Hack The Box: Active Directory (قائمة كاملة)", "https://www.youtube.com/playlist?list=PLbK3lpDL_g6ChnJ9E8LB30dezPfuzgaBI"],
    y3b: ["The Cyber Mentor — كورسات كاملة (فيها AD)", "https://www.youtube.com/playlist?list=PLLKT__MCUeixqHJ1TRqrHsEd6_EdEvo47"],
    y3c: ["HackerSploit — Windows Post Exploitation", "https://www.youtube.com/playlist?list=PLBf0hzazHTGMoQ4B8dXy4kpPoo7ibemEm"],
    y4a: ["Cosmodium — Malware Development (30 فيديو)", "https://www.youtube.com/playlist?list=PL_dk67mLCSFHa5jDNvEuXuoafMHmTjn32"],
    y4b: ["IppSec — Unofficial CPTS Prep", "https://www.youtube.com/playlist?list=PLidcsTyj9JXItWpbRtTg6aDEj10_F17x5"],
    y4c: ["David Bombal — Podcasts (مقابلات وتقنيات)", "https://www.youtube.com/playlist?list=PLhfrWIlLOoKOc-810REgjuF6seqovJGR0"],
    y5a: ["NahamSec — Live Recon Sundays", "https://www.youtube.com/playlist?list=PLKAaMVNxvLmAkqBkzFaOxqs3L66z2n8LA"],
    y5b: ["John Hammond — Binary Exploitation", "https://www.youtube.com/playlist?list=PL1H1sBF1VAKVg451vJ-rx0y_ZuQMHPamH"],
    y5c: ["IppSec — @TJ_Null's OSCP Prep", "https://www.youtube.com/playlist?list=PLidcsTyj9JXK-fnabFLVEvHinQ14Jy5tf"]
  };
  function fixYoutubeLinks() {
    if (!S || !S.roadmap) return;
    var changed = false;
    S.roadmap.forEach(function (st) {
      (st.tracks || []).forEach(function (tr) {
        (tr.resources || []).forEach(function (r) {
          var fix = YT_FIX[r.id];
          if (!fix) return;
          if (r.url === fix[1]) return;
          if (!/youtube\.com\/(@|c\/|channel\/|results|user\/)/.test(r.url || "")) return;
          r.url = fix[1];
          r.name = fix[0];
          changed = true;
        });
      });
    });
    if (changed) save();
  }

  function init() {
    S = load();
    if (S && !S.settings) S.settings = { theme: "light" };
    fixYoutubeLinks();
    document.documentElement.setAttribute("data-theme", (S && S.settings && S.settings.theme) || "light");
    var inp = $("#import-input");
    if (inp) inp.addEventListener("change", function () { handleImportFile(inp.files && inp.files[0]); });
    renderTopDate();
    render();
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  }

  init();
})();
