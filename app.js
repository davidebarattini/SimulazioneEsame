/* =========================================================
   Diritto comune – Esercitazioni
   Logica dell'app: simulazione d'esame, prove per argomento, flash card.
   Richiede domande-crocette.js (MCQ) e domande-aperte.js (OPEN), caricati prima.
   Nessuna libreria esterna: JavaScript puro.
   ========================================================= */
(() => {
  "use strict";

  /* ---------- Configurazione ---------- */
  const TOPICS = {
    1: { name: "Diritto comune e giurisdizione", pages: "pp. 1-5" },
    2: { name: "Processo civile romano-canonico", pages: "pp. 5-24" },
    3: { name: "Processo penale romano-canonico", pages: "pp. 24-28" },
    4: { name: "Sant'Uffizio e processi di stregoneria", pages: "pp. 29-38" },
    5: { name: "Giustizia penale veneziana", pages: "pp. 38-41" },
    6: { name: "Procedura fallimentare: Italia e Catalogna", pages: "pp. 41-44" },
  };
  // Crocette per argomento nella simulazione d'esame (totale 15, in proporzione alle pagine)
  const EXAM_MIX = { 1: 2, 2: 6, 3: 2, 4: 3, 5: 1, 6: 1 };
  const EXAM_OPEN = 3;
  const EXAM_MINUTES = 90;
  const OPEN_MAX = 5;   // punti massimi per domanda aperta
  const LETTERS = "ABCD";

  /* ---------- Utilità ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // minuscolo e senza accenti, per confrontare le risposte aperte
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const fmt = (n) => String(n).replace(".", ",");

  MCQ.forEach((q, i) => (q.id = "m" + i));
  OPEN.forEach((q, i) => (q.id = "o" + i));

  // Ogni crocetta riceve un ordine casuale delle opzioni (ord[k] = indice originale)
  const withShuffledOptions = (q) => ({ ...q, ord: shuffle([0, 1, 2, 3]) });

  /* Rotazione: ogni "Genera" pesca prima le domande proposte meno volte in questa sessione,
     così l'archivio si ripete solo dopo essere stato girato tutto. A parità, ordine casuale
     (sort è stabile, quindi conserva il mescolamento). */
  const served = {};
  const fresh = (pool) => shuffle(pool).sort((x, y) => (served[x.id] || 0) - (served[y.id] || 0));
  const markServed = (qs) => qs.forEach((q) => (served[q.id] = (served[q.id] || 0) + 1));

  /* ---------- Valutazione delle domande aperte ----------
     Cerca nella risposta i concetti chiave (espressioni regolari) della domanda.
     Copertura del 80% o più = 5/5; risposte troppo brevi hanno un tetto. */
  function gradeOpen(q, text) {
    const t = norm(text || "");
    const words = t.split(/\s+/).filter(Boolean).length;
    const hits = q.k.map(([label, re]) => ({
      label,
      ok: words > 0 && new RegExp(norm(re)).test(t),
    }));
    const coverage = hits.filter((h) => h.ok).length / hits.length;
    let pts = Math.round(Math.min(1, coverage * 1.25) * OPEN_MAX * 2) / 2;
    if (words < 25) pts = Math.min(pts, 1.5);
    if (words < 8) pts = Math.min(pts, 0.5);
    return { pts, hits, words };
  }

  /* ---------- Pezzi di interfaccia condivisi ---------- */
  function optionsHtml(q, chosen, revealed) {
    return q.ord.map((orig, k) => {
      let cls = "";
      if (revealed) cls = orig === q.a ? "ok" : orig === chosen ? "ko" : "";
      return `<button class="opt ${cls}" data-o="${orig}" aria-pressed="${orig === chosen}" ${revealed ? "disabled" : ""}>
        <span class="l">${LETTERS[k]}</span><span>${esc(q.o[orig])}</span></button>`;
    }).join("");
  }

  function mcqSolutionHtml(q, chosen) {
    const ok = chosen === q.a;
    const verdict = chosen == null ? "Non hai risposto." : ok ? "Risposta corretta." : "Risposta errata.";
    return `<div class="sol">
      <p class="verdict ${chosen == null ? "" : ok ? "ok" : "ko"}">${verdict} Corretta: ${LETTERS[q.ord.indexOf(q.a)]}</p>
      <div>${esc(q.e)}</div>
      <div class="ref">${esc(TOPICS[q.t].name)} · rif. pag. ${q.p}</div>
    </div>`;
  }

  function openSolutionHtml(q, text) {
    const g = gradeOpen(q, text);
    const found = g.hits.filter((h) => h.ok).length;
    return `<div class="sol">
      <p class="verdict">Punteggio indicativo: ${fmt(g.pts)} / ${OPEN_MAX}</p>
      <div class="meter"><i style="width:${(g.pts / OPEN_MAX) * 100}%"></i></div>
      <div class="note">Concetti chiave trovati nella tua risposta (${found} su ${g.hits.length}):</div>
      <div class="chips">${g.hits.map((h) =>
        `<span class="chip ${h.ok ? "y" : "n"}">${h.ok ? "✓ " : ""}${esc(h.label)}</span>`).join("")}</div>
      <div class="model"><b>Risposta modello</b><br>${esc(q.m)}</div>
      <div class="ref">${esc(TOPICS[q.t].name)} · rif. pag. ${q.p} · Valutazione automatica per parole chiave: confrontala con la risposta modello.</div>
    </div>`;
  }

  /* Pulsante a doppio clic: il primo chiede conferma, il secondo esegue */
  function confirmButton(btn, label, action, needsConfirm) {
    if (!needsConfirm() || btn.dataset.armed) { action(); return; }
    btn.dataset.armed = "1";
    const old = btn.textContent;
    btn.textContent = label;
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old; } }, 3000);
  }

  /* ---------- Cronologia: ogni risposta controllata viene salvata nel browser ----------
     (localStorage; se non è disponibile resta in memoria fino alla chiusura della pagina).
     La domanda è identificata dal suo testo, così la cronologia sopravvive
     all'aggiunta di nuove domande. Per le aperte vale come corretta una stima >= 3/5. */
  const OPEN_PASS = 3;
  const History = (() => {
    const KEY = "dirittocomune-cronologia-v1";
    let list = [];
    try { list = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [];
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* memoria piena o bloccata */ } };
    return {
      all: () => list,
      add(q, src, chosen, text) {
        const e = { k: q.q, at: Date.now(), src };
        if (q.o) {
          if (chosen == null) return;
          Object.assign(e, { y: "m", ct: q.o[chosen], ok: chosen === q.a });
        } else {
          const t = (text || "").trim();
          if (!t) return;
          const pts = gradeOpen(q, t).pts;
          Object.assign(e, { y: "o", tx: t.slice(0, 5000), pts, ok: pts >= OPEN_PASS });
        }
        list.push(e);
        if (list.length > 3000) list = list.slice(-3000);
        save();
      },
      clear() { list = []; save(); },
    };
  })();

  /* ---------- PDF A4: costruisce il foglio da stampare e apre la stampa ----------
     Nessuna libreria: il browser salva in PDF dalla finestra di stampa
     ("Salva come PDF"). sections = [{ h, mcq, open }]; le crocette usano
     l'ordine delle opzioni mostrato a schermo (q.ord). */
  const pdfButtons = () => `<div class="pdfrow"><span class="note">Scarica PDF A4</span>
    <button class="btn ghost small" data-pdf="0">Senza soluzioni</button>
    <button class="btn ghost small" data-pdf="1">Con soluzioni</button></div>`;

  function printQuestions({ title, info, sections, sol }) {
    let n = 0;
    const mcqP = (q) => {
      const ord = q.ord || [0, 1, 2, 3];
      return `<div class="pq">
        <p class="pt"><b>${++n}.</b> ${esc(q.q)}</p>
        <ol class="po">${ord.map((o, k) =>
          `<li class="${sol && o === q.a ? "pc" : ""}"><span class="pl">${LETTERS[k]}</span>${esc(q.o[o])}</li>`).join("")}</ol>
        ${sol ? `<p class="ps"><b>Risposta corretta: ${LETTERS[ord.indexOf(q.a)]}.</b> ${esc(q.e)}
          <span class="pr">(${esc(TOPICS[q.t].name)}, rif. pag. ${esc(q.p)})</span></p>` : ""}
      </div>`;
    };
    const openP = (q) => `<div class="pq">
        <p class="pt"><b>${++n}.</b> ${esc(q.q)}</p>
        ${sol ? `<p class="ps"><b>Risposta modello.</b> ${esc(q.m)}</p>
                 <p class="ps"><b>Concetti chiave:</b> ${q.k.map((k) => esc(k[0])).join(" · ")}
                 <span class="pr">(${esc(TOPICS[q.t].name)}, rif. pag. ${esc(q.p)})</span></p>`
              : `<div class="plines">${"<i></i>".repeat(14)}</div>`}
      </div>`;
    const box = $("#print");
    box.innerHTML = `
      <header class="phead"><h1>${esc(title)}</h1>
        <p>${esc(info)}${sol ? " · con soluzioni" : ""}</p>
        ${sol ? "" : `<p class="pname">Nome e cognome ______________________________ &nbsp; Data ____________</p>`}
      </header>
      ${sections.map((s) => `
        ${s.h ? `<h2 class="psec">${esc(s.h)}</h2>` : ""}
        ${s.mcq.length ? `<h3>Domande a scelta multipla</h3>${s.mcq.map(mcqP).join("")}` : ""}
        ${s.open.length ? `<h3>Domande aperte</h3>${s.open.map(openP).join("")}` : ""}`).join("")}`;
    const oldTitle = document.title;
    document.title = title + (sol ? " – con soluzioni" : ""); // nome proposto per il file PDF
    document.body.classList.add("printing");
    const done = () => {
      document.body.classList.remove("printing");
      document.title = oldTitle;
      box.innerHTML = "";
      removeEventListener("afterprint", done);
    };
    addEventListener("afterprint", done);
    print();
  }

  /* =========================================================
     PROVA (usata sia per la simulazione sia per gli argomenti)
     ========================================================= */
  function Quiz(root, { mcq, open, minutes, title, source, onGenerate, onExit }) {
    const S = {
      mcq: mcq.map(withShuffledOptions), open,
      answers: {}, texts: {}, revealed: {}, done: false,
      end: minutes ? Date.now() + minutes * 60000 : 0,
    };
    const total = S.mcq.length + S.open.length;
    let timer = null;
    const logged = new Set();   // ogni domanda entra in cronologia una sola volta per prova
    const log = (q) => {
      if (logged.has(q.id)) return;
      logged.add(q.id);
      History.add(q, source, S.answers[q.id], S.texts[q.id]);
    };

    const answeredCount = () =>
      S.mcq.filter((q) => S.answers[q.id] != null).length +
      S.open.filter((q) => (S.texts[q.id] || "").trim()).length;

    function render() {
      let n = 0;
      root.innerHTML = `
        <div class="bar">
          ${minutes ? `<span class="timer" id="tm"></span>` : ""}
          <div class="prog"><i id="pg"></i></div>
          <span class="note nowrap" id="ac"></span>
          <button class="btn ghost small" data-act="generate">Genera</button>
          <button class="btn small" data-act="finish" ${S.done ? "disabled" : ""}>Consegna</button>
        </div>
        <div id="res"></div>
        <h2 class="qtitle">${esc(title)}</h2>
        ${pdfButtons()}
        <h3 class="sub">Domande a scelta multipla</h3>
        ${S.mcq.map((q) => `
          <article class="card" data-id="${q.id}">
            <div class="meta"><span class="n">${++n}</span><span>${esc(TOPICS[q.t].name)}</span></div>
            <p class="q">${esc(q.q)}</p>
            <div class="opts">${optionsHtml(q, S.answers[q.id], S.revealed[q.id])}</div>
            ${S.revealed[q.id] ? mcqSolutionHtml(q, S.answers[q.id])
              : `<button class="btn ghost small" data-show="${q.id}">Mostra soluzione</button>`}
          </article>`).join("")}
        <h3 class="sub">Domande aperte</h3>
        ${S.open.map((q) => `
          <article class="card" data-id="${q.id}">
            <div class="meta"><span class="n">${++n}</span><span>${esc(TOPICS[q.t].name)}</span></div>
            <p class="q">${esc(q.q)}</p>
            <textarea id="ta-${q.id}" placeholder="Scrivi la tua risposta…" ${S.revealed[q.id] ? "readonly" : ""}>${esc(S.texts[q.id] || "")}</textarea>
            ${S.revealed[q.id] ? openSolutionHtml(q, S.texts[q.id])
              : `<button class="btn ghost small" data-show="${q.id}">Valuta e mostra soluzione</button>`}
          </article>`).join("")}
        <div class="end row">
          <button class="btn" data-act="finish" ${S.done ? "disabled" : ""}>Guarda punteggio e mostra soluzioni</button>
          <button class="btn ghost" data-act="generate">Genera nuova prova</button>
          ${onExit ? `<button class="btn ghost" data-act="exit">Cambia argomento</button>` : ""}
        </div>`;
      if (S.done) renderResult();
      update();
    }

    function update() {
      const a = answeredCount();
      $("#pg", root).style.width = (a / total) * 100 + "%";
      $("#ac", root).textContent = `${a}/${total} risposte`;
      const tm = $("#tm", root);
      if (!tm) return;
      const left = Math.max(0, S.end - Date.now());
      const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      tm.textContent = S.done ? "Consegnata" : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      tm.classList.toggle("low", !S.done && left < 10 * 60000);
      if (!S.done && left <= 0) finish();
    }

    function finish() {
      S.open.forEach((q) => { const ta = $("#ta-" + q.id, root); if (ta) S.texts[q.id] = ta.value; });
      S.done = true;
      [...S.mcq, ...S.open].forEach((q) => { S.revealed[q.id] = true; log(q); });
      clearInterval(timer);
      render();
      $("#res", root).scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function renderResult() {
      const mcqOk = S.mcq.filter((q) => S.answers[q.id] === q.a).length;
      const openPts = S.open.reduce((s, q) => s + gradeOpen(q, S.texts[q.id]).pts, 0);
      const maxOpen = S.open.length * OPEN_MAX;
      const max = S.mcq.length + maxOpen;
      const byTopic = {};
      S.mcq.forEach((q) => {
        byTopic[q.t] = byTopic[q.t] || [0, 0];
        byTopic[q.t][1]++;
        if (S.answers[q.id] === q.a) byTopic[q.t][0]++;
      });
      const weak = Object.entries(byTopic).filter(([, [ok, n]]) => ok < n);
      $("#res", root).innerHTML = `
        <div class="result">
          <div class="note">Punteggio indicativo</div>
          <div class="big">${fmt(mcqOk + openPts)} / ${max}</div>
          <div class="split">
            <div><b>${mcqOk}/${S.mcq.length}</b><div class="note">crocette corrette</div></div>
            <div><b>${fmt(openPts)}/${maxOpen}</b><div class="note">domande aperte (stima)</div></div>
          </div>
          ${weak.length
            ? `<div class="note">Crocette sbagliate o vuote per argomento, da ripassare:</div>
               ${weak.map(([t, [ok, n]]) => `<div class="topicrow"><span>${esc(TOPICS[t].name)} (${TOPICS[t].pages})</span><span>${ok}/${n}</span></div>`).join("")}`
            : `<div class="note">Tutte le crocette corrette.</div>`}
          <p class="note">Il voto delle aperte è una stima automatica: rileggi la risposta modello sotto ogni domanda.</p>
        </div>`;
    }

    root.onclick = (e) => {
      const opt = e.target.closest(".opt");
      if (opt && !opt.disabled) {
        const id = opt.closest(".card").dataset.id;
        const q = S.mcq.find((x) => x.id === id);
        S.answers[id] = +opt.dataset.o;
        opt.parentNode.innerHTML = optionsHtml(q, S.answers[id], false);
        update();
        return;
      }
      const show = e.target.closest("[data-show]");
      if (show) {
        const id = show.dataset.show, card = show.closest(".card");
        S.revealed[id] = true;
        const qm = S.mcq.find((x) => x.id === id);
        if (qm) {
          $(".opts", card).innerHTML = optionsHtml(qm, S.answers[id], true);
          show.outerHTML = mcqSolutionHtml(qm, S.answers[id]);
          log(qm);
        } else {
          const qo = S.open.find((x) => x.id === id), ta = $("textarea", card);
          S.texts[id] = ta.value;
          ta.readOnly = true;
          show.outerHTML = openSolutionHtml(qo, ta.value);
          log(qo);
        }
        update();
        return;
      }
      const pdf = e.target.closest("[data-pdf]");
      if (pdf) {
        printQuestions({
          title, sol: pdf.dataset.pdf === "1",
          info: `${S.mcq.length} domande a scelta multipla · ${S.open.length} domande aperte` +
            (minutes ? ` · ${minutes} minuti` : ""),
          sections: [{ mcq: S.mcq, open: S.open }],
        });
        return;
      }
      const act = e.target.closest("[data-act]");
      if (!act) return;
      if (act.dataset.act === "finish") finish();
      if (act.dataset.act === "generate") {
        confirmButton(act, "Sicuro? Tocca di nuovo", () => { clearInterval(timer); onGenerate(); },
          () => !S.done && answeredCount() > 0);
      }
      if (act.dataset.act === "exit") { clearInterval(timer); onExit(); }
    };
    root.oninput = (e) => {
      if (e.target.tagName === "TEXTAREA") { S.texts[e.target.id.slice(3)] = e.target.value; update(); }
    };

    render();
    if (minutes) timer = setInterval(update, 1000);
    return { stop: () => clearInterval(timer) };
  }

  // Sceglie n domande aperte, una per argomento finché possibile; "force" garantisce un argomento
  function pickOpen(pool, n, force) {
    const out = [];
    if (force) { const f = fresh(pool.filter((q) => q.t === force))[0]; if (f) out.push(f); }
    const order = fresh(pool);
    for (const q of order) {
      if (out.length >= n) break;
      if (!out.includes(q) && !out.some((x) => x.t === q.t)) out.push(q);
    }
    for (const q of order) { if (out.length >= n) break; if (!out.includes(q)) out.push(q); }
    return out;
  }

  /* =========================================================
     1) SIMULAZIONE D'ESAME
     ========================================================= */
  const examRun = $("#exam-run"), examIntro = $("#exam-intro");
  let exam = null;
  function generateExam() {
    if (exam) exam.stop();
    const mcq = Object.entries(EXAM_MIX)
      .flatMap(([t, n]) => fresh(MCQ.filter((q) => q.t == t)).slice(0, n));
    const open = pickOpen(OPEN, EXAM_OPEN, 2);
    markServed([...mcq, ...open]);
    examIntro.hidden = true;
    examRun.hidden = false;
    exam = Quiz(examRun, {
      mcq, open, minutes: EXAM_MINUTES,
      title: "Simulazione d'esame · Diritto comune", source: "Simulazione", onGenerate: generateExam,
    });
    window.scrollTo(0, 0);
  }
  $("#exam-start").onclick = generateExam;

  /* =========================================================
     2) PER MACROARGOMENTO
     ========================================================= */
  const grid = $("#tgrid"), pick = $("#topic-pick"), topicRun = $("#topic-run");
  grid.innerHTML = Object.entries(TOPICS).map(([t, v]) => `
    <button class="tcard" data-t="${t}">
      <span class="pp">${v.pages}</span>
      <h3>${esc(v.name)}</h3>
      <span class="c">${MCQ.filter((q) => q.t == t).length} crocette · ${OPEN.filter((q) => q.t == t).length} aperte in archivio</span>
    </button>`).join("");
  let topicQuiz = null, currentTopic = null;
  function generateTopic(t) {
    if (topicQuiz) topicQuiz.stop();
    currentTopic = t;
    const mcq = fresh(MCQ.filter((q) => q.t == t)).slice(0, 15);
    const open = fresh(OPEN.filter((q) => q.t == t)).slice(0, 3);
    markServed([...mcq, ...open]);
    pick.hidden = true;
    topicRun.hidden = false;
    topicQuiz = Quiz(topicRun, {
      mcq, open,
      minutes: $("#topic-timer").checked ? EXAM_MINUTES : 0,
      title: `${TOPICS[t].name} (${TOPICS[t].pages})`,
      source: "Per argomento",
      onGenerate: () => generateTopic(currentTopic),
      onExit: () => { topicRun.hidden = true; pick.hidden = false; topicRun.innerHTML = ""; },
    });
    window.scrollTo(0, 0);
  }
  grid.onclick = (e) => { const b = e.target.closest(".tcard"); if (b) generateTopic(b.dataset.t); };

  /* =========================================================
     3) FLASH CARD
     ========================================================= */
  const F = { topic: "all", type: "all", deck: [], i: 0, ok: 0, checked: 0, state: {}, label: "" };
  const fTopic = $("#ff-topic"), fType = $("#ff-type"), fc = $("#fc");
  fTopic.innerHTML = `<button data-t="all" aria-pressed="true">Tutti</button>` +
    Object.entries(TOPICS).map(([t, v]) => `<button data-t="${t}" aria-pressed="false">${esc(v.name)}</button>`).join("");
  fType.innerHTML = [["all", "Tutte"], ["m", "Crocette"], ["o", "Aperte"]]
    .map(([k, l], i) => `<button data-y="${k}" aria-pressed="${i === 0}">${l}</button>`).join("");

  function generateDeck() {
    const m = F.type === "o" ? [] : MCQ.filter((q) => F.topic === "all" || q.t == F.topic).map(withShuffledOptions);
    const o = F.type === "m" ? [] : OPEN.filter((q) => F.topic === "all" || q.t == F.topic);
    Object.assign(F, { deck: shuffle([...m, ...o]), i: 0, ok: 0, checked: 0, state: {}, label: "" });
    drawCard();
  }

  function drawCard() {
    const q = F.deck[F.i];
    $("#fc-count").textContent = F.deck.length ? `${F.i + 1} / ${F.deck.length}` : "0 / 0";
    $("#tally").textContent = [F.label, F.checked ? `Crocette controllate: ${F.checked} · corrette: ${F.ok}` : ""]
      .filter(Boolean).join(" · ");
    if (!q) { fc.innerHTML = `<div class="fc"><p>Nessuna domanda per questo filtro.</p></div>`; return; }
    const st = F.state[q.id] || {}, isMcq = !!q.o;
    fc.innerHTML = `
      <div class="fc">
        <div class="meta"><span class="n">${isMcq ? "Scelta multipla" : "Domanda aperta"}</span><span>${esc(TOPICS[q.t].name)}</span></div>
        <p class="q">${esc(q.q)}</p>
        <div class="grow">
          ${isMcq ? `<div class="opts">${optionsHtml(q, st.a, st.rev)}</div>`
                  : `<textarea id="fc-ta" placeholder="Scrivi la risposta…" ${st.rev ? "readonly" : ""}>${esc(st.txt || "")}</textarea>`}
          ${st.rev ? (isMcq ? mcqSolutionHtml(q, st.a) : openSolutionHtml(q, st.txt))
                   : `<button class="btn" id="fc-check" ${isMcq && st.a == null ? "disabled" : ""}>Controlla</button>`}
        </div>
      </div>`;
  }

  fc.onclick = (e) => {
    const q = F.deck[F.i];
    if (!q) return;
    const st = (F.state[q.id] = F.state[q.id] || {});
    const opt = e.target.closest(".opt");
    if (opt && !opt.disabled) { st.a = +opt.dataset.o; drawCard(); return; }
    if (e.target.id === "fc-check") {
      if (q.o) { if (st.a == null) return; F.checked++; if (st.a === q.a) F.ok++; }
      else st.txt = $("#fc-ta").value;
      st.rev = true;
      History.add(q, "Flash card", st.a, st.txt);
      drawCard();
    }
  };
  fc.oninput = (e) => {
    if (e.target.id === "fc-ta") { const q = F.deck[F.i]; (F.state[q.id] = F.state[q.id] || {}).txt = e.target.value; }
  };
  const move = (d) => { if (F.deck.length) { F.i = (F.i + d + F.deck.length) % F.deck.length; drawCard(); } };
  $("#fc-prev").onclick = () => move(-1);
  $("#fc-next").onclick = () => move(1);
  $("#fc-generate").onclick = generateDeck;
  const setFilter = (box, btn, key, attr) => {
    F[key] = btn.dataset[attr];
    $$("button", box).forEach((x) => x.setAttribute("aria-pressed", x === btn));
    generateDeck();
  };
  fTopic.onclick = (e) => { const b = e.target.closest("button"); if (b) setFilter(fTopic, b, "topic", "t"); };
  fType.onclick = (e) => { const b = e.target.closest("button"); if (b) setFilter(fType, b, "type", "y"); };
  document.addEventListener("keydown", (e) => {
    if ($("#v-flashcard").hidden || e.target.tagName === "TEXTAREA") return;
    if (e.key === "ArrowRight") move(1);
    if (e.key === "ArrowLeft") move(-1);
  });
  generateDeck();

  /* =========================================================
     4) ARCHIVIO: tutte le domande, con soluzione apribile
     ========================================================= */
  // Ordine delle opzioni fisso per ogni domanda (derivato dall'id), così la
  // risposta giusta non è sempre la A e la pagina resta uguale a ogni visita.
  const PERMS = [];
  (function perm(a, rest) {
    if (!rest.length) return PERMS.push(a);
    rest.forEach((x, i) => perm([...a, x], rest.filter((_, j) => j !== i)));
  })([], [0, 1, 2, 3]);
  const stableOrd = (q) => {
    let h = 7;
    for (const c of q.id + q.q) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return PERMS[h % PERMS.length];
  };
  MCQ.forEach((q) => (q.ordA = stableOrd(q)));

  const A = { topic: "all", type: "all", text: "" };
  const aTopic = $("#af-topic"), aType = $("#af-type"), aList = $("#arch-list");
  const aGroup = $("#arch-group"), aSol = $("#arch-sol"), aSearch = $("#arch-q");
  aTopic.innerHTML = fTopic.innerHTML;
  aType.innerHTML = fType.innerHTML;
  $("#arch-pdf").innerHTML = pdfButtons();

  // Domande che passano i filtri, divise in sezioni (per argomento o tutte insieme)
  function archiveSections() {
    const words = norm(A.text.trim()).split(/\s+/).filter(Boolean);
    const hit = (q) => {
      if (!words.length) return true;
      const t = norm([q.q, ...(q.o || []), q.e || "", q.m || ""].join(" "));
      return words.every((w) => t.includes(w));
    };
    const pass = (q) => (A.topic === "all" || q.t == A.topic) && hit(q);
    const mcq = A.type === "o" ? [] : MCQ.filter(pass).map((q) => ({ ...q, ord: q.ordA }));
    const open = A.type === "m" ? [] : OPEN.filter(pass);
    if (!aGroup.checked) return [{ h: "", mcq, open }];
    return Object.entries(TOPICS)
      .map(([t, v]) => ({ h: `${v.name} (${v.pages})`, mcq: mcq.filter((q) => q.t == t), open: open.filter((q) => q.t == t) }))
      .filter((s) => s.mcq.length || s.open.length);
  }

  function drawArchive() {
    const secs = archiveSections();
    const nm = secs.reduce((s, x) => s + x.mcq.length, 0), no = secs.reduce((s, x) => s + x.open.length, 0);
    $("#arch-count").textContent = `${nm} crocette · ${no} aperte`;
    const sol = aSol.checked;
    let n = 0;
    const meta = (q, kind) => `<div class="meta"><span class="n">${++n}</span><span>${kind} · ${esc(TOPICS[q.t].name)}</span></div>`;
    const mcqCard = (q) => `
      <article class="card">
        ${meta(q, "Crocetta")}
        <p class="q">${esc(q.q)}</p>
        <div class="opts ro">${q.ord.map((o, k) =>
          `<div class="opt" data-ok="${o === q.a}"><span class="l">${LETTERS[k]}</span><span>${esc(q.o[o])}</span></div>`).join("")}</div>
        <details class="asol" ${sol ? "open" : ""}><summary>soluzione</summary>
          <div class="sol"><p class="verdict ok">Corretta: ${LETTERS[q.ord.indexOf(q.a)]}</p>
          <div>${esc(q.e)}</div><div class="ref">rif. pag. ${esc(q.p)}</div></div></details>
      </article>`;
    const openCard = (q) => `
      <article class="card">
        ${meta(q, "Aperta")}
        <p class="q">${esc(q.q)}</p>
        <details class="asol" ${sol ? "open" : ""}><summary>soluzione</summary>
          <div class="sol"><div class="model"><b>Risposta modello</b><br>${esc(q.m)}</div>
          <div class="note">Concetti chiave:</div>
          <div class="chips">${q.k.map((k) => `<span class="chip">${esc(k[0])}</span>`).join("")}</div>
          <div class="ref">rif. pag. ${esc(q.p)}</div></div></details>
      </article>`;
    aList.innerHTML = secs.length ? secs.map((s) => `
      ${s.h ? `<h2 class="agroup">${esc(s.h)} <span class="count">${s.mcq.length + s.open.length}</span></h2>` : ""}
      ${s.mcq.map(mcqCard).join("")}${s.open.map(openCard).join("")}`).join("")
      : `<p class="note">Nessuna domanda corrisponde ai filtri.</p>`;
  }

  // "Mostra tutte le soluzioni" apre o chiude tutte le soluzioni della lista
  aSol.onchange = () => $$("details.asol", aList).forEach((d) => (d.open = aSol.checked));
  aGroup.onchange = drawArchive;
  aSearch.oninput = () => { A.text = aSearch.value; drawArchive(); };
  const setArch = (box, btn, key, attr) => {
    A[key] = btn.dataset[attr];
    $$("button", box).forEach((x) => x.setAttribute("aria-pressed", x === btn));
    drawArchive();
  };
  aTopic.onclick = (e) => { const b = e.target.closest("button"); if (b) setArch(aTopic, b, "topic", "t"); };
  aType.onclick = (e) => { const b = e.target.closest("button"); if (b) setArch(aType, b, "type", "y"); };
  $("#arch-pdf").onclick = (e) => {
    const b = e.target.closest("[data-pdf]");
    if (!b) return;
    const secs = archiveSections();
    const nm = secs.reduce((s, x) => s + x.mcq.length, 0), no = secs.reduce((s, x) => s + x.open.length, 0);
    if (!nm && !no) return;
    const where = A.topic === "all" ? "Tutti gli argomenti" : TOPICS[A.topic].name;
    printQuestions({
      title: "Archivio domande · Diritto comune", sol: b.dataset.pdf === "1", sections: secs,
      info: `${where} · ${nm} crocette · ${no} aperte` + (A.text.trim() ? ` · ricerca: "${A.text.trim()}"` : ""),
    });
  };
  drawArchive();

  /* =========================================================
     5) CRONOLOGIA: risposte date, filtrabili per esito, tipo e argomento
     ========================================================= */
  const byText = new Map([...MCQ, ...OPEN].map((q) => [q.q, q]));
  const H = { res: "all", type: "all", topic: "all", limit: 50 };
  const hRes = $("#hf-res"), hType = $("#hf-type"), hTopic = $("#hf-topic"), hList = $("#hist-list");
  hRes.innerHTML = [["all", "Tutte"], ["ok", "Corrette"], ["ko", "Sbagliate"]]
    .map(([k, l], i) => `<button data-r="${k}" aria-pressed="${i === 0}">${l}</button>`).join("");
  hType.innerHTML = fType.innerHTML;
  hTopic.innerHTML = fTopic.innerHTML;
  const when = (t) => new Date(t).toLocaleString("it-IT",
    { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

  // Voci della cronologia ancora collegate a una domanda dell'archivio, dalla più recente
  const historyItems = () => History.all()
    .map((e) => ({ e, q: byText.get(e.k) })).filter((x) => x.q).reverse();

  // Ultimo esito di ogni domanda: sbagliata se l'ultimo tentativo è sbagliato
  const lastWrong = () => {
    const seen = new Set(), out = [];
    for (const { e, q } of historyItems()) {
      if (seen.has(q.q)) continue;
      seen.add(q.q);
      if (!e.ok) out.push(q);
    }
    return out;
  };

  function drawHistory() {
    const all = historyItems();
    const nOk = all.filter((x) => x.e.ok).length;
    $("#hist-stats").innerHTML = all.length
      ? `<div><b>${all.length}</b><span>risposte</span></div>
         <div><b>${nOk}</b><span>corrette (${Math.round((nOk / all.length) * 100)}%)</span></div>
         <div><b>${all.length - nOk}</b><span>sbagliate</span></div>`
      : "";
    const items = all.filter(({ e, q }) =>
      (H.res === "all" || (H.res === "ok") === e.ok) &&
      (H.type === "all" || e.y === H.type) &&
      (H.topic === "all" || q.t == H.topic));
    $("#hist-count").textContent = all.length ? `${items.length} risultati` : "";
    const wrong = lastWrong().length;
    $("#hist-review").hidden = !wrong;
    $("#hist-review").textContent = `Ripassa in flash card le ${wrong} sbagliate`;
    $("#hist-clear").hidden = !all.length;
    if (!all.length) {
      hList.innerHTML = `<p class="note">Nessuna risposta ancora. Le risposte compaiono qui quando premi Mostra soluzione, Consegna o Controlla, nella simulazione, negli argomenti e nelle flash card.</p>`;
      return;
    }
    hList.innerHTML = items.slice(0, H.limit).map(({ e, q }) => {
      const head = `<div class="meta"><span class="res ${e.ok ? "ok" : "ko"}">${e.ok ? "✓ Corretta" : "✗ Sbagliata"}</span>
        <span>${e.y === "m" ? "Crocetta" : "Aperta"} · ${esc(TOPICS[q.t].name)} · ${esc(e.src || "")} · ${when(e.at)}</span></div>
        <p class="q">${esc(q.q)}</p>`;
      if (e.y === "m") return `<article class="card">${head}
        <p class="ans ${e.ok ? "ok" : "ko"}"><b>La tua risposta:</b> ${esc(e.ct)}</p>
        ${e.ok ? "" : `<p class="ans ok"><b>Risposta corretta:</b> ${esc(q.o[q.a])}</p>`}
        <details class="asol"><summary>spiegazione</summary><div class="sol">
          <div>${esc(q.e)}</div><div class="ref">rif. pag. ${esc(q.p)}</div></div></details></article>`;
      return `<article class="card">${head}
        <p class="ans ${e.ok ? "ok" : "ko"}"><b>Punteggio indicativo:</b> ${fmt(e.pts)} / ${OPEN_MAX}</p>
        <div class="mine"><b>La tua risposta</b><br>${esc(e.tx)}</div>
        <details class="asol"><summary>soluzione</summary><div class="sol">
          <div class="model"><b>Risposta modello</b><br>${esc(q.m)}</div>
          <div class="chips">${q.k.map((k) => `<span class="chip">${esc(k[0])}</span>`).join("")}</div>
          <div class="ref">rif. pag. ${esc(q.p)}</div></div></details></article>`;
    }).join("") +
      (items.length > H.limit ? `<div class="row"><button class="btn ghost" id="hist-more">Mostra altre ${Math.min(50, items.length - H.limit)}</button></div>` : "") ||
      `<p class="note">Nessuna risposta per questo filtro.</p>`;
  }

  const setHist = (box, btn, key, attr) => {
    H[key] = btn.dataset[attr];
    H.limit = 50;
    $$("button", box).forEach((x) => x.setAttribute("aria-pressed", x === btn));
    drawHistory();
  };
  hRes.onclick = (e) => { const b = e.target.closest("button"); if (b) setHist(hRes, b, "res", "r"); };
  hType.onclick = (e) => { const b = e.target.closest("button"); if (b) setHist(hType, b, "type", "y"); };
  hTopic.onclick = (e) => { const b = e.target.closest("button"); if (b) setHist(hTopic, b, "topic", "t"); };
  hList.onclick = (e) => { if (e.target.id === "hist-more") { H.limit += 50; drawHistory(); } };
  $("#hist-clear").onclick = (e) => confirmButton(e.currentTarget, "Sicuro? Tocca di nuovo",
    () => { History.clear(); drawHistory(); }, () => true);
  $("#hist-review").onclick = () => {
    const qs = lastWrong();
    if (!qs.length) return;
    Object.assign(F, {
      deck: shuffle(qs.map((q) => (q.o ? withShuffledOptions(q) : q))),
      i: 0, ok: 0, checked: 0, state: {}, label: "Mazzo: domande sbagliate",
    });
    drawCard();
    location.hash = "flashcard";
  };

  /* ---------- Navigazione tra le sezioni (#esame, #argomenti, #flashcard, #archivio, #cronologia) ---------- */
  function route() {
    const views = ["esame", "argomenti", "flashcard", "archivio", "cronologia"];
    const v = views.includes(location.hash.slice(1)) ? location.hash.slice(1) : "esame";
    $$(".view").forEach((s) => (s.hidden = s.id !== "v-" + v));
    if (v === "cronologia") drawHistory();
    $$(".tabs a").forEach((a) => a.dataset.v === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  }
  addEventListener("hashchange", route);
  route();
})();
