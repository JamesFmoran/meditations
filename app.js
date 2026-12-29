(() => {
  const $ = (s) => document.querySelector(s);
  const LENGTHS = [5, 10, 15, 20];
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  /* ---------- Tabs ---------- */
  const tabs = document.querySelectorAll(".tabs button");
  function show(view) {
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
    tabs.forEach((t) => t.classList.toggle("active", t.dataset.view === view));
    window.scrollTo(0, 0);
  }
  tabs.forEach((t) => t.addEventListener("click", () => show(t.dataset.view)));

  /* ---------- Today ---------- */
  const now = new Date();
  $("#today-date").textContent = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const dayNumber = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  let offset = 0;
  function renderReflection() {
    const n = REFLECTIONS.length;
    const i = (((dayNumber + offset) % n) + n) % n;
    const r = REFLECTIONS[i];
    $("#reflection-num").textContent = `${r.n} of ${n}`;
    $("#reflection-title").textContent = r.title;
    $("#reflection-body").textContent = r.body;
    $("#reflection-practice").textContent = r.practice;
    $("#reflection-source").textContent = "Read more: What the Buddha Taught, " + CH[r.ch];
    const lesson = (typeof LESSONS !== "undefined" && LESSONS[i]) || "";
    $("#lesson").hidden = !lesson;
    $("#lesson-text").textContent = lesson;
    $("#today-reflection").hidden = offset % n === 0;
  }
  const todayIndex = () => ((dayNumber % REFLECTIONS.length) + REFLECTIONS.length) % REFLECTIONS.length;
  $("#prev-reflection").addEventListener("click", () => { offset--; renderReflection(); });
  $("#next-reflection").addEventListener("click", () => { offset++; renderReflection(); });
  $("#today-reflection").addEventListener("click", () => { offset = 0; renderReflection(); });
  $("#goto-num").max = REFLECTIONS.length;
  $("#goto-num").placeholder = "1–" + REFLECTIONS.length;
  $("#goto-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const k = parseInt($("#goto-num").value, 10);
    if (!(k >= 1 && k <= REFLECTIONS.length)) { $("#goto-num").focus(); return; }
    offset = REFLECTIONS.findIndex((r) => r.n === k) - todayIndex();
    $("#goto-num").value = "";
    renderReflection();
  });
  renderReflection();

  const todayLengths = $("#today-lengths");
  LENGTHS.forEach((len) => {
    const b = document.createElement("button");
    const big = document.createElement("b"); big.textContent = len;
    const sm = document.createElement("small"); sm.textContent = "minutes";
    b.append(big, sm);
    b.addEventListener("click", () => { selectGuided(len); show("guided"); });
    todayLengths.append(b);
  });

  /* ---------- Guided ---------- */
  const chips = $("#length-chips");
  const list = $("#session-list");
  function selectGuided(len) {
    store.set("guidedLen", len);
    chips.querySelectorAll("button").forEach((c) => c.classList.toggle("active", Number(c.dataset.len) === len));
    list.replaceChildren();
    SESSIONS.filter((s) => s.len === len).forEach((s) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = s.url; a.target = "_blank"; a.rel = "noopener";
      const top = document.createElement("div"); top.className = "top";
      const title = document.createElement("span"); title.className = "title"; title.textContent = s.title;
      const t = document.createElement("span"); t.className = "len"; t.textContent = s.time;
      top.append(title, t);
      const teacher = document.createElement("div"); teacher.className = "teacher"; teacher.textContent = s.teacher;
      const about = document.createElement("p"); about.className = "about"; about.textContent = s.about;
      const where = document.createElement("div"); where.className = "where"; where.textContent = "Opens in " + s.where + " ↗";
      a.append(top, teacher, about, where);
      li.append(a);
      list.append(li);
    });
  }
  LENGTHS.forEach((len) => {
    const c = document.createElement("button");
    c.dataset.len = len; c.textContent = len + " min";
    c.addEventListener("click", () => selectGuided(len));
    chips.append(c);
  });
  selectGuided(store.get("guidedLen", 10));

  /* ---------- Gong ---------- */
  let ctx = null, gongBuffer = null, gain = null;
  let volume = store.get("volume", 0.6);
  $("#volume").value = volume;
  $("#volume").addEventListener("input", (e) => {
    volume = Number(e.target.value);
    store.set("volume", volume);
    if (gain) gain.gain.value = volume;
  });

  async function ensureAudio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      gain = ctx.createGain();
      gain.gain.value = volume;
      gain.connect(ctx.destination);
    }
    if (ctx.state !== "running") await ctx.resume();
    if (!gongBuffer) {
      try {
        const res = await fetch("bell.mp3");
        if (!res.ok) throw new Error(res.status);
        gongBuffer = await ctx.decodeAudioData(await res.arrayBuffer());
      } catch {
        gongBuffer = synthBowl(ctx);
      }
    }
  }

  // Fallback if the recording is missing: a synthesised singing bowl.
  function synthBowl(c) {
    const secs = 12, rate = c.sampleRate, buf = c.createBuffer(1, secs * rate, rate);
    const d = buf.getChannelData(0);
    const f0 = 220, partials = [[1, 1, 0.35], [2.76, 0.5, 0.55], [5.4, 0.25, 0.9], [8.9, 0.12, 1.4]];
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      let v = 0;
      for (const [ratio, amp, decay] of partials) v += amp * Math.exp(-t * decay) * Math.sin(2 * Math.PI * f0 * ratio * t);
      d[i] = v * Math.min(1, t * 200) * 0.45;
    }
    return buf;
  }

  function playGong(when = 0) {
    const src = ctx.createBufferSource();
    src.buffer = gongBuffer;
    src.connect(gain);
    src.start(when ? ctx.currentTime + when : 0);
    return src;
  }

  $("#test-bell").addEventListener("click", async () => { await ensureAudio(); playGong(); });

  /* ---------- Timer ---------- */
  const timerChips = $("#timer-chips");
  const timeEl = $("#time");
  const progress = $("#progress");
  const CIRC = 2 * Math.PI * 90;
  progress.style.strokeDasharray = CIRC;
  let minutes = store.get("timerLen", 10);
  let endAt = 0, tick = null, endSource = null, wakeLock = null;

  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  function setLen(len) {
    minutes = len; store.set("timerLen", len);
    timerChips.querySelectorAll("button").forEach((c) => c.classList.toggle("active", Number(c.dataset.len) === len));
    timeEl.textContent = fmt(len * 60000);
    progress.style.strokeDashoffset = 0;
  }
  LENGTHS.forEach((len) => {
    const c = document.createElement("button");
    c.dataset.len = len; c.textContent = len + " min";
    c.addEventListener("click", () => { if (!endAt) setLen(len); });
    timerChips.append(c);
  });
  setLen(minutes);

  async function keepAwake() {
    try {
      if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
      $("#timer-note").textContent = "";
    } catch {
      $("#timer-note").textContent = "Keep the screen on so the closing gong can ring.";
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && endAt) {
      keepAwake();
      if (ctx && ctx.state !== "running") ctx.resume();
      update();
    }
  });

  function update() {
    const left = endAt - Date.now();
    const total = minutes * 60000;
    timeEl.textContent = fmt(left);
    progress.style.strokeDashoffset = CIRC * Math.min(1, 1 - left / total);
    if (left <= 0) finish(true);
  }

  async function start() {
    await ensureAudio();
    endAt = Date.now() + minutes * 60000;
    playGong();
    // The closing gong is scheduled on the audio clock, so it rings on time
    // even if the page's timers are slowed down.
    endSource = playGong(minutes * 60);
    await keepAwake();
    document.body.classList.add("sitting");
    $("#start").classList.add("hidden");
    $("#stop").classList.remove("hidden");
    tick = setInterval(update, 1000);
    update();
  }

  function finish(completed) {
    clearInterval(tick); tick = null;
    if (!completed && endSource) { try { endSource.stop(); } catch {} }
    endSource = null; endAt = 0;
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    document.body.classList.remove("sitting");
    $("#start").classList.remove("hidden");
    $("#stop").classList.add("hidden");
    if (completed) {
      timeEl.textContent = "🙏";
      const sits = store.get("sits", 0) + 1; store.set("sits", sits);
      $("#timer-note").textContent = `Well sat. ${sits} sit${sits === 1 ? "" : "s"} so far.`;
      setTimeout(() => { if (!endAt) setLen(minutes); }, 8000);
    } else {
      setLen(minutes);
    }
  }

  $("#start").addEventListener("click", start);
  $("#stop").addEventListener("click", () => finish(false));

  /* ---------- Offline ---------- */
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
