(function () {
  "use strict";

  function el(tag, text, cls) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }

  // ---------- 白天、黑夜切换 ----------
  // 三态循环：自动（跟随系统）→ 白天 → 黑夜。选择存在 localStorage 的 frm-theme 里，所有页面共用。
  (function () {
    var btn = document.querySelector(".theme-toggle");
    if (!btn) return;
    var root = document.documentElement, KEY = "frm-theme";
    var NAMES = { auto: "自动", light: "白天", dark: "黑夜" };
    var NEXT = { auto: "light", light: "dark", dark: "auto" };
    function saved() {
      try {
        var t = localStorage.getItem(KEY);
        return t === "light" || t === "dark" ? t : "auto";
      } catch (e) { return "auto"; }
    }
    var mode = saved();
    function apply(m) {
      mode = m;
      if (m === "auto") root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", m);
      btn.setAttribute("data-mode", m);
      btn.querySelector(".lbl").textContent = NAMES[m];
      var tip = "配色：" + NAMES[m] + (m === "auto" ? "（跟随系统）" : "") + "，点击切换到" + NAMES[NEXT[m]];
      btn.title = tip;
      btn.setAttribute("aria-label", tip);
    }
    apply(mode);
    btn.addEventListener("click", function () {
      var m = NEXT[mode];
      try {
        if (m === "auto") localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, m);
      } catch (e) { /* 存不了就只对当前页面生效 */ }
      apply(m);
    });
    // 在另一个标签页里切换时同步
    window.addEventListener("storage", function (e) { if (e.key === KEY) apply(saved()); });
    // 打印一律用白天配色
    window.addEventListener("beforeprint", function () { root.setAttribute("data-theme", "light"); });
    window.addEventListener("afterprint", function () { apply(mode); });
  })();

  // ---------- 本页目录和回到顶部 ----------
  // 从正文的二、三级标题生成。宽屏固定在右侧并高亮当前小节；窄屏放在标题下，默认收起。
  // 答案折叠区（details）里的标题不收录，免得提前看到答案。
  function initPageToc() {
    var article = document.querySelector("main.content article");
    if (!article) return;
    var heads = Array.prototype.filter.call(article.querySelectorAll("h2[id], h3[id]"), function (h) {
      return !h.closest("details") && !h.closest(".page-toc");
    });

    // 回到顶部：页面够长才有
    if (document.documentElement.scrollHeight > window.innerHeight * 2.5) {
      var top = el("button", "↑ 顶部", "to-top");
      top.type = "button";
      top.title = "回到页面顶部";
      top.hidden = true;
      top.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
      document.body.append(top);
      window.addEventListener("scroll", function () { top.hidden = window.scrollY < 800; }, { passive: true });
    }
    if (heads.length < 3) return;

    var nav = el("nav", null, "page-toc");
    nav.setAttribute("aria-label", "本页目录");
    var box = el("details");
    box.append(el("summary", "本页目录（" + heads.length + " 节）"));
    var list = el("ol");
    var links = heads.map(function (h) {
      var li = el("li", null, h.tagName === "H3" ? "toc-h3" : "toc-h2");
      var a = el("a");
      a.href = "#" + h.id;
      // 复制标题里的节点（保留公式），去掉其中的锚点和 id
      Array.prototype.forEach.call(h.childNodes, function (n) { a.append(n.cloneNode(true)); });
      Array.prototype.forEach.call(a.querySelectorAll("[id]"), function (n) { n.removeAttribute("id"); });
      li.append(a);
      list.append(li);
      return a;
    });
    box.append(list);
    nav.append(box);
    var h1 = article.querySelector("h1");
    if (h1) h1.after(nav); else article.prepend(nav);

    var wide = window.matchMedia("(min-width: 1360px)");
    function layout() {
      document.body.classList.toggle("has-toc", wide.matches);
      if (wide.matches) box.open = true;
    }
    layout();
    if (wide.addEventListener) wide.addEventListener("change", layout);
    else if (wide.addListener) wide.addListener(layout);

    // 当前小节高亮：取最后一个已经滚过页面顶部 100 像素线的标题
    var current = -1, pending = false;
    function spy() {
      pending = false;
      var i = -1;
      for (var k = 0; k < heads.length; k++) {
        if (heads[k].getBoundingClientRect().top <= 100) i = k; else break;
      }
      if (i === current) return;
      if (current >= 0) links[current].classList.remove("active");
      current = i;
      if (i < 0) return;
      links[i].classList.add("active");
      if (wide.matches) {
        var r = links[i].getBoundingClientRect(), b = nav.getBoundingClientRect();
        if (r.top < b.top + 40 || r.bottom > b.bottom - 40) {
          nav.scrollTop += r.top - b.top - nav.clientHeight / 3;
        }
      }
    }
    window.addEventListener("scroll", function () {
      if (!pending) { pending = true; window.requestAnimationFrame(spy); }
    }, { passive: true });
    spy();
  }

  // ---------- 窄屏目录开关 ----------
  var toggle = document.querySelector(".nav-toggle");
  var sidebar = document.querySelector(".sidebar");
  if (toggle && sidebar) {
    toggle.addEventListener("click", function () {
      var open = sidebar.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    var current = sidebar.querySelector("a.current");
    if (current && current.scrollIntoView) current.scrollIntoView({ block: "center" });
  }

  // ---------- 首页：倒计时和本周任务 ----------
  function parseDate(s) {
    var p = s.split("-");
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function initDashboard() {
    var box = document.getElementById("dashboard");
    var dataNode = document.getElementById("plan-data");
    if (!box || !dataNode) return;
    var data = JSON.parse(dataNode.textContent);
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var exam = parseDate(data.exam);
    var days = Math.round((exam - today) / 86400000);

    var line = el("p");
    if (days > 0) {
      line.append("距考试（" + data.exam + "）还有 ");
      line.append(el("strong", String(days)));
      line.append(" 天。");
    } else {
      line.textContent = "考试日（" + data.exam + "）已到。";
    }
    box.append(line);

    var week = null;
    data.weeks.forEach(function (w) {
      if (today >= parseDate(w.start) && today <= parseDate(w.end)) week = w;
    });
    var upcoming = false;
    if (!week && data.weeks.length && today < parseDate(data.weeks[0].start)) {
      week = data.weeks[0];
      upcoming = true;
    }
    if (!week) return;

    box.append(el("h2", (upcoming ? "即将开始：" : "本周：") + week.id + "　" + week.range + (week.title ? "　" + week.title : "")));
    var list = el("ul");
    week.tasks.forEach(function (t) {
      var li = el("li", null, t.done ? "done" : "");
      if (t.href) {
        var a = el("a", t.text);
        a.href = t.href;
        li.append(a);
      } else {
        li.append(t.text);
      }
      if (t.done) li.append("（已完成）");
      list.append(li);
    });
    box.append(list);
  }

  // ---------- 练习题：点击作答 ----------
  function initQuiz() {
    var quiz = document.querySelector("section.quiz");
    if (!quiz) return;

    var answers = {};
    document.querySelectorAll("details.answers > p").forEach(function (p) {
      var s = p.firstElementChild;
      if (!s || s.tagName !== "STRONG") return;
      var m = s.textContent.trim().match(/^(\d+)\.\s*([A-D])。$/);
      if (m) answers[m[1]] = { letter: m[2], node: p };
    });

    var questions = [];
    var cur = null;
    Array.prototype.forEach.call(quiz.children, function (node) {
      if (node.tagName === "P") {
        var s = node.firstElementChild;
        var m = s && s.tagName === "STRONG" && node.firstChild === s &&
          s.textContent.trim().match(/^(\d+)\.$/);
        if (m) {
          cur = { n: m[1], list: null };
          questions.push(cur);
        }
      } else if (node.tagName === "UL" && cur && !cur.list) {
        cur.list = node;
      }
    });
    questions = questions.filter(function (q) { return q.list && answers[q.n]; });
    if (!questions.length) return;

    var key = "frm-quiz:" + document.body.dataset.page;
    var state = {};
    try { state = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (e) { state = {}; }
    function save() {
      try { localStorage.setItem(key, JSON.stringify(state)); } catch (e) { /* 无法保存时只在本次有效 */ }
    }

    var bar = el("div", null, "quiz-bar");
    var score = el("span", null, "quiz-score");
    var hint = el("span", "点击选项作答，答后显示解析。记录只保存在本机浏览器中。", "quiz-hint");
    var reset = el("button", "重做本章");
    reset.type = "button";
    bar.append(score, hint, reset);
    var heading = quiz.querySelector("h2");
    if (heading) heading.after(bar); else quiz.prepend(bar);

    function updateScore() {
      var done = 0, right = 0;
      questions.forEach(function (q) {
        if (state[q.n]) {
          done += 1;
          if (state[q.n] === answers[q.n].letter) right += 1;
        }
      });
      var text = "已答 " + done + "/" + questions.length + "，答对 " + right;
      if (done === questions.length) text += "，正确率 " + Math.round((right / done) * 100) + "%";
      score.textContent = text;
    }

    function letterOf(li) { return li.dataset.letter; }

    function show(q) {
      var picked = state[q.n];
      var correct = answers[q.n].letter;
      q.list.classList.add("answered");
      Array.prototype.forEach.call(q.list.children, function (li) {
        li.removeAttribute("tabindex");
        li.setAttribute("aria-disabled", "true");
        if (letterOf(li) === correct) li.classList.add("correct");
        else if (letterOf(li) === picked) li.classList.add("wrong");
      });
      var box = el("div", null, "explain");
      box.append(answers[q.n].node.cloneNode(true));
      q.list.after(box);
      q.explain = box;
    }

    function clear(q) {
      q.list.classList.remove("answered");
      Array.prototype.forEach.call(q.list.children, function (li) {
        li.classList.remove("correct", "wrong");
        li.setAttribute("tabindex", "0");
        li.removeAttribute("aria-disabled");
      });
      if (q.explain) { q.explain.remove(); q.explain = null; }
    }

    questions.forEach(function (q) {
      q.list.classList.add("options");
      Array.prototype.forEach.call(q.list.children, function (li) {
        li.dataset.letter = li.textContent.trim().charAt(0);
        li.setAttribute("role", "button");
        li.setAttribute("tabindex", "0");
        function choose() {
          if (state[q.n]) return;
          state[q.n] = letterOf(li);
          save();
          show(q);
          updateScore();
        }
        li.addEventListener("click", choose);
        li.addEventListener("keydown", function (e) {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); }
        });
      });
      if (state[q.n]) show(q);
    });

    reset.addEventListener("click", function () {
      state = {};
      save();
      questions.forEach(clear);
      updateScore();
    });

    updateScore();
  }

  // ---------- 全站搜索 ----------
  function initSearch() {
    var main = document.querySelector("main.content");
    if (!main) return;
    var MAX = 60;
    var box = el("div", null, "search");
    var input = el("input");
    input.type = "search";
    input.placeholder = "搜索讲义、公式和题目，多个关键词用空格分开";
    input.setAttribute("aria-label", "全站搜索");
    var panel = el("div", null, "search-results");
    panel.hidden = true;
    box.append(input, panel);
    main.insertBefore(box, main.firstChild);

    var index = null, loading = false, timer = null;

    function load(done) {
      if (index) { done(); return; }
      if (loading) return;
      loading = true;
      var s = document.createElement("script");
      s.src = "assets/search-index.js";
      s.onload = function () {
        index = window.SEARCH_INDEX || [];
        index.forEach(function (pg) {
          pg.tl = pg.t.toLowerCase();
          pg.s.forEach(function (sec) { sec[3] = (sec[1] + " " + sec[2]).toLowerCase(); });
        });
        done();
      };
      s.onerror = function () {
        loading = false;
        panel.hidden = false;
        panel.textContent = "搜索索引加载失败，请重新运行 tools/build_site.py。";
      };
      document.head.append(s);
    }

    // 在 text 里把各关键词标亮，截取第一个命中位置前后的一段
    function snippet(text, terms) {
      var lower = text.toLowerCase(), first = -1;
      terms.forEach(function (t) {
        var i = lower.indexOf(t);
        if (i >= 0 && (first < 0 || i < first)) first = i;
      });
      var start = Math.max(0, (first < 0 ? 0 : first) - 30);
      var end = Math.min(text.length, start + 130);
      var piece = text.slice(start, end), pl = piece.toLowerCase();
      var p = el("p", null, "search-snippet");
      if (start > 0) p.append("……");
      var pos = 0;
      while (pos < piece.length) {
        var best = -1, len = 0;
        terms.forEach(function (t) {
          var i = pl.indexOf(t, pos);
          if (i >= 0 && (best < 0 || i < best)) { best = i; len = t.length; }
        });
        if (best < 0) { p.append(piece.slice(pos)); break; }
        p.append(piece.slice(pos, best));
        p.append(el("mark", piece.slice(best, best + len)));
        pos = best + len;
      }
      if (end < text.length) p.append("……");
      return p;
    }

    function run() {
      var terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      main.classList.toggle("searching", terms.length > 0);
      panel.hidden = terms.length === 0;
      panel.textContent = "";
      if (!terms.length) return;

      var hits = [];
      index.forEach(function (pg) {
        pg.s.forEach(function (sec) {
          var hay = sec[3], headLower = sec[1].toLowerCase(), score = 0;
          for (var i = 0; i < terms.length; i++) {
            var t = terms[i];
            if (headLower.indexOf(t) >= 0) score += 5;
            else if (hay.indexOf(t) >= 0) score += 1;
            else if (pg.tl.indexOf(t) >= 0) score += 3;
            else return;
          }
          hits.push({ pg: pg, sec: sec, score: score });
        });
      });
      hits.sort(function (a, b) { return b.score - a.score; });

      var note = hits.length === 0 ? "没有找到。换个说法，或者减少关键词试试。"
        : "找到 " + hits.length + " 处" + (hits.length > MAX ? "，显示前 " + MAX + " 处" : "") + "。";
      panel.append(el("p", note, "search-count"));
      hits.slice(0, MAX).forEach(function (h) {
        var item = el("div", null, "search-hit");
        var a = el("a", h.pg.t + (h.sec[1] ? "　›　" + h.sec[1] : ""));
        a.href = h.pg.p + (h.sec[0] ? "#" + encodeURIComponent(h.sec[0]) : "");
        a.addEventListener("click", function () {
          // 命中的就是当前页时，浏览器只会滚动，需要自己收起结果
          input.value = "";
          run();
        });
        item.append(a, snippet(h.sec[2] || h.sec[1], terms));
        panel.append(item);
      });
    }

    input.addEventListener("focus", function () { load(function () { if (input.value) run(); }); });
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { load(run); }, 150);
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { input.value = ""; if (index) run(); }
    });

    // 网址带 ?q=关键词 时直接搜索，方便收藏或分享某次搜索
    var preset = /[?&]q=([^&]*)/.exec(location.search);
    if (preset) {
      try { input.value = decodeURIComponent(preset[1].replace(/\+/g, " ")); } catch (e) { /* 忽略写坏的参数 */ }
      if (input.value) load(run);
    }
  }

  // ---------- 公式速查：自测模式（遮住公式，回忆后点击翻开） ----------
  function initSelfTest() {
    var page = document.body.dataset.page || "";
    var article = document.querySelector("article");
    var h1 = article && article.querySelector("h1");
    if (page.indexOf("sheet-") !== 0 || !h1) return;
    var rows = Array.prototype.slice.call(article.querySelectorAll("tbody tr"));
    if (!rows.length) return;

    var bar = el("div", null, "quiz-bar selftest-bar");
    var hint = el("span", null, "quiz-hint");
    var again = el("button", "全部重新遮住");
    var toggle = el("button", "");
    again.type = toggle.type = "button";
    bar.append(hint, toggle, again);
    h1.after(bar);

    var on = location.hash === "#selftest";  // 收藏带 #selftest 的网址可直接进入自测
    function cover(row, covered) {
      row.classList.toggle("covered", covered);
      row.setAttribute("aria-expanded", covered ? "false" : "true");
    }
    function render() {
      article.classList.toggle("selftest", on);
      toggle.textContent = on ? "退出自测" : "开始自测";
      again.hidden = !on;
      hint.textContent = on
        ? "每行只留第一列。先回忆被遮住的内容，再点击该行核对。"
        : "自测模式：遮住公式，只留名称，逐条回忆后翻开核对。";
      rows.forEach(function (row) {
        cover(row, on);
        if (on) { row.tabIndex = 0; } else { row.removeAttribute("tabindex"); row.removeAttribute("aria-expanded"); }
      });
    }
    rows.forEach(function (row) {
      function flip() { if (on) cover(row, !row.classList.contains("covered")); }
      row.addEventListener("click", flip);
      row.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); }
      });
    });
    toggle.addEventListener("click", function () { on = !on; render(); });
    again.addEventListener("click", function () { rows.forEach(function (row) { cover(row, true); }); });
    render();
  }

  // ---------- 示意图：悬停或用方向键读数 ----------
  function initFigures() {
    var NS = "http://www.w3.org/2000/svg";
    document.querySelectorAll("figure.fig svg[data-plot]").forEach(function (svg) {
      var fig = svg.parentNode;
      var p = svg.dataset.plot.split(",").map(Number);   // 左、右、上、下的像素坐标，x 的起止值
      var xm = svg.dataset.x.split("|"), ym = svg.dataset.y.split("|");
      var vbw = svg.viewBox.baseVal.width;
      var series = Array.prototype.slice.call(svg.querySelectorAll("path[data-v]")).map(function (node) {
        return { node: node, name: node.dataset.name, v: node.dataset.v.split(",") };
      });
      if (!series.length) return;
      var n = series[0].v.length, idx = -1;

      var hair = document.createElementNS(NS, "line");
      hair.setAttribute("class", "fg-hair");
      hair.setAttribute("y1", p[2]);
      hair.setAttribute("y2", p[3]);
      hair.style.display = "none";
      svg.appendChild(hair);
      var tip = el("div", null, "fig-tip");
      tip.hidden = true;
      fig.appendChild(tip);

      function show(i) {
        idx = Math.max(0, Math.min(n - 1, i));
        var px = p[0] + (p[1] - p[0]) * idx / (n - 1);
        var xv = p[4] + (p[5] - p[4]) * idx / (n - 1);
        hair.setAttribute("x1", px);
        hair.setAttribute("x2", px);
        hair.style.display = "";
        tip.textContent = "";
        tip.append(el("div", xm[0] + " " + xv.toFixed(+xm[1]) + xm[2], "fig-tip-x"));
        series.forEach(function (s) {
          if (s.v[idx] === "") return;
          var row = el("div", null, "fig-tip-row");
          var key = el("span", null, "fig-tip-key");
          key.style.background = getComputedStyle(s.node).stroke;
          row.append(key, el("strong", s.v[idx] + ym[1]), el("span", s.name));
          tip.append(row);
        });
        tip.hidden = false;
        var left = px / vbw * svg.getBoundingClientRect().width;
        if (px > (p[0] + p[1]) / 2) {
          tip.style.left = "";
          tip.style.right = (fig.clientWidth - left + 10) + "px";
        } else {
          tip.style.right = "";
          tip.style.left = (left + 10) + "px";
        }
      }
      function hide() {
        idx = -1;
        hair.style.display = "none";
        tip.hidden = true;
      }

      svg.addEventListener("pointermove", function (e) {
        var r = svg.getBoundingClientRect();
        var vx = (e.clientX - r.left) / r.width * vbw;
        if (vx < p[0] - 12 || vx > p[1] + 12) { hide(); return; }
        show(Math.round((vx - p[0]) / (p[1] - p[0]) * (n - 1)));
      });
      svg.addEventListener("pointerleave", hide);
      svg.tabIndex = 0;
      svg.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          show(idx < 0 ? Math.round(n / 2) : idx + (e.key === "ArrowRight" ? 1 : -1));
        } else if (e.key === "Escape") {
          hide();
        }
      });
      svg.addEventListener("blur", hide);
    });
  }

  // 章节引用跳转后，目标小节闪一下浅色底；再点同一个链接也会重新闪
  function initXrefFlash() {
    function flash() {
      if (!location.hash) return;
      var id;
      try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
      var t = document.getElementById(id);
      if (!t) return;
      t.classList.remove("xref-flash");
      void t.offsetWidth;
      t.classList.add("xref-flash");
    }
    window.addEventListener("hashchange", flash);
    document.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("a.xref") : null;
      if (a && a.hash && a.hash === location.hash && a.pathname === location.pathname) {
        setTimeout(flash, 0);
      }
    });
    flash();
  }

  // 太长的行内公式在所在行内横向滚动，避免把窄屏页面撑宽
  function initWideMath() {
    var blocks = "p, li, td, th, dd, blockquote";
    function check() {
      var list = document.querySelectorAll("article math[display='inline'], article math:not([display])");
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.classList.contains("math-scroll")) continue;
        var b = m.closest(blocks);
        if (!b || !m.getClientRects().length) continue;
        var cs = getComputedStyle(b);
        var br = b.getBoundingClientRect();
        var right = br.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
        var left = br.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
        var r = m.getBoundingClientRect();
        if (r.right > right + 1 || r.left < left - 1 || r.width > br.width) m.classList.add("math-scroll");
      }
    }
    check();
    window.addEventListener("resize", check);
    document.addEventListener("toggle", check, true);
  }

  initWideMath();
  initXrefFlash();
  initFigures();
  initSearch();
  initDashboard();
  initQuiz();
  initSelfTest();
  initPageToc();
})();
