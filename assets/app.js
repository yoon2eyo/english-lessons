// 레슨 페이지 렌더러.
// 레슨 데이터는 레슨마다 YYYY-MM/<id>.js, 레슨 목록은 manifest.js (lessons/manifest.py 가 html 을 훑어 생성),
// 복습 일정은 chunks.js (tools/srs.py 가 생성). index.html 은 고정 파일이고 목록은 manifest.js 에서 읽는다.
// 자료실 화면(library.html)은 library.js (tools/lesson.py build 가 생성)를 읽는다.
(function () {
  "use strict";
  var LESSONS = window.LESSONS = window.LESSONS || {}, MANIFEST = window.MANIFEST || [], CHUNKS = window.CHUNKS || [];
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
  function sayToggle(b) {
    if (!("speechSynthesis" in window)) return;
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
      "Step 3 - Use it twice. Give me 2 short situations in English, one at a time, with no Korean and without showing the answer. Make the two clearly different (one from work, one from everyday life) so that each needs a different variation of the frame, not the same sentence again. I answer with a full sentence that starts with the subject and verb. After each answer, reply with the line \u25b6 More natural: ... and a one-line reason in Korean. If I answer in Korean or get stuck, do not ask me to try again: give me the sentence right away. After the second one, finish with one line: the sentence frame and when to use it.";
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
  function reviewCards(chunks) {
    var cards = chunks.map(function (c) {
      var m = c.ref && byRef[c.ref], L = m && LESSONS[m.id];
      var it = L && L.items.find(function (x) { return x.ref === c.ref; });
      return recallCard({ scene: it && it.scene, situation: c.situation, en: c.en }, m ? m.date + " · " + m.title : "대화에서 얻은 표현", c.watch);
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
    var h = '<nav class="bar"><a href="' + base + 'index.html">← 레슨 모음</a><span class="jump"></span></nav><div class="top">' + toolbar() + "</div>" +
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
        '<p class="gem-note">오늘 표현이 필요한 쪽으로 Gemini가 대화를 이끌고, 한국어로 말하면 바로 영어 표현을 주고 따라 말하게 해요. 복습할 차례가 된 표현은 대화 초반에 Gemini가 상황만 말해 주면 바로 영어로 말해 보는 식으로 나와요. 끝에 따로 정리는 없어요.</p>' +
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
  function renderStudyLog(log) {
    if (!log || (!log.errors.length && !log.days.length)) return "";
    var h = '<h2><span class="num">4</span>학습 기록 · 교정 노트</h2>' +
      '<p class="lead">/daily 대화에서 쌓인 학습 기록과 자주 막히는 패턴, 교정하면 좋은 표현이에요. 🔊를 눌러 바로 듣고 따라 말해 보세요.</p>';
    if (log.errors && log.errors.length) {
      h += '<div class="card log-card"><h3>자주 놓치는 패턴 · 부족했던 점</h3><div class="err-list">' +
        log.errors.map(function (e) {
          return '<div class="err-item"><div class="err-head"><b>' + esc(e.pattern) + '</b>' +
            '<span class="err-cnt">' + e.count + '회' + (e.correct ? ' · 맞게 씀 ' + e.correct + '회' : '') + '</span></div>' +
            (e.better ? '<div class="corr-pair"><span class="bad">❌ ' + esc(e.wrong) + '</span>' +
              '<span class="good">✅ ' + sayLine(e.better) + '</span></div>' : '<div class="err-ex">' + esc(e.wrong) + '</div>') +
            '</div>';
        }).join("") + '</div></div>';
    }
    if (log.days && log.days.length) {
      h += log.days.map(function (day, di) {
        var expCnt = day.sessions.reduce(function (s, x) { return s + x.expressions.length; }, 0);
        var corCnt = day.sessions.reduce(function (s, x) { return s + x.corrections.length; }, 0);
        var meta = ["세션 " + day.sessions.length + "회"];
        if (expCnt) meta.push("표현 " + expCnt + "개");
        if (corCnt) meta.push("교정 " + corCnt + "개");
        return '<details class="day-log"' + (di === 0 ? " open" : "") + '><summary>' + esc(day.date) +
          '<span class="cnt">' + esc(meta.join(" · ")) + '</span></summary>' +
          '<div class="day-body">' + day.sessions.map(function (s) {
            var sh = '<div class="card sess-card">';
            if (day.sessions.length > 1) sh += '<div class="sess-title">' + esc(s.title) + '</div>';
            if (s.story.length) sh += '<div class="log-blk"><b>오늘 이야기</b><ul>' + s.story.map(function (x) { return '<li>' + rich(x) + '</li>'; }).join("") + '</ul></div>';
            if (s.corrections.length) sh += '<div class="log-blk"><b>교정하면 좋은 표현</b><div class="corr-list">' +
              s.corrections.map(function (c) {
                if (c.better) {
                  return '<div class="corr-item"><div class="corr-pair"><span class="bad">❌ ' + esc(c.wrong) + '</span>' +
                    '<span class="good">✅ ' + sayLine(c.better) + '</span></div>' +
                    (c.note ? '<div class="corr-note">' + rich(c.note) + '</div>' : '') + '</div>';
                }
                return '<div class="corr-item">' + rich(c.raw) + '</div>';
              }).join("") + '</div></div>';
            if (s.expressions.length) sh += '<div class="log-blk"><b>새로 얻은 표현</b><div class="log-exprs">' +
              s.expressions.map(function (e) {
                return '<div class="log-expr"><span class="le-en">' + sayLine(e.en) + '</span><span class="le-sit">' + esc(e.situation) + '</span></div>';
              }).join("") + '</div></div>';
            if (s.notes.length) sh += '<div class="log-blk"><b>관찰 · 부족했던 점</b><ul>' + s.notes.map(function (x) { return '<li>' + rich(x) + '</li>'; }).join("") + '</ul></div>';
            return sh + '</div>';
          }).join("") + '</div></details>';
      }).join("");
    }
    return h;
  }
  function renderIndex() {
    var today = todayYmd(), due = dueChunks(today), months = [], by = {};
    MANIFEST.slice().reverse().forEach(function (m) { if (!by[m.month]) { by[m.month] = []; months.push(m.month); } by[m.month].push(m); });
    var total = MANIFEST.reduce(function (s, m) { return s + m.items.length; }, 0);
    var h = '<div class="top"><span>영어식 사고 레슨</span>' + toolbar() + "</div><h1>레슨 모음</h1>" +
      '<p class="lead">레슨 ' + MANIFEST.length + "개 · 표현 " + total + "개 · 오늘 " + esc(today) + "</p>" +
      (window.WEEKLY_PROMPT ? '<div class="card gem"><div class="gem-head"><div><b>🎙️ 일상 대화 (이번 주 Gemini 지침)</b>' +
        '<ol><li>버튼을 누르면 지침이 복사되고 Gemini 가 열린다</li><li>새 채팅에 붙여 넣고 전송 → 같은 채팅에서 <b>Live</b></li><li>지금 상황을 아무 주제로나 말하기. 구호: <b>how do I say</b> · <b>practice meeting</b> · <b>wrap up</b></li><li>집에서 PC의 Gemini 공유 링크를 Claude에게 붙여 넣기</li></ol></div>' +
        '<button class="copy" id="weekly-gem">💬 일상 대화 시작</button></div></div>' : "") +
      '<h2><span class="num">1</span>오늘의 복습</h2>' +
      '<p class="lead">표현 은행에서 오늘 복습할 차례가 된 표현이에요(대화에서 얻은 표현 + 레슨 표현). 장면만 보고 영어로 말한 뒤 눌러서 확인하세요.</p>' +
      '<div id="review"></div><h2><span class="num">2</span>표현 자료실</h2>' +
      '<p class="lead">강의와 실제 개발 영상, 생활 장면에서 모은 표현을 주제별로 찾아보세요. ▶ 표시가 있으면 그 말을 하는 영상 장면을 바로 볼 수 있어요.</p>' +
      '<div class="shortcuts">' + ["meeting", "dev", "ai", "drive", "family", "golf", "movie", "game", "travel", "all"].map(function (t) {
        return '<a href="library.html#' + t + '">' + TOPIC_KO[t] + "</a>";
      }).join("") + "</div>" +
      '<h2><span class="num">3</span>모든 레슨</h2>' +
      (months.length ? "" : '<p class="empty">아직 레슨이 없어요.</p>') +
      months.map(function (ym, i) {
        return '<details class="month"' + (i ? "" : " open") + "><summary>" + monthLabel(ym) + '<span class="cnt">레슨 ' + by[ym].length + '개</span></summary><div class="grid list">' +
          by[ym].map(function (m) {
            var k = due.filter(function (c) { return c.ref && byRef[c.ref] === m; }).length;
            return '<a class="card lcard" href="' + esc(m.path) + '"><div class="d">' + esc(m.date) + (k ? '<span class="due">복습 ' + k + "</span>" : "") +
              '</div><div class="t">' + esc(m.title) + '</div><div class="p">' + m.items.map(esc).join(" · ") + "</div></a>";
          }).join("") + "</div></details>";
      }).join("") +
      renderStudyLog(window.STUDY_LOG);
    app.innerHTML = h;
    fillReview(due);
  }

  // ---- 자료실 ----
  // 참고용 화면이라 가리지 않는다. 주제 하나 + 검색 + 영상 있는 것만, 한 번에 60개씩
  var TOPIC_KO = { meeting: "회의", dev: "개발", ai: "코딩 에이전트", all: "전체", daily: "일상", work: "일", golf: "골프", sports: "운동",
    feeling: "기분", health: "몸 상태", food: "음식", shopping: "쇼핑", travel: "여행", family: "가족", friends: "친구", phone: "전화",
    learning: "공부", opinion: "의견", request: "부탁", reaction: "맞장구", smalltalk: "스몰토크", plan: "계획", problem: "문제",
    time: "시간", money: "돈", weather: "날씨", home: "집", drive: "운전·출퇴근", movie: "영화", game: "게임" };
  var MAIN_TOPICS = ["meeting", "dev", "ai", "drive", "family", "golf", "movie", "game", "travel"], PAGE_SIZE = 60;
  function renderLibrary(rows) {
    var byId = {}, counts = {};
    rows.forEach(function (e) {
      byId[e.id] = e;
      e.hay = [e.en, e.ko, e.situation, e.pattern].join("\n").toLowerCase();
      e.tags.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    var more = ["all"].concat(Object.keys(counts).filter(function (t) { return MAIN_TOPICS.indexOf(t) < 0; })
      .sort(function (a, b) { return counts[b] - counts[a]; }));
    var topics = MAIN_TOPICS.concat(more), want = location.hash.slice(1);
    var st = { topic: topics.indexOf(want) >= 0 ? want : "meeting", q: "", video: false, list: [], shown: 0 };
    function btn(t) { return '<button data-topic="' + t + '">' + esc(TOPIC_KO[t] || t) + '<span class="n"></span></button>'; }
    app.innerHTML = '<div class="top"><a href="' + base + 'index.html">← 레슨 모음</a></div><h1>표현 자료실</h1>' +
      '<p class="lead">표현 ' + rows.length + "개. 줄을 누르면 뜻·쓰임·예문이 펼쳐져요. ▶ 표시는 실제로 그 말을 하는 영상 장면이 있다는 뜻이에요.</p>" +
      '<div class="topics">' + MAIN_TOPICS.map(btn).join("") + "</div>" +
      '<details class="more"' + (MAIN_TOPICS.indexOf(st.topic) < 0 ? " open" : "") + '><summary>주제 더 보기</summary><div class="topics">' + more.map(btn).join("") + "</div></details>" +
      '<div class="find"><input id="lib-q" type="search" placeholder="영어·한국어로 찾기 (예: deploy, 회의)" autocomplete="off">' +
      '<button id="lib-video">▶ 영상 있는 것만</button></div><p class="cnt" id="lib-cnt"></p>' +
      '<div class="llist card" id="lib-list"></div><button id="lib-more" class="more-btn" hidden></button>';
    var list = document.getElementById("lib-list"), moreBtn = document.getElementById("lib-more");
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
      var cnt = document.getElementById("lib-cnt"), vids = st.list.filter(function (e) { return e.watch; }).length;
      cnt.textContent = (TOPIC_KO[st.topic] || st.topic) + " · " + st.list.length + "개" + (st.video ? "" : " (▶ 영상 " + vids + "개)");
      if (!st.list.length) {
        var elsewhere = topics.filter(function (t) { return t !== "all" && hits[t]; });
        cnt.insertAdjacentHTML("beforeend", elsewhere.length
          ? '<span class="elsewhere"> 이 주제에는 없어요. 다른 주제: ' + elsewhere.map(btn).join("") + "</span>" : " 찾는 표현이 없어요.");
      }
      app.querySelectorAll("[data-topic]").forEach(function (b) {
        b.classList.toggle("on", b.dataset.topic === st.topic);
        b.querySelector(".n").textContent = hits[b.dataset.topic];
      });
      list.innerHTML = "";
      list.hidden = !st.list.length;
      showMore();
    }
    app.addEventListener("click", function (ev) {
      var t = ev.target.closest("[data-topic]");
      if (t) {
        st.topic = t.dataset.topic;
        history.replaceState(null, "", "#" + st.topic);
        if (MAIN_TOPICS.indexOf(st.topic) < 0) app.querySelector("details.more").open = true;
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
    document.getElementById("lib-q").addEventListener("input", function (ev) { st.q = ev.target.value.trim().toLowerCase(); draw(); });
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
  else if (page === "library") renderLibrary(window.LIBRARY || []);
  else {
    var L = LESSONS[pageId];
    if (L) renderLesson(L); else app.innerHTML = '<p>레슨을 찾을 수 없어요: ' + esc(pageId) + ' · <a href="' + base + 'index.html">레슨 모음</a></p>';
  }
})();
