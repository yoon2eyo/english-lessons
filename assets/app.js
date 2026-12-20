// 레슨 페이지 렌더러.
// 레슨 데이터는 레슨마다 YYYY-MM/<id>.js, 레슨 목록은 manifest.js (lessons/manifest.py 가 html 을 훑어 생성),
// 복습 일정은 chunks.js (tools/srs.py 가 생성). index.html 은 고정 파일이고 목록은 manifest.js 에서 읽는다.
// 자료실 화면(library.html)은 library.js (tools/lesson.py build 가 생성)를 읽는다.
(function () {
  "use strict";
  var LESSONS = window.LESSONS = window.LESSONS || {}, MANIFEST = window.MANIFEST || [], CHUNKS = window.CHUNKS || [];
  var REVIEW_PACKS = window.REVIEW_PACKS || [], META_CHUNKS = window.META_CHUNKS || [];
  var app = document.getElementById("app");
  var page = document.body.dataset.page, pageId = document.body.dataset.id, base = document.body.dataset.base || "";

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
  function todayYmd() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  // ---- 소리 ----
  var voice = null;
  function pickVoice() {
    var vs = speechSynthesis.getVoices().filter(function (v) { return /^en[-_]US/i.test(v.lang); });
    voice = vs.find(function (v) { return /natural|online/i.test(v.name); }) || vs[0] || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, rate, ended) {
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = rate; if (voice) u.voice = voice;
    u.onend = u.onerror = ended;
    speechSynthesis.speak(u);
  }
  // 소리 버튼 하나: 처음엔 보통 속도, 같은 문장을 재생 중이나 끝난 직후(4초 안)에 다시 누르면 천천히, 또 누르면 보통 속도
  var said = { text: "", slow: false, end: 0 };
  var storyPlay = null;
  function stopStoryPlay() {
    var had = !!storyPlay;
    if (storyPlay) storyPlay.cancelled = true;
    storyPlay = null;
    if (had && "speechSynthesis" in window) speechSynthesis.cancel();
    document.querySelectorAll(".st-para.playing").forEach(function (el) { el.classList.remove("playing"); });
    document.querySelectorAll(".st-play.playing").forEach(function (b) {
      b.classList.remove("playing");
      b.textContent = "▶ 전체 듣기";
    });
  }
  function playStory(st, cardEl, btn) {
    if (!("speechSynthesis" in window)) return;
    if (storyPlay && storyPlay.id === st.id) { stopStoryPlay(); return; }
    stopStoryPlay();
    speechSynthesis.cancel();
    var queue = [];
    (st.paragraphs || []).forEach(function (p, pi) {
      var parts = String(p.en || "").match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [p.en];
      parts.forEach(function (part) {
        var t = part.trim();
        if (t) queue.push({ paraIdx: pi, text: t });
      });
    });
    if (!queue.length) return;
    var run = storyPlay = { id: st.id, cancelled: false };
    var paraEls = cardEl ? cardEl.querySelectorAll(".st-para") : [];
    btn.classList.add("playing");
    btn.textContent = "⏹ 멈춤";
    function step(idx) {
      if (storyPlay !== run || run.cancelled) return;
      if (idx >= queue.length) { stopStoryPlay(); return; }
      var item = queue[idx];
      paraEls.forEach(function (el, i) { el.classList.toggle("playing", i === item.paraIdx); });
      speak(item.text, 0.95, function () {
        if (storyPlay !== run || run.cancelled) return;
        step(idx + 1);
      });
    }
    step(0);
  }
  function sayToggle(b) {
    if (!("speechSynthesis" in window)) return;
    stopStoryPlay();
    var text = b.dataset.say, again = said.text === text && (speechSynthesis.speaking || Date.now() - said.end < 4000);
    var me = said = { text: text, slow: again && !said.slow, end: Infinity };
    document.querySelectorAll(".spk.slowly").forEach(function (x) { x.classList.remove("slowly"); });
    b.classList.toggle("slowly", me.slow);
    speak(text, me.slow ? 0.65 : 0.95, function () { if (said === me) { me.end = Date.now(); b.classList.remove("slowly"); } });
  }
  var SPK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>' +
    '<path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  // 문장 + 끝에 소리 버튼. 마지막 단어와 버튼을 붙여 두어 버튼만 다음 줄로 떨어지지 않는다
  function sayLine(text) {
    var s = String(text), i = s.lastIndexOf(" ") + 1;
    return esc(s.slice(0, i)) + '<span class="nw">' + esc(s.slice(i)) +
      '<button class="spk" data-say="' + esc(s) + '" aria-label="듣기 (다시 누르면 천천히)">' + SPK_ICON + "</button></span>";
  }

  // ---- 그림 ----
  function scene(sc, cap) {
    if (typeof sc === "string") return '<div class="scene">' + sc + (cap ? '<span class="cap">' + esc(cap) + "</span>" : "") + "</div>";
    var bg = sc.bg || "linear-gradient(135deg,#fdf6e3,#fde68a)";
    return '<div class="scene emoji" style="background:' + esc(bg) + '"><span class="em">' + sc.emoji.map(esc).join(" ") + "</span>" +
      (sc.caption ? '<span class="cap">' + esc(sc.caption) + "</span>" : "") + "</div>";
  }
  function schema(name) { var S = window.SCHEMAS || {}; return S[name] ? S[name].svg : ""; }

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
  // 뉘앙스 · 함정 · 예문: 레슨 표현 카드와 자료실 화면이 같이 쓴다
  function explain(it) {
    var h = it.nuance ? '<div class="nuance"><span class="ic">💡</span><div>' + lines(it.nuance) + "</div></div>" : "";
    if (it.trap) h += '<div class="trap"><span class="wrong">❌ ' + esc(it.trap.wrong) + "</span>" + lines(it.trap.why) + "</div>";
    if (it.examples.length) h += '<ul class="ex">' + it.examples.map(function (e) { return "<li>" + sayLine(e) + "</li>"; }).join("") + "</ul>";
    return h;
  }
  function exprCard(it, i) {
    var h = '<article class="card expr">' + scene(it.scene) + '<div class="body">' +
      '<div class="idx">표현 ' + (i + 1) + " · L" + it.level + "</div>" +
      '<div class="sit">🎬 ' + esc(it.situation) + "</div>" +
      '<div class="en">' + sayLine(it.en) + "</div>" +
      (it.pattern ? '<span class="pattern">' + esc(it.pattern) + "</span>" : "") +
      '<div class="ko veil hid ko-text">' + esc(it.ko) + "</div>" + explain(it);
    if (it.note) h += '<div class="note">' + lines(it.note) + "</div>";
    if (it.words.length) h += '<div class="chips">' + it.words.map(function (w) {
      return '<span class="chip">' + (w.schema ? schema(w.schema) : "") + "<span><b>" + esc(w.w) + "</b> " + esc(w.m) + "</span></span>";
    }).join("") + "</div>";
    if (it.watch) h += watchLink(it.watch.url, it.watch.label);
    return h + askButton(it.en) + "</div></article>";
  }
  function wordCard(w) {
    return '<div class="card word">' + (w.svg || schema(w.schema)) + '<div><div class="w">' + esc(w.w) + "</div>" +
      '<div class="core">' + lines(w.core) + "</div>" +
      (w.examples && w.examples.length ? "<ul>" + w.examples.map(function (e) { return "<li>" + sayLine(e) + "</li>"; }).join("") + "</ul>" : "") +
      "</div></div>";
  }
  // 그 표현을 실제로 말하는 영상 장면. 복습 카드에서는 정답(.veil)을 열어야 보인다(css)
  function watchLink(url, label) {
    return '<div class="watch"><a href="' + esc(url) + '" target="_blank" rel="noopener">▶ 영상에서 보기</a>' + (label ? '<small title="' + esc(label) + '">' + esc(label) + "</small>" : "") + "</div>";
  }
  // 이 표현을 Gemini 에게 물어보기: 질문 글을 복사하고 Gemini 를 연다(휴대폰에서는 Gemini 앱이 열린다). 입력창에 붙여 넣으면 된다.
  // Gemini 앱은 주소에 담긴 질문을 읽지 않아서, 글을 넘기는 길은 복사나 공유 창뿐이다
  function askButton(en) { return '<div class="ask"><button data-ask="' + esc(en) + '">💬 Gemini에게 물어보기</button><small>질문 글이 복사돼요. Gemini 입력창에 붙여 넣으세요.</small></div>'; }
  // 지침은 영어로(Gemini 가 더 정확히 따른다), 설명은 한국어로 받는다.
  // 흐름은 방법론(research/reports)의 순서: 그림으로 이해(짧게) -> 내 삶의 문장 -> 서로 다른 상황 2개에서 말하기 + 바로 교정.
  // 상황을 4개로 늘리거나 끝에 다시 묻는 단계를 두면 단순 반복처럼 느껴진다(학습자 사용 후기, 2026-12-11)
  function askPrompt(en) {
    return 'I am a Korean learner of English. Help me make the expression "' + en + '" come out of my mouth directly, without translating from Korean. ' +
      "Write explanations in Korean. Keep every example sentence and every situation cue in English. Go one step at a time and wait for my answer before moving on.\n\n" +
      "Formatting: plain text only. Never use asterisks, underscores, slashes, or any Markdown symbols for emphasis, because they show up as raw characters on my phone. Put every English sentence on its own line, starting with the mark \u25b6 and nothing else around it. Start each step with one emoji and a short Korean title. Keep paragraphs to 1-2 lines with a blank line between parts.\n\n" +
      "Step 1 - Picture (keep it short). Pick the key word or sentence frame of this expression. In 2-3 Korean sentences, describe the core mental picture a native speaker has for it. Mention the word origin only if it makes the picture clearer. Show one image or short video that lets me see that picture. Then show the sentence frame with a blank and 3 everyday variations of it.\n\n" +
      "Step 2 - My life. Ask me in Korean for one real moment from my own work or day when I could have said this. Turn my moment into one natural English sentence that uses the expression, and have me say it out loud and send it back.\n\n" +
      "Step 3 - Use it twice. Have 2 short, natural back-and-forth exchanges with me in English, one at a time, with no Korean and without showing the answer. NEVER ask \"How do you say...?\", describe a quiz prompt, or use stiff paraphrases (e.g., avoid \"make an effort to\"). Instead, ask me a casual, real-life question using simple everyday words that invites me to answer with the expression. Make the two clearly different (one from work, one from everyday life) so that each needs a different variation of the frame, not the same sentence again. I answer with a full sentence that starts with the subject and verb. After each answer, reply with the line \u25b6 More natural: ... and a one-line reason in Korean. If I answer in Korean or get stuck, do not ask me to try again: give me the sentence right away. After the second one, finish with one line: the sentence frame and when to use it.";
  }
  function askGemini(btn) { openGemini(askPrompt(btn.getAttribute("data-ask")), btn); }
  function openGemini(text, btn) {
    // 페이지를 떠나기 전에 복사가 끝나야 하므로, 바로 끝나는 방식으로 먼저 복사한다(시험 페이지에서 휴대폰으로 확인한 순서)
    var ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).catch(function () {});
    btn.textContent = "✅ 복사됨. Gemini 를 엽니다";
    location.href = "https://gemini.google.com/app";
  }
  // 소리 버튼은 정답 안에 있어서, 정답을 열기 전에는 영상 링크처럼 숨는다(css)
  function recallCard(it, from, watch) {
    return '<div class="card rc' + (it.scene ? "" : " txt") + '">' + (it.scene ? scene(it.scene) : "") + '<div class="b"><div class="q">🎬 ' + esc(it.situation) + "</div>" +
      '<div class="a veil hid">' + sayLine(it.en) + "</div>" + (watch ? watchLink(watch) : "") +
      (from ? '<div class="from">' + esc(from) + "</div>" : "") + "</div></div>";
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // 복습 = 표현 은행에서 복습일이 된 표현(대화에서 얻은 표현 + 레슨 표현). 레슨 표현(ref)은 그 레슨의 장면 그림을 쓴다
  var byRef = {};
  MANIFEST.forEach(function (m) { m.refs.forEach(function (r) { byRef[r] = m; }); });
  function dueChunks(ymd) { return CHUNKS.filter(function (c) { return c.next <= ymd; }); }
  // 장면 그림은 그 레슨의 데이터 파일에 있으므로, 필요한 레슨만 그때 불러온다
  function loadLessons(ids, done) {
    var left = ids.filter(function (id, i) { return !LESSONS[id] && ids.indexOf(id) === i; }), n = left.length;
    if (!n) return done();
    left.forEach(function (id) {
      var m = MANIFEST.find(function (x) { return x.id === id; }), sc = document.createElement("script");
      sc.src = base + m.path.replace(/\.html$/, ".js");
      sc.onload = sc.onerror = function () { if (!--n) done(); };
      document.head.appendChild(sc);
    });
  }
  function resolveChunk(c) {
    var m = c.ref && byRef[c.ref], L = m && LESSONS[m.id];
    var it = L && L.items.find(function (x) { return x.ref === c.ref; });
    return { scene: it && it.scene, situation: c.situation, en: c.en, from: m ? m.date + " · " + m.title : "대화에서 얻은 표현", watch: c.watch };
  }
  function reviewCards(chunks) {
    var cards = chunks.map(function (c) {
      var r = resolveChunk(c);
      return recallCard({ scene: r.scene, situation: r.situation, en: r.en }, r.from, r.watch);
    });
    return cards.length ? '<div class="grid recall">' + shuffle(cards).join("") + "</div>"
      : '<p class="empty">오늘 복습할 표현이 없어요.' + nextReview() + "</p>";
  }
  // 다음 복습일과 그날 복습할 표현 수 (chunks.js 에는 쉬는 표현이 이미 빠져 있다)
  function nextReview() {
    var today = todayYmd(), later = CHUNKS.map(function (c) { return c.next; }).filter(function (d) { return d && d > today; }).sort();
    if (!later.length) return "";
    var d = later[0], days = Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
    var when = days === 1 ? "내일" : days === 2 ? "모레" : days + "일 뒤";
    return '<br><b class="next">다음 복습: ' + when + "(" + d.slice(5) + ") " + later.filter(function (x) { return x === d; }).length + "개</b>";
  }
  function fillReview(chunks) {
    var box = document.getElementById("review");
    if (!box) return syncToolbar();
    loadLessons(chunks.filter(function (c) { return c.ref && byRef[c.ref]; }).map(function (c) { return byRef[c.ref].id; }),
      function () { box.innerHTML = reviewCards(chunks); syncToolbar(); });
  }
  function toolbar() {
    return '<div class="toolbar"><button id="t-ko">한국어 뜻 모두 보기</button><button id="t-all">정답 모두 보기</button></div>';
  }
  // 가릴 것이 없는 화면에서는 버튼을 숨긴다
  function syncToolbar() {
    var ko = document.getElementById("t-ko"), all = document.getElementById("t-all");
    if (ko) ko.hidden = !app.querySelector(".ko-text");
    if (all) all.hidden = !app.querySelector(".veil");
  }

  // ---- 페이지 ----
  function renderLesson(L) {
    var idx = MANIFEST.findIndex(function (m) { return m.id === L.id; }), n = 0;
    // 섹션 제목. data-short 는 위쪽 고정 막대의 바로가기 이름
    function sec(key, short, title) { return '<h2 id="s-' + key + '" data-short="' + short + '"><span class="num">' + (++n) + "</span>" + title + "</h2>"; }
    var h = '<nav class="bar"><a href="' + base + 'index.html#lessons">← 레슨 모음</a><span class="jump"></span></nav><div class="top">' + toolbar() + "</div>" +
      '<div class="lead">' + esc(L.date) + (idx >= 0 ? " · 레슨 " + (idx + 1) : "") + "</div><h1>" + esc(L.title) + '</h1>' + para(L.intro, "lead");
    var own = L.items.map(function (it) { return it.ref; });
    var due = dueChunks(todayYmd()).filter(function (c) { return own.indexOf(c.ref) < 0; });
    if (due.length) h += sec("review", "복습", "먼저 복습: 장면 보고 영어로 말하기") +
      '<p class="lead">표현 은행에서 오늘 복습할 차례가 된 표현이에요. 그림과 상황만 보고 소리 내어 말해 본 다음 눌러서 확인하세요. 한국어로 옮기지 말고 장면에서 바로.</p>' + '<div id="review"></div>';
    h += sec("think", "사고", "영어식 사고 포인트") + thinking(L.thinking);
    h += sec("expr", "표현", "오늘의 표현") +
      '<p class="lead">그림 → 상황 → 영어 순서로 보세요. 한국어 뜻은 가려 두었어요. 🔊로 듣고 따라 말하기 3번. 같은 버튼을 한 번 더 누르면 천천히 들려요.</p>' +
      '<div class="grid">' + L.items.map(exprCard).join("") + "</div>";
    if (L.words && L.words.length) h += sec("words", "단어", "핵심 단어: 그림으로 잡는 뜻") +
      '<p class="lead">단어를 한국어 뜻 하나로 외우지 말고, 그림 하나로 기억하세요. 그 그림이 여러 표현으로 뻗어 나가요.</p>' +
      '<div class="grid words">' + L.words.map(wordCard).join("") + "</div>";
    h += sec("recall", "인출", "인출 연습: 장면만 보고 말하기") +
      '<p class="lead">순서를 섞었어요. 3초 안에 입으로 말해 보고, 막히면 눌러서 확인 → 다시 말하기.</p>' +
      '<div class="grid recall">' + shuffle(L.items.map(function (it) { return recallCard(it); })).join("") + "</div>";
    if (L.mission || L.gemini) {
      h += sec("mission", "미션", "오늘의 말하기 미션");
      if (L.mission) h += '<div class="card mission">' + para(L.mission) + "</div>";
      if (L.gemini) h += '<div class="card gem"><div class="gem-head"><div><b>🎙️ 이 레슨 맞춤 Gemini 프롬프트</b>' +
        '<ol><li>아래 버튼을 누르면 지침이 복사되고 Gemini 가 열린다</li><li>새 채팅 입력창에 붙여 넣고 전송</li><li>같은 채팅에서 <b>Live</b> 시작: 지난 이야기 다시 말하기 → 복습 표현 빠르게 말하기 → 오늘 이야기 → 다시 말하기 → 교정</li><li>끝나면 채팅 공유 링크를 Claude에게 붙여 넣기</li></ol></div>' +
        '<button class="copy" id="ask-gem">💬 Gemini에게 물어보기</button></div>' +
        '<p class="gem-note">오늘 표현이 필요한 쪽으로 Gemini가 대화를 이끌고, 한국어로 말하면 바로 영어 표현을 주고 따라 말하게 해요. 복습할 차례가 된 표현은 대화 초반에 Gemini가 실제 대화하듯 자연스럽게 질문하면 그 표현으로 답해 보는 식으로 나와요. 끝에 따로 정리는 없어요.</p>' +
        '<details><summary>프롬프트 전문 보기</summary><pre id="gem-text">' + esc(L.gemini) + "</pre></details></div>";
    }
    var prev = idx > 0 && MANIFEST[idx - 1], next = idx >= 0 && MANIFEST[idx + 1];
    h += '<div class="nav"><span>' + (prev ? '<a href="' + base + prev.path + '">← ' + esc(prev.title) + "</a>" : "") + "</span><span>" +
      (next ? '<a href="' + base + next.path + '">' + esc(next.title) + " →</a>" : "") + "</span></div>";
    app.innerHTML = h;
    app.querySelector(".bar .jump").innerHTML = Array.prototype.map.call(app.querySelectorAll("h2[data-short]"), function (s) {
      return '<a href="#' + s.id + '">' + esc(s.dataset.short) + "</a>";
    }).join("");
    fillReview(due);
  }
  function monthLabel(ym) { return ym.slice(0, 4) + "년 " + (+ym.slice(5)) + "월"; }
  function todayLabel(ymd) {
    var d = new Date(ymd + "T00:00:00"), w = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
    return (+ymd.slice(5, 7)) + "월 " + (+ymd.slice(8, 10)) + "일 (" + w + ")";
  }
  function renderErrorsList(errors) {
    if (!errors || !errors.length) return '<div class="card empty-card">아직 기록된 교정 패턴이 없어요.</div>';
    return '<div class="card log-card"><div class="err-list">' +
      errors.map(function (e) {
        return '<div class="err-item"><div class="err-head"><b>' + esc(e.pattern) + '</b>' +
          '<span class="err-cnt">' + e.count + "회" + (e.correct ? " · 맞게 씀 " + e.correct + "회" : "") + "</span></div>" +
          (e.better ? '<div class="corr-pair"><span class="bad">❌ ' + esc(e.wrong) + '</span>' +
            '<span class="good">✅ ' + sayLine(e.better) + "</span></div>" : '<div class="err-ex">' + esc(e.wrong) + "</div>") +
          "</div>";
      }).join("") + "</div></div>";
  }
  function renderDaysList(days) {
    if (!days || !days.length) return '<div class="card empty-card">아직 학습 기록이 없어요.</div>';
    return days.map(function (day, di) {
      var expCnt = day.sessions.reduce(function (s, x) { return s + x.expressions.length; }, 0);
      var corCnt = day.sessions.reduce(function (s, x) { return s + x.corrections.length; }, 0);
      var meta = ["세션 " + day.sessions.length + "회"];
      if (expCnt) meta.push("표현 " + expCnt + "개");
      if (corCnt) meta.push("교정 " + corCnt + "개");
      return '<details class="day-log"' + (di === 0 ? " open" : "") + "><summary>" + esc(day.date) +
        '<span class="cnt">' + esc(meta.join(" · ")) + "</span></summary>" +
        '<div class="day-body">' + day.sessions.map(function (s) {
          var sh = '<div class="card sess-card">';
          if (day.sessions.length > 1) sh += '<div class="sess-title">' + esc(s.title) + "</div>";
          if (s.story.length) sh += '<div class="log-blk"><b>오늘 이야기</b><ul>' + s.story.map(function (x) { return "<li>" + rich(x) + "</li>"; }).join("") + "</ul></div>";
          if (s.corrections.length) sh += '<div class="log-blk"><b>교정하면 좋은 표현</b><div class="corr-list">' +
            s.corrections.map(function (c) {
              if (c.better) {
                return '<div class="corr-item"><div class="corr-pair"><span class="bad">❌ ' + esc(c.wrong) + '</span>' +
                  '<span class="good">✅ ' + sayLine(c.better) + "</span></div>" +
                  (c.note ? '<div class="corr-note">' + rich(c.note) + "</div>" : "") + "</div>";
              }
              return '<div class="corr-item">' + rich(c.raw) + "</div>";
            }).join("") + "</div></div>";
          if (s.expressions.length) sh += '<div class="log-blk"><b>새로 얻은 표현</b><div class="log-exprs">' +
            s.expressions.map(function (e) {
              return '<div class="log-expr"><span class="le-en">' + sayLine(e.en) + '</span><span class="le-sit">' + esc(e.situation) + "</span></div>";
            }).join("") + "</div></div>";
          if (s.notes.length) sh += '<div class="log-blk"><b>관찰 · 부족했던 점</b><ul>' + s.notes.map(function (x) { return "<li>" + rich(x) + "</li>"; }).join("") + "</ul></div>";
          return sh + "</div>";
        }).join("") + "</div></details>";
    }).join("");
  }

  // ---- 메인 탭 뷰 (오늘 · 레슨 · 마이스토리 · 기록 · 자료실) ----
  var TAB_ICONS = {
    today: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    lessons: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    story: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>',
    log: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    library: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>'
  };
  var libLoading = false, libWaiters = [];
  function ensureLibrary(cb) {
    if (window.LIBRARY) return cb(window.LIBRARY);
    libWaiters.push(cb);
    if (libLoading) return;
    libLoading = true;
    var sc = document.createElement("script");
    sc.src = base + "library.js?t=" + Date.now();
    sc.onload = function () {
      libLoading = false;
      var rows = window.LIBRARY || [], q = libWaiters.splice(0);
      q.forEach(function (fn) { fn(rows, true); });
    };
    sc.onerror = function () {
      libLoading = false;
      var q = libWaiters.splice(0);
      q.forEach(function (fn) { fn(null, false); });
    };
    document.head.appendChild(sc);
  }
  function parseIndexHash() {
    var raw = location.hash.slice(1);
    if (raw.indexOf("library:") === 0) return { tab: "library", topic: raw.slice(8), storyTopic: "all" };
    if (raw.indexOf("story:") === 0) {
      var st = "all";
      try { st = decodeURIComponent(raw.slice(6)) || "all"; } catch (e) { st = raw.slice(6) || "all"; }
      return { tab: "story", topic: "", storyTopic: st };
    }
    if (raw === "today" || raw === "lessons" || raw === "story" || raw === "log" || raw === "library") {
      return { tab: raw, topic: "", storyTopic: "all" };
    }
    return { tab: "today", topic: "", storyTopic: "all" };
  }
  function renderIndex() {
    var today = todayYmd(), due = dueChunks(today), months = [], by = {};
    MANIFEST.slice().reverse().forEach(function (m) { if (!by[m.month]) { by[m.month] = []; months.push(m.month); } by[m.month].push(m); });
    var total = MANIFEST.reduce(function (s, m) { return s + m.items.length; }, 0);
    var init = parseIndexHash();
    var state = { tab: init.tab, libTopic: init.topic, storyTopic: init.storyTopic || "all", logSub: "errors", deckMode: REVIEW_PACKS.length ? "packs" : "deck", deckIdx: 0, deckItems: null };
    document.body.classList.add("has-tabs");

    function tabBtn(id, label, badge) {
      return '<button type="button" class="tab-btn' + (state.tab === id ? " on" : "") + '" data-tab="' + id + '">' +
        '<span class="tab-ic">' + TAB_ICONS[id] + (badge ? '<span class="tab-badge">' + badge + "</span>" : "") + "</span>" +
        '<span class="tab-lb">' + label + "</span></button>";
    }
    app.innerHTML = '<div id="tab-view"></div><nav class="tabbar" aria-label="메뉴">' +
      tabBtn("today", "오늘", due.length > 0 ? due.length : "") +
      tabBtn("lessons", "레슨") +
      tabBtn("story", "마이스토리") +
      tabBtn("log", "기록") +
      tabBtn("library", "자료실") +
      "</nav>";
    var view = document.getElementById("tab-view");

    function drawPacksBody(box) {
      var list = REVIEW_PACKS.map(function (p) {
        var dueIn = (p.items || []).filter(function (x) { return x.next <= today; });
        return { p: p, dueIn: dueIn, dueCnt: dueIn.length, tot: (p.items || []).length };
      });
      var dueList = list.filter(function (x) { return x.dueCnt > 0; });
      var shown = dueList.length ? dueList : list;
      if (!shown.length) {
        box.innerHTML = '<div class="card empty-card">오늘 복습할 스토리 묶음이 없어요.' + nextReview() + "</div>";
        return;
      }
      box.innerHTML = '<div class="pack-list">' + shown.map(function (x) {
        var p = x.p;
        var badge = x.dueCnt ? '<span class="due">복습 ' + x.dueCnt + " / " + x.tot + "</span>" : '<span class="pill-ok">완료</span>';
        var itemsHtml = (p.items || []).map(function (it) {
          var isDue = it.next <= today;
          return '<li class="pack-it' + (isDue ? " is-due" : "") + '"><div class="pi-en">' + sayLine(it.en) + "</div>" +
            '<div class="pi-sit">' + (isDue ? '<span class="pi-dot">복습</span> ' : "") + esc(it.situation) + "</div>" +
            (it.watch ? watchLink(it.watch) : "") + "</li>";
        }).join("");
        return '<article class="card pack-card">' +
          '<div class="pack-head"><div><span class="st-topic">' + esc(p.emoji || "📖") + " " + esc(p.topic) + "</span>" +
          "<h3>" + esc(p.title) + "</h3></div>" + badge + "</div>" +
          '<div class="pack-skel"><p>' + esc(p.skeleton) + "</p>" +
          '<div class="pack-skel-foot"><button type="button" class="mini-btn pack-spk" data-say="' + esc(p.skeleton) + '">▶ 뼈대 듣기</button>' +
          "<span>뼈대만 보고 소리 내어 먼저 말해 보세요</span></div></div>" +
          '<div class="pack-ans veil hid" role="button" tabindex="0">' +
          (p.model_en ? '<div class="pack-model"><div class="pm-lbl">모범 스토리</div><p>' + sayLine(p.model_en) + "</p></div>" : "") +
          '<ul class="pack-items">' + itemsHtml + "</ul></div></article>";
      }).join("") + "</div>";
    }

    function metaSheetHtml() {
      if (!META_CHUNKS.length) return "";
      return '<details class="card meta-sheet"><summary>💬 대화 중 자주 쓰는 말 (치트시트 · ' + META_CHUNKS.length + ')</summary>' +
        '<ul class="meta-list">' + META_CHUNKS.map(function (m) {
          return '<li><div class="pi-en">' + sayLine(m.en) + '</div><div class="pi-sit">' + esc(m.situation) + "</div></li>";
        }).join("") + "</ul></details>";
    }

    function drawDeckBody(box) {
      if (state.deckMode === "packs") return drawPacksBody(box);
      var items = state.deckItems || [];
      if (!items.length) {
        box.innerHTML = '<div class="card empty-card">오늘 복습할 표현이 없어요.' + nextReview() + "</div>";
        return;
      }
      if (state.deckMode === "list") {
        box.innerHTML = '<div class="list-bar"><button type="button" id="t-all">정답 모두 보기</button></div>' +
          '<div class="grid recall">' + items.map(function (r) { return recallCard({ scene: r.scene, situation: r.situation, en: r.en }, r.from, r.watch); }).join("") + "</div>";
        return;
      }
      var i = Math.max(0, Math.min(state.deckIdx, items.length - 1));
      state.deckIdx = i;
      var r = items[i], pct = Math.round(((i + 1) / items.length) * 100), isLast = i === items.length - 1;
      box.innerHTML = '<div class="deck-meta"><span><b>' + (i + 1) + "</b> / " + items.length + '</span>' +
        '<button type="button" class="mini-btn" id="deck-shuffle">다시 섞기 ↻</button></div>' +
        '<div class="prog"><span style="width:' + pct + '%"></span></div>' +
        '<article class="card deck-card' + (r.scene ? "" : " txt") + '">' +
        (r.scene ? scene(r.scene) : "") +
        '<div class="b">' +
        (r.from ? '<div class="from">' + esc(r.from) + "</div>" : "") +
        '<div class="q">🎬 ' + esc(r.situation) + "</div>" +
        '<div class="a veil hid" role="button" tabindex="0">' + sayLine(r.en) + "</div>" +
        (r.watch ? watchLink(r.watch) : "") +
        "</div></article>" +
        '<div class="deck-nav">' +
        '<button type="button" class="nav-btn" id="deck-prev"' + (i === 0 ? " disabled" : "") + ">← 이전</button>" +
        '<button type="button" class="nav-btn primary" id="deck-next">' + (isLast ? "처음부터 ↻" : "다음 →") + "</button>" +
        "</div>";
      var cardEl = box.querySelector(".deck-card"), sx = 0, sy = 0;
      cardEl.addEventListener("touchstart", function (ev) {
        if (ev.touches.length !== 1) return;
        sx = ev.touches[0].clientX; sy = ev.touches[0].clientY;
      }, { passive: true });
      cardEl.addEventListener("touchend", function (ev) {
        if (!ev.changedTouches.length) return;
        var dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        if (dx < 0) { state.deckIdx = isLast ? 0 : i + 1; drawDeckBody(box); }
        else if (i > 0) { state.deckIdx = i - 1; drawDeckBody(box); }
      }, { passive: true });
    }

    function renderToday() {
      var banner = window.WEEKLY_PROMPT
        ? '<section class="card daily-banner"><div class="db-text"><b>🎙️ 일상 대화</b><span>지금 상황이나 오늘 있었던 일을 영어로 말해 보세요</span></div>' +
          '<button type="button" class="copy db-btn" id="weekly-gem">대화 시작</button></section>'
        : "";
      var revHead = '<div class="sec-head"><div><h2>오늘의 복습</h2>' +
        (due.length ? '<span class="sec-sub">' + (state.deckMode === "packs" ? "뼈대만 보고 한 번에 말한 뒤 탭해 확인하세요" : "장면을 보고 소리 내어 말한 뒤 탭해 확인하세요") + "</span>" : "") + "</div></div>" +
        (due.length ? '<div class="seg seg3" role="tablist">' +
          (REVIEW_PACKS.length ? '<button type="button" class="' + (state.deckMode === "packs" ? "on" : "") + '" data-deckmode="packs">스토리 묶음</button>' : "") +
          '<button type="button" class="' + (state.deckMode === "deck" ? "on" : "") + '" data-deckmode="deck">낱장 카드</button>' +
          '<button type="button" class="' + (state.deckMode === "list" ? "on" : "") + '" data-deckmode="list">전체 보기</button>' +
          "</div>" : "");
      view.innerHTML = '<header class="page-head"><div><span class="kicker">' + esc(todayLabel(today)) + '</span><h1>오늘의 학습</h1></div>' +
        (due.length ? '<span class="pill-cnt">복습 ' + due.length + "개</span>" : "") + "</header>" +
        banner + revHead + '<div id="deck-box"><div class="card empty-card">복습 카드를 불러오는 중...</div></div>' + metaSheetHtml();
      var box = document.getElementById("deck-box");
      if (state.deckMode === "packs") return drawPacksBody(box);
      if (state.deckItems) return drawDeckBody(box);
      loadLessons(due.filter(function (c) { return c.ref && byRef[c.ref]; }).map(function (c) { return byRef[c.ref].id; }), function () {
        state.deckItems = shuffle(due.map(resolveChunk));
        drawDeckBody(box);
      });
    }

    function renderLessons() {
      view.innerHTML = '<header class="page-head"><div><span class="kicker">영어식 사고 레슨</span><h1>레슨 모음</h1></div>' +
        '<span class="pill-cnt">레슨 ' + MANIFEST.length + " · 표현 " + total + "</span></header>" +
        (months.length ? "" : '<div class="card empty-card">아직 레슨이 없어요.</div>') +
        months.map(function (ym, i) {
          return '<details class="month"' + (i ? "" : " open") + "><summary>" + monthLabel(ym) + '<span class="cnt">레슨 ' + by[ym].length + '개</span></summary><div class="grid list">' +
            by[ym].map(function (m) {
              var k = due.filter(function (c) { return c.ref && byRef[c.ref] === m; }).length;
              return '<a class="card lcard" href="' + esc(m.path) + '"><div class="d">' + esc(m.date) + (k ? '<span class="due">복습 ' + k + "</span>" : "") +
                '</div><div class="t">' + esc(m.title) + '</div><div class="p">' + m.items.map(esc).join(" · ") + "</div></a>";
            }).join("") + "</div></details>";
        }).join("");
    }

    function storyVisual(st) {
      var v = st.visual || {};
      var dateChip = st.updated ? '<span class="st-date">' + esc(st.updated.slice(5).replace("-", "/")) + " 다듬어짐</span>" : "";
      if (v.svg) return '<div class="st-hero svg" style="background:' + esc(v.bg || "linear-gradient(135deg,#eef2ff,#f5f2ff)") + '">' + v.svg + dateChip + "</div>";
      var ems = (v.emojis && v.emojis.length ? v.emojis : [st.emoji || "📖"]);
      return '<div class="st-hero" style="background:' + esc(v.bg || "linear-gradient(135deg,#fff3bf,#ffd8a8)") + '">' +
        '<div class="st-emojis">' + ems.map(function (e, i) { return '<span class="em' + (i === 0 ? " main" : "") + '">' + esc(e) + "</span>"; }).join("") + "</div>" +
        dateChip + "</div>";
    }

    function renderStory() {
      var stories = window.STORIES || [];
      var topics = [], seenTopic = {};
      stories.forEach(function (st) {
        if (!seenTopic[st.topic]) {
          seenTopic[st.topic] = true;
          topics.push({ topic: st.topic, emoji: st.emoji || "" });
        }
      });
      if (state.storyTopic !== "all" && !seenTopic[state.storyTopic]) state.storyTopic = "all";
      var shown = state.storyTopic === "all" ? stories : stories.filter(function (st) { return st.topic === state.storyTopic; });

      var chips = '<div class="story-chips" role="tablist" aria-label="스토리 주제">' +
        '<button type="button" class="chip-f' + (state.storyTopic === "all" ? " on" : "") + '" data-story-topic="all">전체</button>' +
        topics.map(function (t) {
          var on = state.storyTopic === t.topic;
          return '<button type="button" class="chip-f' + (on ? " on" : "") + '" data-story-topic="' + esc(t.topic) + '">' +
            (t.emoji ? esc(t.emoji) + " " : "") + esc(t.topic) + "</button>";
        }).join("") + "</div>";

      var cards = shown.length ? '<div class="st-feed">' + shown.map(function (st) {
        var paras = st.paragraphs || [];
        var hasHistory = paras.some(function (p) { return p.updated && p.updated !== st.updated; });
        return '<article class="card st-card" data-story-id="' + esc(st.id) + '">' +
          storyVisual(st) +
          '<div class="st-body">' +
          '<div class="st-head"><div class="st-title-wrap"><span class="st-topic">' + (st.emoji ? esc(st.emoji) + " " : "") + esc(st.topic) + "</span>" +
          '<h2>' + esc(st.title) + "</h2></div>" +
          '<button type="button" class="st-play" data-story-play="' + esc(st.id) + '">▶ 전체 듣기</button></div>' +
          '<div class="st-paras">' + paras.map(function (p) {
            var isFresh = hasHistory && p.updated === st.updated;
            return '<p class="st-para' + (isFresh ? " fresh" : "") + '">' +
              (isFresh ? '<span class="st-fresh">✨ 최근 다듬어짐</span>' : "") + esc(p.en) + "</p>";
          }).join("") + "</div></div></article>";
      }).join("") + "</div>"
        : '<div class="card empty-card">아직 쌓인 스토리가 없어요. /daily 대화를 마치면 내 이야기가 이곳에 차곡차곡 모입니다.</div>';

      view.innerHTML = '<header class="page-head"><div><span class="kicker">내 인생 영어 스토리</span><h1>마이스토리</h1></div>' +
        (stories.length ? '<span class="pill-cnt">주제 ' + stories.length + "개</span>" : "") + "</header>" +
        (stories.length ? chips : "") + cards;
    }

    function renderLog() {
      var log = window.STUDY_LOG || { errors: [], days: [] };
      var errN = (log.errors || []).length, dayN = (log.days || []).length;
      view.innerHTML = '<header class="page-head"><div><span class="kicker">/daily 대화 누적</span><h1>학습 기록 · 교정</h1></div></header>' +
        '<div class="seg" role="tablist">' +
        '<button type="button" class="' + (state.logSub === "errors" ? "on" : "") + '" data-logsub="errors">교정 패턴' + (errN ? " (" + errN + ")" : "") + "</button>" +
        '<button type="button" class="' + (state.logSub === "days" ? "on" : "") + '" data-logsub="days">날짜별 기록' + (dayN ? " (" + dayN + ")" : "") + "</button>" +
        "</div>" +
        (state.logSub === "errors" ? renderErrorsList(log.errors) : renderDaysList(log.days));
    }

    function renderLibraryPane() {
      view.innerHTML = '<header class="page-head"><div><span class="kicker">영상·강의 기반 참고 DB</span><h1>표현 자료실</h1></div></header>' +
        '<div id="lib-mount"><div class="card empty-card">표현 자료실을 불러오는 중...</div></div>';
      var mount = document.getElementById("lib-mount");
      ensureLibrary(function (rows, ok) {
        if (state.tab !== "library") return;
        if (!rows) {
          mount.innerHTML = '<div class="card empty-card">자료실 데이터를 불러오지 못했어요. 네트워크를 확인한 뒤 다시 눌러 주세요.</div>';
          return;
        }
        mountLibrary(mount, rows, {
          embedded: true,
          topic: state.libTopic,
          onTopic: function (t) {
            state.libTopic = t;
            history.replaceState(null, "", "#library:" + t);
          }
        });
      });
    }

    function renderCurrent() {
      stopStoryPlay();
      app.querySelectorAll(".tab-btn").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === state.tab); });
      if (state.tab === "today") renderToday();
      else if (state.tab === "lessons") renderLessons();
      else if (state.tab === "story") renderStory();
      else if (state.tab === "log") renderLog();
      else renderLibraryPane();
    }

    function switchTab(nextTab, topic) {
      if (state.tab === nextTab && !topic) return;
      state.tab = nextTab;
      if (topic !== undefined) state.libTopic = topic;
      var targetHash = "#" + nextTab;
      if (nextTab === "library" && state.libTopic) targetHash = "#library:" + state.libTopic;
      else if (nextTab === "story" && state.storyTopic && state.storyTopic !== "all") targetHash = "#story:" + encodeURIComponent(state.storyTopic);
      if (location.hash !== targetHash) history.pushState(null, "", targetHash);
      window.scrollTo(0, 0);
      renderCurrent();
    }

    app.addEventListener("click", function (ev) {
      var tb = ev.target.closest("[data-tab]");
      if (tb) return switchTab(tb.dataset.tab);
      var stp = ev.target.closest("[data-story-topic]");
      if (stp) {
        stopStoryPlay();
        state.storyTopic = stp.dataset.storyTopic;
        history.replaceState(null, "", state.storyTopic === "all" ? "#story" : "#story:" + encodeURIComponent(state.storyTopic));
        return renderStory();
      }
      var spl = ev.target.closest("[data-story-play]");
      if (spl) {
        var sid = spl.dataset.storyPlay;
        var stObj = (window.STORIES || []).find(function (x) { return x.id === sid; });
        if (stObj) playStory(stObj, spl.closest(".st-card"), spl);
        return;
      }
      var ls = ev.target.closest("[data-logsub]");
      if (ls) { state.logSub = ls.dataset.logsub; return renderLog(); }
      var dm = ev.target.closest("[data-deckmode]");
      if (dm) {
        state.deckMode = dm.dataset.deckmode;
        return renderToday();
      }
      if (ev.target.id === "deck-prev" && state.deckIdx > 0) { state.deckIdx--; return drawDeckBody(document.getElementById("deck-box")); }
      if (ev.target.id === "deck-next") {
        var len = (state.deckItems || []).length;
        state.deckIdx = state.deckIdx >= len - 1 ? 0 : state.deckIdx + 1;
        return drawDeckBody(document.getElementById("deck-box"));
      }
      if (ev.target.id === "deck-shuffle" && state.deckItems) {
        state.deckItems = shuffle(state.deckItems);
        state.deckIdx = 0;
        return drawDeckBody(document.getElementById("deck-box"));
      }
      var dc = ev.target.closest(".deck-card");
      if (dc && !ev.target.closest(".veil, .spk, a, button")) {
        var v = dc.querySelector(".veil");
        if (v) v.classList.toggle("hid");
      }
    });

    window.addEventListener("hashchange", function () {
      var parsed = parseIndexHash();
      state.tab = parsed.tab;
      if (parsed.topic) state.libTopic = parsed.topic;
      if (parsed.storyTopic) state.storyTopic = parsed.storyTopic;
      window.scrollTo(0, 0);
      renderCurrent();
    });

    renderCurrent();
  }

  // ---- 자료실 ----
  // 참고용 화면이라 가리지 않는다. 주제 하나 + 검색 + 영상 있는 것만, 한 번에 60개씩
  var TOPIC_KO = { meeting: "회의", dev: "개발", ai: "코딩 에이전트", all: "전체", daily: "일상", work: "일", golf: "골프", sports: "운동",
    feeling: "기분", health: "몸 상태", food: "음식", shopping: "쇼핑", travel: "여행", family: "가족", friends: "친구", phone: "전화",
    learning: "공부", opinion: "의견", request: "부탁", reaction: "맞장구", smalltalk: "스몰토크", plan: "계획", problem: "문제",
    time: "시간", money: "돈", weather: "날씨", home: "집", drive: "운전·출퇴근", movie: "영화", game: "게임" };
  var MAIN_TOPICS = ["meeting", "dev", "ai", "drive", "family", "golf", "movie", "game", "travel"], PAGE_SIZE = 60;
  function mountLibrary(container, rows, opts) {
    opts = opts || {};
    var byId = {}, counts = {};
    rows.forEach(function (e) {
      byId[e.id] = e;
      e.hay = [e.en, e.ko, e.situation, e.pattern].join("\n").toLowerCase();
      e.tags.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    var more = ["all"].concat(Object.keys(counts).filter(function (t) { return MAIN_TOPICS.indexOf(t) < 0; })
      .sort(function (a, b) { return counts[b] - counts[a]; }));
    var topics = MAIN_TOPICS.concat(more), want = opts.topic != null ? opts.topic : location.hash.slice(1);
    var st = { topic: topics.indexOf(want) >= 0 ? want : "meeting", q: "", video: false, list: [], shown: 0 };
    function btn(t) { return '<button type="button" data-topic="' + t + '">' + esc(TOPIC_KO[t] || t) + '<span class="n"></span></button>'; }
    var headHtml = opts.embedded ? "" : '<div class="top"><a href="' + base + 'index.html">← 레슨 모음</a></div><h1>표현 자료실</h1>';
    container.innerHTML = headHtml +
      '<p class="lead">표현 ' + rows.length + "개. 줄을 누르면 뜻·쓰임·예문이 펼쳐져요. ▶ 표시는 실제로 그 말을 하는 영상 장면이 있다는 뜻이에요.</p>" +
      '<div class="topics">' + MAIN_TOPICS.map(btn).join("") + "</div>" +
      '<details class="more"' + (MAIN_TOPICS.indexOf(st.topic) < 0 ? " open" : "") + '><summary>주제 더 보기</summary><div class="topics">' + more.map(btn).join("") + "</div></details>" +
      '<div class="find"><input id="lib-q" type="search" placeholder="표현·뜻 검색" autocomplete="off">' +
      '<button type="button" id="lib-video">▶ 영상 있는 것만</button></div><p class="cnt" id="lib-cnt"></p>' +
      '<div class="llist card" id="lib-list"></div><button type="button" id="lib-more" class="more-btn" hidden></button>';
    var list = container.querySelector("#lib-list"), moreBtn = container.querySelector("#lib-more");
    function inTopic(e, t) { return t === "all" || e.tags.indexOf(t) >= 0; }
    function match(e) { return (!st.q || e.hay.indexOf(st.q) >= 0) && (!st.video || e.watch); }
    function row(e) {
      return '<div class="lrow" data-id="' + esc(e.id) + '"><div class="lhead"><div class="len">' + sayLine(e.en) + "</div>" +
        '<div class="lsit">' + esc(e.situation) + (e.watch ? ' <span class="vid" title="영상 장면 있음">▶</span>' : "") + "</div></div></div>";
    }
    function detail(e) {
      return '<div class="ldetail"><div class="ko">' + esc(e.ko) + "</div>" + (e.pattern ? '<span class="pattern">' + esc(e.pattern) + "</span>" : "") +
        explain(e) + (e.watch ? watchLink(e.watch.url, e.watch.label) : "") + askButton(e.en) + "</div>";
    }
    function showMore() {
      list.insertAdjacentHTML("beforeend", st.list.slice(st.shown, st.shown + PAGE_SIZE).map(row).join(""));
      st.shown = Math.min(st.list.length, st.shown + PAGE_SIZE);
      moreBtn.hidden = st.shown >= st.list.length;
      moreBtn.textContent = "더 보기 (남은 " + (st.list.length - st.shown) + "개)";
    }
    function draw() {
      var hits = {};
      topics.forEach(function (t) { hits[t] = 0; });
      rows.forEach(function (e) { if (match(e)) { hits.all++; e.tags.forEach(function (t) { hits[t]++; }); } });
      st.list = rows.filter(function (e) { return inTopic(e, st.topic) && match(e); });
      st.shown = 0;
      var cnt = container.querySelector("#lib-cnt"), vids = st.list.filter(function (e) { return e.watch; }).length;
      cnt.textContent = (TOPIC_KO[st.topic] || st.topic) + " · " + st.list.length + "개" + (st.video ? "" : " (▶ 영상 " + vids + "개)");
      if (!st.list.length) {
        var elsewhere = topics.filter(function (t) { return t !== "all" && hits[t]; });
        cnt.insertAdjacentHTML("beforeend", elsewhere.length
          ? '<span class="elsewhere"> 이 주제에는 없어요. 다른 주제: ' + elsewhere.map(btn).join("") + "</span>" : " 찾는 표현이 없어요.");
      }
      container.querySelectorAll("[data-topic]").forEach(function (b) {
        b.classList.toggle("on", b.dataset.topic === st.topic);
        b.querySelector(".n").textContent = hits[b.dataset.topic];
      });
      list.innerHTML = "";
      list.hidden = !st.list.length;
      showMore();
    }
    container.addEventListener("click", function (ev) {
      var t = ev.target.closest("[data-topic]");
      if (t) {
        st.topic = t.dataset.topic;
        if (opts.onTopic) opts.onTopic(st.topic);
        else history.replaceState(null, "", "#" + st.topic);
        if (MAIN_TOPICS.indexOf(st.topic) < 0) container.querySelector("details.more").open = true;
        return draw();
      }
      if (ev.target.id === "lib-video") { st.video = !st.video; ev.target.classList.toggle("on", st.video); return draw(); }
      if (ev.target === moreBtn) return showMore();
      var head = !ev.target.closest("[data-say]") && ev.target.closest(".lhead");
      if (head) {
        var r = head.parentNode, open = r.querySelector(".ldetail");
        if (open) open.remove(); else r.insertAdjacentHTML("beforeend", detail(byId[r.dataset.id]));
        r.classList.toggle("open", !open);
      }
    });
    container.querySelector("#lib-q").addEventListener("input", function (ev) { st.q = ev.target.value.trim().toLowerCase(); draw(); });
    draw();
  }

  // ---- 동작 ----
  document.addEventListener("click", function (ev) {
    if (ev.target.id === "weekly-gem") return openGemini(window.WEEKLY_PROMPT, ev.target);
    if (ev.target.id === "ask-gem") return openGemini(LESSONS[pageId].gemini, ev.target);
    var ask = ev.target.closest("[data-ask]");
    if (ask) return askGemini(ask);
    var b = ev.target.closest("[data-say]");
    if (b) return sayToggle(b);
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
  else if (page === "library") mountLibrary(app, window.LIBRARY || [], { embedded: false });
  else {
    var L = LESSONS[pageId];
    if (L) renderLesson(L); else app.innerHTML = '<p>레슨을 찾을 수 없어요: ' + esc(pageId) + ' · <a href="' + base + 'index.html">레슨 모음</a></p>';
  }
})();
