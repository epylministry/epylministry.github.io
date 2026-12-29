/* EPYL para jóvenes: agenda por semanas, detalle de cada módulo, inscripción y registro.
   La agenda sale de _data/agenda.yml (la misma de /agenda/), que Jekyll deja en #agenda-data.
   Campos opcionales por actividad en agenda.yml, para jóvenes:
     cost / cost_es   costo; sin él se muestra "Cubierto" (gratis)
     seats            cupos (número); sin él no se muestran
     bring / bring_es qué llevar
     jovenes          la inscripción es para los módulos; true la abre en otra actividad, false la cierra en un módulo */
(() => {
  // El mismo Apps Script del sitio (herramientas/apoyo/Code.gs en el repo privado) recibe registros e inscripciones.
  // Si se deja vacío, la página guarda todo solo en este navegador y no envía nada.
  const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbx-7_bQwvm407DKi0c2EkBtoyVnK6eZbVilCd8vu3LpPFIqsLMiaDjwZQEk0cFqRRc/exec";
  const TURNSTILE_KEY = "0x4AAAAAAGBjiXH6-nuFCg-d"; // Cloudflare Turnstile (pública); el script la verifica en el servidor

  const MS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const MF = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const KIND = { training: "Módulo", vbs: "EBV", trip: "Viaje", congress: "Congreso" };
  const KIND_TITLE = { training: "Capacitación EPYL", vbs: "Escuela Bíblica de Vacaciones", trip: "Visita a iglesias", congress: "Congreso" };
  const FILTERS = [["training", "Módulos"], ["trip", "Viajes"], ["congress", "Congreso"], ["vbs", "EBV"]];
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const day = (s) => { const [a, b, c] = String(s).slice(0, 10).split("-").map(Number); return new Date(a, b - 1, c); };
  const slug = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const range = (e) => e.s.getMonth() === e.e.getMonth()
    ? `${e.s.getDate()} al ${e.e.getDate()} de ${MF[e.s.getMonth()]}`
    : `${e.s.getDate()} de ${MF[e.s.getMonth()]} al ${e.e.getDate()} de ${MF[e.e.getMonth()]}`;

  let raw = [];
  try { raw = JSON.parse($("agenda-data").textContent || "[]"); } catch (_) { raw = []; }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const EV = raw.filter((a) => a.start).map((a) => {
    const title = a.course_es || a.course || KIND_TITLE[a.kind] || "Actividad";
    const s = day(a.start), e = day(a.end || a.start);
    return {
      id: slug(`${String(a.start).slice(0, 10)}-${title}`), kind: a.kind || "training", title, s, e,
      place: a.place_es || a.place || "", teacher: a.teacher || "",
      cost: a.cost_es || a.cost || "Cubierto", covered: !(a.cost_es || a.cost), seats: a.seats, bring: a.bring_es || a.bring || "",
      open: a.jovenes ?? (a.kind || "training") === "training", past: e < today,
    };
  }).sort((x, y) => x.s - y.s);

  const year = EV.length ? EV[0].s.getFullYear() : today.getFullYear();
  $("year").textContent = year;
  const first = new Date(year, 0, 1); while (first.getDay() !== 1) first.setDate(first.getDate() + 1);
  const WEEKS = [];
  for (let d = new Date(first), i = 0; d.getFullYear() === year; d.setDate(d.getDate() + 7), i++) {
    const s = new Date(d), e = new Date(d); e.setDate(e.getDate() + 6);
    WEEKS.push({ i, s, e, ev: EV.filter((x) => x.s <= e && x.e >= s) });
  }

  // lo que el joven ya hizo, guardado en su propio navegador
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  let profile = store.get("epylj_profile", null);
  const enrolled = new Set(store.get("epylj_enrolled", []));
  let avisos = store.get("epylj_avisos", ""); // el correo que pidió enterarse de fechas nuevas
  const save = () => { store.set("epylj_profile", profile); store.set("epylj_avisos", avisos); store.set("epylj_enrolled", [...enrolled]); };

  const S = { f: "training", only: true, w: 0, mode: null, cur: null, err: "", sending: false };
  const fits = (e) => e.kind === S.f;
  const hasFit = (w) => w.ev.some(fits);
  const actionLabel = (e) => (e.kind === "training" || e.kind === "congress" ? "Quiero ir" : "Quiero servir");
  const startWeek = () => {
    const now = WEEKS.findIndex((w) => w.e >= today && hasFit(w));
    return now >= 0 ? now : Math.max(0, WEEKS.findIndex(hasFit));
  };
  S.w = startWeek();

  // datos de la portada
  const nextMod = EV.find((e) => e.kind === "training" && !e.past);
  $("hero-facts").innerHTML = [
    nextMod ? `<li><b>Próximo módulo:</b> ${esc(nextMod.title)}, ${esc(range(nextMod))}</li>` : "",
    `<li><b>Programa:</b> sin costo (el viaje va por tu cuenta)</li>`,
    `<li>Maestros y pastores bien preparados</li>`,
  ].join("");

  function drawFilters() {
    $("filters").innerHTML = FILTERS.map(([k, l]) => `<button type="button" class="fl" data-f="${k}" aria-pressed="${S.f === k}">${l}</button>`).join("");
  }
  function drawWeeks(center) {
    const strip = $("weeks");
    strip.innerHTML = WEEKS.filter((w) => !S.only || hasFit(w)).map((w) => {
      const has = hasFit(w), ins = w.ev.some((e) => enrolled.has(e.id));
      return `<button type="button" role="listitem" class="wk${w.i === S.w ? " sel" : ""}${has ? "" : " empty"}" data-w="${w.i}" aria-pressed="${w.i === S.w}" aria-label="Semana del ${w.s.getDate()} de ${MF[w.s.getMonth()]}${has ? ", con actividades" : ""}">`
        + `<small>Sem ${w.i + 1}</small><b>${w.s.getDate()} ${MS[w.s.getMonth()]}</b><span class="m">${has ? w.ev.filter(fits).map((e) => KIND[e.kind]).filter((v, i, a) => a.indexOf(v) === i).join(" · ") : "—"}</span>`
        + `${has ? '<span class="dot"></span>' : ""}${ins ? '<span class="ck">✓</span>' : ""}</button>`;
    }).join("");
    if (center) {
      const b = strip.querySelector(".wk.sel");
      if (b) strip.scrollTo({ left: b.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + b.clientWidth / 2, behavior: center === "smooth" ? "smooth" : "auto" });
    }
  }
  function card(e) {
    const ins = enrolled.has(e.id);
    const tag = ins ? '<span class="tg in">Inscrito ✓</span>' : e.past ? '<span class="tg">Ya pasó</span>' : `<span class="tg">${KIND[e.kind]}</span>`;
    return `<button type="button" class="ev" data-id="${e.id}"><div class="dt"><b>${e.s.getDate()}</b><small>${MS[e.s.getMonth()]}</small></div>`
      + `<div>${tag}${e.open ? `<span class="tg free">${esc(e.cost)}</span>` : ""}<h3>${esc(e.title)}</h3><div class="meta">${esc(range(e))}${e.place ? " · " + esc(e.place) : ""}</div></div></button>`;
  }
  function drawList() {
    const w = WEEKS[S.w], evs = w ? w.ev.filter(fits) : [];
    $("wtitle").textContent = w ? `Semana del ${w.s.getDate()} de ${MF[w.s.getMonth()]} al ${w.e.getDate()} de ${MF[w.e.getMonth()]}` : "";
    $("list").innerHTML = evs.length ? evs.map(card).join("")
      : `<div class="none">Esta semana no hay actividades.<div class="row" style="margin-top:12px"><button type="button" class="b g" data-next>Ir a la próxima con actividad</button></div></div>`;
  }
  function drawMine() {
    $("mine").hidden = enrolled.size === 0;
    $("mine-n").textContent = enrolled.size;
  }
  const field = (id, name, label, more) => `<div><label for="${id}">${label}</label><input id="${id}" name="${name}" value="${esc(profile?.[name])}" ${more}></div>`;
  const askName = (p) => field(p + "-n", "nombre", "Nombre y apellido", 'autocomplete="name" maxlength="80" required');
  const askCell = (p, opt) => field(p + "-c", "celular", "WhatsApp" + (opt ? " <i>(opcional)</i>" : ""), `type="tel" autocomplete="tel" maxlength="25"${opt ? "" : " required"}`);
  const askMail = (p, req) => field(p + "-e", "correo", "Correo", `type="email" autocomplete="email" maxlength="120"${req ? " required" : ""}`);
  const askPastor = (p) => field(p + "-pa", "pastor", "Tu pastor <i>(opcional)</i>", 'maxlength="120" placeholder="Su nombre y WhatsApp"');
  const TRAP = '<input class="hp" name="web" tabindex="-1" autocomplete="off" aria-hidden="true">';
  // a la vista, solo lo necesario para llamar a la persona
  const insFields = () => askName("p") + askCell("p") + field("p-i", "iglesia", "Iglesia y ciudad", 'maxlength="100"') + askPastor("p")
    + `<details class="mas"><summary>Añadir correo y edad (opcional)</summary><div class="two">${askMail("p")}${field("p-a", "edad", "Edad", 'inputmode="numeric" maxlength="3"')}</div></details>` + TRAP;
  function drawReg() {
    $("reg").innerHTML = `<div><h2>¿No encuentras una fecha para ti?</h2><p>Durante el año vamos añadiendo módulos. Deja tu correo y te avisamos de cada fecha nueva, para que la tengas en oración.</p></div><div>`
      + (avisos
        ? `<div class="done"><b>Te mantendremos al tanto</b>Escribiremos a ${esc(avisos)} cuando haya una fecha nueva.<div class="row" style="margin-top:12px"><button type="button" class="b g" style="color:inherit;border-color:rgba(255,255,255,.3)" data-otro>Usar otro correo</button></div></div>`
        : `<form class="fm" data-form="reg" novalidate>${askName("r") + askMail("r", true) + askCell("r", true) + TRAP}<p class="err" role="alert"></p><button class="b p" type="submit">Avísame</button></form>`)
      + `</div>`;
  }
  function drawPanel() {
    const p = $("panel"), e = EV.find((x) => x.id === S.cur);
    let h = '<button type="button" class="x" data-close aria-label="Cerrar">×</button>';
    if (S.mode === "mine") {
      const l = EV.filter((x) => enrolled.has(x.id));
      h += `<h2 id="p-title">Mis inscripciones</h2>` + (l.length
        ? `<div class="ml">${l.map((x) => `<div class="mi"><div><b>${esc(x.title)}</b><small>${esc(range(x))}</small></div><button type="button" class="b g" data-cancel="${x.id}">Cancelar</button></div>`).join("")}</div>`
        : "<p>Todavía no tienes inscripciones.</p>");
    } else if (e) {
      const ins = enrolled.has(e.id);
      h += `<span class="tg${ins ? " in" : ""}">${ins ? "Inscrito ✓" : KIND[e.kind]}</span><h2 id="p-title">${esc(e.title)}</h2>`;
      if (S.mode === "detail") {
        h += `<dl><dt>Fechas</dt><dd>${esc(range(e))}</dd>${e.place ? `<dt>Lugar</dt><dd>${esc(e.place)}</dd>` : ""}${e.teacher ? `<dt>Maestro</dt><dd>${esc(e.teacher)}</dd>` : ""}`
          + `${e.open ? `<dt>Costo</dt><dd>${esc(e.cost)}${e.covered ? ". El programa no tiene costo para ti; los gastos de viaje y tu bolsa de viaje corren por tu cuenta." : ""}</dd>` : ""}${e.seats ? `<dt>Cupos</dt><dd>${esc(e.seats)}</dd>` : ""}${e.bring ? `<dt>Qué llevar</dt><dd>${esc(e.bring)}</dd>` : ""}</dl>`;
        if (ins) h += `<div class="done"><b>Ya estás inscrito</b>Te esperamos del ${esc(range(e))}.</div><div class="acts"><button type="button" class="b g" data-cancel="${e.id}">Cancelar inscripción</button></div>`;
        else if (e.past) h += `<p class="sub">Esta actividad ya pasó.</p><div class="acts"><a class="b g" href="/updates/">Ver noticias en el blog</a></div>`;
        else if (!e.open) h += `<p class="sub">Actividad del equipo pastoral.</p><div class="acts"><a class="b g" href="/give/#contactForm">Escríbenos</a><button type="button" class="b g" data-close>Volver a la agenda</button></div>`;
        else h += `<div class="acts"><button type="button" class="b p" data-go>${actionLabel(e)}</button><button type="button" class="b g" data-close>Volver a la agenda</button></div>`;
        if (!ins && !avisos && e.kind === "training") h += `<p class="sub otra"><a href="#registro" data-close>¿No puedes en esas fechas? Te avisamos de las próximas</a></p>`;
      } else if (S.mode === "form") {
        h += `<p class="sub">${esc(range(e))}${e.place ? " · " + esc(e.place) : ""}</p><p class="note">Le pediremos a tu pastor una carta de recomendación. Nosotros nos encargamos.</p>` + (profile?.celular
          ? `<div class="done" style="margin-bottom:12px">Te inscribes como <strong>${esc(profile.nombre)}</strong>.</div>${profile.pastor ? "" : `<div class="fm">${askPastor("c")}</div>`}<p class="err" role="alert">${esc(S.err)}</p><div class="acts"><button type="button" class="b p" data-confirm${S.sending ? " disabled" : ""}>${S.sending ? "Enviando…" : "Confirmar inscripción"}</button><button type="button" class="b g" data-notme>No soy yo</button></div>`
          : `<form class="fm" data-form="ins" novalidate>${insFields()}<p class="err" role="alert">${esc(S.err)}</p><button class="b p" type="submit"${S.sending ? " disabled" : ""}>${S.sending ? "Enviando…" : "Inscribirme"}</button></form>`);
      } else if (S.mode === "ok") {
        const wa = `https://wa.me/?text=${encodeURIComponent(`Me inscribí en ${e.title} de EPYL for Youngs (${range(e)}). ¿Vienes? ${location.origin}/jovenes/#${e.id}`)}`;
        h += `<div class="done"><b>Ya estás inscrito</b>${esc(e.title)}, del ${esc(range(e))}${e.place ? ", en " + esc(e.place) : ""}. Te escribiremos por WhatsApp o correo.</div>`
          + `<div class="acts"><a class="b k" href="${esc(gcal(e))}" target="_blank" rel="noopener">Añadir a mi calendario</a><a class="b g" href="${esc(wa)}" target="_blank" rel="noopener">Invitar a un amigo</a><button type="button" class="b g" data-close>Ver la agenda</button></div>`;
      }
    }
    p.innerHTML = h;
  }
  const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  function gcal(e) {
    const end = new Date(e.e); end.setDate(end.getDate() + 1);
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${e.title} · EPYL for Youngs`)}&dates=${ymd(e.s)}/${ymd(end)}&location=${encodeURIComponent(e.place)}`;
  }
  function drawAll(center) { drawFilters(); drawWeeks(center); drawList(); drawMine(); drawReg(); if (S.mode) drawPanel(); }

  const setHash = (h) => { try { history.replaceState(null, "", h); } catch (_) {} };
  let lastFocus = null;
  function openPanel(mode, id) {
    S.mode = mode; if (id) S.cur = id; S.err = ""; drawPanel();
    const p = $("panel"), sc = $("scrim");
    if (p.hidden) { lastFocus = document.activeElement; p.hidden = false; sc.hidden = false; requestAnimationFrame(() => { p.classList.add("on"); sc.classList.add("on"); }); }
    p.scrollTop = 0; p.querySelector(".x")?.focus({ preventScroll: true });
    if (S.cur && mode !== "mine" && location.hash !== "#" + S.cur) setHash("#" + S.cur);
  }
  function closePanel() {
    const p = $("panel"), sc = $("scrim");
    p.classList.remove("on"); sc.classList.remove("on"); S.mode = null;
    setTimeout(() => { p.hidden = true; sc.hidden = true; }, 320);
    if (location.hash.length > 1 && EV.some((e) => "#" + e.id === location.hash)) setHash(location.pathname);
    lastFocus?.focus?.({ preventScroll: true });
  }
  // en celular la tarjeta sigue al dedo y se cierra al jalarla hacia abajo; si está bajada, primero sube su contenido
  {
    const p = $("panel"), small = matchMedia("(max-width: 759px)");
    let x0, y0, t0, dy = 0, state = "";
    const drop = () => { p.style.transition = p.style.transform = ""; state = ""; dy = 0; };
    p.addEventListener("touchstart", (ev) => {
      if (state === "drag") drop();
      state = small.matches && ev.touches.length === 1 ? "wait" : "";
      x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; t0 = ev.timeStamp;
    }, { passive: true });
    p.addEventListener("touchmove", (ev) => {
      if (!state) return;
      const y = ev.touches[0].clientY - y0;
      if (state === "wait") {
        if (y > 0 && p.scrollTop <= 0 && y > Math.abs(ev.touches[0].clientX - x0)) { state = "drag"; p.style.transition = "none"; }
        else if (y) { state = ""; return; }
        else return;
      }
      if (ev.cancelable) ev.preventDefault();
      dy = Math.max(0, y); p.style.transform = `translateY(${dy}px)`;
    }, { passive: false });
    p.addEventListener("touchend", (ev) => {
      if (state !== "drag") return;
      const close = dy > 110 || (dy > 30 && dy / (ev.timeStamp - t0) > .5);
      drop(); if (close) closePanel();
    });
    p.addEventListener("touchcancel", drop);
    $("scrim").addEventListener("touchmove", (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
  }

  // envío: cuando SCRIPT_URL esté puesto, va al Apps Script como un formulario simple (sin preflight)
  // captcha invisible: solo se muestra si Cloudflare duda; da un token nuevo para cada envío
  let tsId = null, tsWait = null;
  async function tsToken() {
    for (let i = 0; TURNSTILE_KEY && !window.turnstile && i < 40; i++) await new Promise((ok) => setTimeout(ok, 250)); // con mala señal tarda en cargar
    if (!TURNSTILE_KEY || !window.turnstile) return "";
    return new Promise((res) => {
      tsWait = res;
      const done = (t) => { const w = tsWait; tsWait = null; if (w) w(t || ""); };
      if (tsId === null) tsId = window.turnstile.render("#ts", { sitekey: TURNSTILE_KEY, execution: "execute", appearance: "interaction-only", language: "es",
        callback: (t) => done(t), "error-callback": () => done("") });
      else window.turnstile.reset(tsId);
      window.turnstile.execute(tsId);
      setTimeout(() => { if (tsWait === res) done(""); }, 20000);
    });
  }
  function send(fields) {
    if (!SCRIPT_URL) return Promise.resolve({ ok: true, local: true });
    return tsToken()
      .then((t) => {
        const stop = new AbortController(), clock = setTimeout(() => stop.abort(), 25000);
        return fetch(SCRIPT_URL, { method: "POST", body: new URLSearchParams({ ...fields, "cf-turnstile-response": t }), signal: stop.signal }).then((r) => r.json()).finally(() => clearTimeout(clock));
      })
      .then((r) => { if (!r.ok) throw r; return r; });
  }
  // un número o un correo mal escrito es una persona a la que no podremos responder
  const wrong = (d, mailOnly) => {
    const n = d.celular.replace(/\D/g, "").length, mail = /^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(d.correo);
    if (!d.nombre) return "Escribe tu nombre.";
    if (d.celular && (n < 8 || n > 15)) return "Revisa tu número de WhatsApp.";
    if (!d.celular && !mailOnly && !d.correo) return "Escribe tu WhatsApp para poder responderte.";
    return (d.correo || mailOnly) && !mail ? (d.correo ? "Revisa tu correo." : "Escribe tu correo para poder avisarte.") : "";
  };
  function enroll(e) {
    S.sending = true; S.err = ""; drawPanel();
    send({ type: "joven_inscripcion", ...profile, evento: e.id, evento_titulo: e.title, inicio: ymd(e.s), fechas: range(e), lang: "es" })
      .then(() => { enrolled.add(e.id); save(); S.mode = "ok"; })
      .catch(() => { S.err = "No pudimos enviar tu inscripción. Revisa tu conexión e inténtalo otra vez."; })
      .finally(() => { S.sending = false; drawAll(false); });
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-f],[data-w],[data-id],[data-next],[data-go],[data-confirm],[data-cancel],[data-close],[data-notme],[data-otro],#mine,#scrim,#wprev,#wnext");
    if (!t) return;
    if (t.dataset.f) { S.f = t.dataset.f; if (!hasFit(WEEKS[S.w])) { const n = WEEKS.findIndex((w) => w.i >= S.w && hasFit(w)); S.w = n >= 0 ? n : Math.max(0, WEEKS.findIndex(hasFit)); } drawAll("smooth"); }
    else if (t.dataset.w) { S.w = +t.dataset.w; drawWeeks(false); drawList(); }
    else if (t.dataset.id) openPanel("detail", t.dataset.id);
    else if (t.hasAttribute("data-next")) { const n = WEEKS.findIndex((w) => w.i > S.w && hasFit(w)); if (n >= 0) { S.w = n; drawWeeks("smooth"); drawList(); } }
    else if (t.hasAttribute("data-go")) openPanel("form");
    else if (t.hasAttribute("data-confirm")) { const e = EV.find((x) => x.id === S.cur); if (e && profile && !S.sending) { const pa = $("c-pa")?.value.trim(); if (pa) { profile.pastor = pa; save(); } enroll(e); } }
    else if (t.dataset.cancel) {
      // solo se borra de este celular cuando el equipo ya recibió el aviso
      const e = EV.find((x) => x.id === t.dataset.cancel), gone = () => { enrolled.delete(t.dataset.cancel); save(); drawAll(false); };
      if (!e || !profile) return gone();
      if (S.sending) return;
      S.sending = true; t.disabled = true; t.textContent = "Cancelando…";
      send({ type: "joven_cancelacion", ...profile, evento: e.id, evento_titulo: e.title, lang: "es" })
        .then(() => { S.sending = false; gone(); })
        .catch(() => { S.sending = false; t.disabled = false; t.textContent = "No se pudo. Tocar otra vez"; });
    }
    else if (t.hasAttribute("data-close") || t.id === "scrim") closePanel();
    else if (t.hasAttribute("data-notme")) { profile = null; avisos = ""; save(); drawAll(false); }
    else if (t.hasAttribute("data-otro")) { avisos = ""; save(); drawReg(); $("r-e").focus(); }
    else if (t.id === "mine") openPanel("mine");
    else if (t.id === "wprev" || t.id === "wnext") { const s = $("weeks"); s.scrollBy({ left: (t.id === "wnext" ? 1 : -1) * s.clientWidth * 0.8, behavior: "smooth" }); }
  });
  document.addEventListener("submit", (ev) => {
    const f = ev.target.closest("form[data-form]"); if (!f) return;
    ev.preventDefault();
    const d = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()]));
    if (d.web) return; // campo trampa para robots
    delete d.web;
    S.err = wrong(d, f.dataset.form === "reg");
    if (S.err) { f.querySelector(".err").textContent = S.err; return; }
    if (f.dataset.form === "ins") { profile = { ...profile, ...d }; save(); const e = EV.find((x) => x.id === S.cur); if (e) enroll(e); return; }
    const btn = f.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Enviando…";
    const yo = { ...profile, ...d };
    send({ type: "joven_registro", ...yo, lang: "es" })
      .then(() => { profile = yo; avisos = d.correo; save(); drawAll(false); $("reg").querySelector(".done").scrollIntoView({ block: "center", behavior: "smooth" }); })
      .catch(() => { btn.disabled = false; btn.textContent = "Avísame"; f.querySelector(".err").textContent = "No pudimos guardar tu correo. Inténtalo otra vez."; });
  });
  $("only").addEventListener("change", (ev) => {
    S.only = ev.target.checked;
    if (S.only && !hasFit(WEEKS[S.w])) { const n = WEEKS.findIndex((w) => w.i >= S.w && hasFit(w)); if (n >= 0) S.w = n; }
    drawWeeks(true); drawList();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && S.mode) closePanel();
    if ((ev.key === "ArrowRight" || ev.key === "ArrowLeft") && ev.target.classList?.contains("wk")) {
      const vis = [...$("weeks").querySelectorAll(".wk")], i = vis.indexOf(ev.target), n = vis[i + (ev.key === "ArrowRight" ? 1 : -1)];
      if (n) { ev.preventDefault(); n.focus(); n.click(); }
    }
  });

  drawAll(true);
  // un enlace como /jovenes/#2027-02-22-apocalipsis abre ese módulo
  const fromHash = () => { const id = location.hash.slice(1); const e = EV.find((x) => x.id === id); if (e) { S.f = e.kind; S.w = WEEKS.findIndex((w) => w.ev.includes(e)); drawFilters(); drawWeeks(true); drawList(); openPanel("detail", id); } };
  fromHash();
  addEventListener("hashchange", fromHash);
})();
