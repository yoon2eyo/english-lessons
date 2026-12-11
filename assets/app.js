// 레슨 페이지 렌더러. 데이터는 lessons/data.js (tools/lesson.py build 가 생성).
(function () {
  "use strict";
  var LESSONS = window.LESSONS || [], SCHEMAS = window.SCHEMAS || {};
  var INTERVALS = [1, 3, 7, 14, 30, 60]; // tools/lesson.py 와 같게 유지
  var app = document.getElementById("app");
  var page = document.body.dataset.page, pageId = document.body.dataset.id;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  // 설명 글: 영어 조각은 강조, 문장마다 줄바꿈, "- " 로 시작하는 줄은 목록
  var LAT = /([A-Za-z](?:[A-Za-z0-9'’ ,()+?!\-]*[A-Za-z0-9)?!'’])?)/;
  function rich(s) {
    return String(s).split(LAT).map(function (p, i) { return i % 2 ? '<span class="lat">' + esc(p) + "</span>" : esc(p); }).join("");
  }
  function lines(s) {
    var parts = String(s).split(/\n|(?<=[.!?])\s+(?=[^a-z\s])/).filter(function (x) { return x.trim(); });
    return parts.map(function (x) { return '<span class="ln">' + rich(x.trim()) + "</span>"; }).join("");
  }
  function para(list, cls) {
    var h = "", bullets = [];
    function flush() { if (bullets.length) { h += '<ul class="pts">' + bullets.join("") + "</ul>"; bullets = []; } }
    (Array.isArray(list) ? list : [list]).forEach(function (p) {
      if (/^- /.test(p)) bullets.push("<li>" + rich(p.slice(2)) + "</li>");
      else { flush(); h += '<p class="' + (cls || "txt") + '">' + lines(p) + "</p>"; }
    });
    flush();
    return h;
  }
  function dayNum(ymd) { var p = ymd.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; }
  function todayYmd() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  // ---- 소리 ----
  var voice = null;
  function pickVoice() {
    var vs = speechSynthesis.getVoices().filter(function (v) { return /^en[-_]US/i.test(v.lang); });
    voice = vs.find(function (v) { return /natural|online/i.test(v.name); }) || vs[0] || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, rate) {
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = rate; if (voice) u.voice = voice;
    speechSynthesis.speak(u);
  }
  function spk(text) {
    var t = esc(text);
    return '<button class="spk" data-say="' + t + '" title="듣기">🔊</button><button class="spk slow" data-say="' + t + '" data-rate="0.65" title="천천히">🐢</button>';
  }

  // ---- 그림 ----
  function scene(sc, cap) {
    if (typeof sc === "string") return '<div class="scene">' + sc + (cap ? '<span class="cap">' + esc(cap) + "</span>" : "") + "</div>";
    var bg = sc.bg || "linear-gradient(135deg,#fdf6e3,#fde68a)";
    return '<div class="scene emoji" style="background:' + esc(bg) + '"><span class="em">' + sc.emoji.map(esc).join(" ") + "</span>" +
      (sc.caption ? '<span class="cap">' + esc(sc.caption) + "</span>" : "") + "</div>";
  }
  function schema(name) { return SCHEMAS[name] ? SCHEMAS[name].svg : ""; }

  // ---- 조각 ----
  function orderRow(label, toks) {
    var names = { S: "주어", V: "동사", O: "목적어", X: "" };
    return '<div class="row"><span class="lab">' + esc(label) + "</span>" + toks.map(function (t, i) {
      return (i ? '<span class="arr">›</span>' : "") + '<span class="tok ' + t[1] + '">' + (names[t[1]] ? "<small>" + names[t[1]] + "</small>" : "") + esc(t[0]) + "</span>";
    }).join("") + "</div>";
  }
  function thinking(th) {
    var h = '<div class="card thinking"><h3>' + esc(th.title) + "</h3>" + para(th.body);
    if (th.ko_order && th.en_order) {
      h += '<div class="order">' + orderRow("한국어 생각", th.ko_order) + orderRow("영어 생각", th.en_order) + "</div>" +
        '<div class="legend"><b class="S">주어</b> · <b class="V">동사</b> · <b class="O">목적어</b> — 영어는 "누가 + 어쩐다"를 먼저 정하고 나머지를 뒤에 붙인다</div>';
    }
    if (th.svg) h += '<div class="custom-svg">' + th.svg + "</div>";
    return h + "</div>";
  }
  function exprCard(it, i) {
    var h = '<article class="card expr">' + scene(it.scene) + '<div class="body">' +
      '<div class="idx">표현 ' + (i + 1) + " · L" + it.level + "</div>" +
      '<div class="sit">🎬 ' + esc(it.situation) + "</div>" +
      '<div class="en">' + esc(it.en) + " " + spk(it.en) + "</div>" +
      (it.pattern ? '<span class="pattern">' + esc(it.pattern) + "</span>" : "") +
      '<div class="ko veil hid ko-text">' + esc(it.ko) + "</div>" +
      (it.nuance ? '<div class="nuance"><span class="ic">💡</span><div>' + lines(it.nuance) + "</div></div>" : "");
    if (it.trap) h += '<div class="trap"><span class="wrong">❌ ' + esc(it.trap.wrong) + "</span>" + lines(it.trap.why) + "</div>";
    if (it.examples.length) h += '<ul class="ex">' + it.examples.map(function (e) { return "<li>" + esc(e) + " " + spk(e) + "</li>"; }).join("") + "</ul>";
    if (it.note) h += '<div class="note">' + lines(it.note) + "</div>";
    if (it.words.length) h += '<div class="chips">' + it.words.map(function (w) {
      return '<span class="chip">' + (w.schema ? schema(w.schema) : "") + "<span><b>" + esc(w.w) + "</b> " + esc(w.m) + "</span></span>";
    }).join("") + "</div>";
    h += '<div class="src">출처: ' + (it.source.url ? '<a href="' + esc(it.source.url) + '" target="_blank">' + esc(it.source.label) + " ▶</a>" : esc(it.source.label)) + "</div>";
    return h + "</div></article>";
  }
  function wordCard(w) {
    return '<div class="card word">' + (w.svg || schema(w.schema)) + '<div><div class="w">' + esc(w.w) + "</div>" +
      '<div class="core">' + lines(w.core) + "</div>" +
      (w.examples && w.examples.length ? "<ul>" + w.examples.map(function (e) { return "<li>" + esc(e) + " " + spk(e) + "</li>"; }).join("") + "</ul>" : "") +
      "</div></div>";
  }
  function recallCard(it, from) {
    return '<div class="card rc">' + scene(it.scene) + '<div class="b"><div class="q">🎬 ' + esc(it.situation) + "</div>" +
      '<div class="a veil hid">' + esc(it.en) + "</div>" + '<div>' + spk(it.en) + "</div>" +
      (from ? '<div class="from">' + esc(from) + "</div>" : "") + "</div></div>";
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function dueLessons(baseYmd) {
    var b = dayNum(baseYmd);
    return LESSONS.filter(function (L) { return INTERVALS.indexOf(b - dayNum(L.date)) >= 0; });
  }
  function reviewCards(baseYmd) {
    var cards = [];
    dueLessons(baseYmd).forEach(function (L) {
      L.items.forEach(function (it) { cards.push(recallCard(it, L.date + " · " + L.title)); });
    });
    return cards.length ? '<div class="grid recall">' + shuffle(cards).join("") + "</div>"
      : '<p class="empty">오늘 복습할 지난 레슨이 없어요. (1·3·7·14·30·60일 전 레슨이 복습 대상)</p>';
  }
  function toolbar() {
    return '<div class="toolbar"><button id="t-ko">한국어 뜻 모두 보기</button><button id="t-all">정답 모두 보기</button></div>';
  }

  // ---- 페이지 ----
  function renderLesson(L) {
    var idx = LESSONS.indexOf(L), n = 0;
    var h = '<div class="top"><a href="index.html">← 레슨 모음</a>' + toolbar() + "</div>" +
      '<div class="lead">' + esc(L.date) + " · 레슨 " + (idx + 1) + "</div><h1>" + esc(L.title) + '</h1>' + para(L.intro, "lead");
    var due = dueLessons(L.date);
    if (due.length) h += '<h2><span class="num">' + (++n) + "</span>먼저 복습: 장면 보고 영어로 말하기</h2>" +
      '<p class="lead">그림과 상황만 보고 소리 내어 말해 본 다음 눌러서 확인하세요. 한국어로 옮기지 말고 장면에서 바로.</p>' + reviewCards(L.date);
    h += '<h2><span class="num">' + (++n) + "</span>영어식 사고 포인트</h2>" + thinking(L.thinking);
    h += '<h2><span class="num">' + (++n) + "</span>오늘의 표현</h2>" +
      '<p class="lead">그림 → 상황 → 영어 순서로 보세요. 한국어 뜻은 가려 두었어요. 🔊로 듣고 따라 말하기 3번.</p>' +
      '<div class="grid">' + L.items.map(exprCard).join("") + "</div>";
    if (L.words && L.words.length) h += '<h2><span class="num">' + (++n) + "</span>핵심 단어: 그림으로 잡는 뜻</h2>" +
      '<p class="lead">단어를 한국어 뜻 하나로 외우지 말고, 그림 하나로 기억하세요. 그 그림이 여러 표현으로 뻗어 나가요.</p>' +
      '<div class="grid words">' + L.words.map(wordCard).join("") + "</div>";
    h += '<h2><span class="num">' + (++n) + "</span>인출 연습: 장면만 보고 말하기</h2>" +
      '<p class="lead">순서를 섞었어요. 3초 안에 입으로 말해 보고, 막히면 눌러서 확인 → 다시 말하기.</p>' +
      '<div class="grid recall">' + shuffle(L.items.map(function (it) { return recallCard(it); })).join("") + "</div>";
    if (L.mission || L.gemini) {
      h += '<h2><span class="num">' + (++n) + '</span>오늘의 말하기 미션</h2>';
      if (L.mission) h += '<div class="card mission">' + para(L.mission) + "</div>";
      if (L.gemini) h += '<div class="card gem"><div class="gem-head"><div><b>🎙️ 이 레슨 맞춤 Gemini 프롬프트</b>' +
        '<ol><li>복사 버튼을 누른다</li><li>Gemini 새 채팅에 붙여 넣고 전송</li><li>같은 채팅에서 <b>Live</b> 시작 → 약 15분 → "wrap up"</li><li>끝나면 채팅 공유 링크를 Claude에게 붙여 넣기</li></ol></div>' +
        '<button class="copy" id="copy-gem">📋 프롬프트 복사</button></div>' +
        '<p class="gem-note">오늘 표현이 필요한 쪽으로 Gemini가 대화를 이끌고, 한국어로 말하면 바로 영어 표현을 주고 따라 말하게 해요. 지난 레슨 복습 표현도 대화 속에 섞여 나와요.</p>' +
        '<details><summary>프롬프트 전문 보기</summary><pre id="gem-text">' + esc(L.gemini) + "</pre></details></div>";
    }
    var prev = LESSONS[idx - 1], next = LESSONS[idx + 1];
    h += '<div class="nav"><span>' + (prev ? '<a href="' + prev.id + '.html">← ' + esc(prev.title) + "</a>" : "") + "</span><span>" +
      (next ? '<a href="' + next.id + '.html">' + esc(next.title) + " →</a>" : "") + "</span></div>";
    app.innerHTML = h;
  }
  function renderIndex() {
    var today = todayYmd(), dueIds = dueLessons(today).map(function (L) { return L.id; });
    var total = LESSONS.reduce(function (s, L) { return s + L.items.length; }, 0);
    var h = '<div class="top"><span>영어식 사고 레슨</span>' + toolbar() + "</div><h1>레슨 모음</h1>" +
      '<p class="lead">레슨 ' + LESSONS.length + "개 · 표현 " + total + "개 · 오늘 " + esc(today) + "</p>" +
      '<h2><span class="num">1</span>오늘의 복습</h2>' +
      '<p class="lead">1·3·7·14·30·60일 전에 배운 레슨이 돌아왔어요. 장면만 보고 영어로 말한 뒤 눌러서 확인하세요.</p>' + reviewCards(today) +
      '<h2><span class="num">2</span>모든 레슨</h2><div class="grid list">' + LESSONS.slice().reverse().map(function (L) {
        return '<a class="card lcard" href="' + L.id + '.html"><div class="d">' + esc(L.date) + (dueIds.indexOf(L.id) >= 0 ? '<span class="due">복습</span>' : "") +
          '</div><div class="t">' + esc(L.title) + '</div><div class="p">' + L.items.map(function (it) { return esc(it.en); }).join(" · ") + "</div></a>";
      }).join("") + "</div>";
    app.innerHTML = h;
  }

  // ---- 동작 ----
  function copyText(text, btn) {
    function done() { var o = btn.textContent; btn.textContent = "✅ 복사됨"; setTimeout(function () { btn.textContent = o; }, 1800); }
    function legacy() { var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); done(); }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, legacy); else legacy();
  }
  document.addEventListener("click", function (ev) {
    if (ev.target.id === "copy-gem") { var L0 = LESSONS.find(function (x) { return x.id === pageId; }); copyText(L0.gemini, ev.target); return; }
    var b = ev.target.closest("[data-say]");
    if (b) { speak(b.dataset.say, +(b.dataset.rate || 0.95)); return; }
    var v = ev.target.closest(".veil");
    if (v) { v.classList.toggle("hid"); return; }
    if (ev.target.id === "t-ko" || ev.target.id === "t-all") {
      var on = !ev.target.classList.contains("on");
      ev.target.classList.toggle("on", on);
      var sel = ev.target.id === "t-ko" ? ".ko-text" : ".veil";
      document.querySelectorAll(sel).forEach(function (el) { el.classList.toggle("hid", !on); });
    }
  });

  if (page === "index") renderIndex();
  else {
    var L = LESSONS.find(function (x) { return x.id === pageId; });
    if (L) renderLesson(L); else app.innerHTML = '<p>레슨을 찾을 수 없어요: ' + esc(pageId) + ' · <a href="index.html">레슨 모음</a></p>';
  }
})();
