// Tocadiscos: Inicio, Biblioteca y Explorar dibujados con los datos de la propia app.
// Usa los servicios internos de Spotify (reproductor, biblioteca, letras, navegacion).
// Solo lee; lo unico que cambia es la reproduccion y la pagina, cuando la persona hace clic.
// No guarda ni envia datos a ningun otro sitio.
(() => {
  const SVG = "http://www.w3.org/2000/svg";
  const MARKS = 168;
  const root = document.documentElement;
  const tid = (id) => `[data-testid="${id}"]`;
  const $ = (sel, from = document) => from.querySelector(sel);
  const press = (id) => $(tid(id))?.click();
  const text = (el) => (el?.textContent || "").trim();

  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k.startsWith("on") ? el.addEventListener(k.slice(2), v) : el.setAttribute(k, v);
    el.append(...kids);
    return el;
  };
  const s = (tag, props = {}, ...kids) => {
    const el = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
    el.append(...kids);
    return el;
  };

  // ---------- Movimiento ----------
  // Curvas: lo que llega frena, lo que se va acelera, lo que se muda hace las dos.
  const OUT = "cubic-bezier(0.16, 1, 0.3, 1)", IN = "cubic-bezier(0.7, 0, 0.84, 0)", MOVE = "cubic-bezier(0.65, 0, 0.35, 1)";
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const move = (el, frames, opts) => (el && !calm() ? el.animate(frames, { fill: "backwards", easing: OUT, ...opts }) : null);
  // Una tras otra, solo las que se alcanzan a ver.
  const deal = (els, frames, { step = 30, delay = 0, max = 26, ...opts } = {}) => {
    if (calm()) return;
    [...els].filter((el) => { const b = el.getBoundingClientRect(); return b.width && b.top < innerHeight && b.bottom > 0; }).slice(0, max)
      .forEach((el, i) => move(el, frames, { duration: 520, delay: delay + i * step, ...opts }));
  };

  // ---------- Servicios de Spotify ----------
  const bar = () => $(tid("now-playing-bar"));
  const fiberOf = (el) => { const k = el && Object.keys(el).find((n) => n.startsWith("__reactFiber$")); return k ? el[k] : null; };
  const climb = (el, visit, max) => {
    for (let f = fiberOf(el), i = 0; f && i < max; f = f.return, i++)
      for (const p of [f.memoizedProps, f.alternate?.memoizedProps]) {
        const found = p && typeof p === "object" ? visit(p) : null;
        if (found) return found;
      }
    return null;
  };
  let registry = null, triedAt = -1e9;
  const pull = (from, name) => { try { return from.resolve(Symbol.for(name)) || null; } catch { return null; } };
  const service = (name) => {
    if (!registry && performance.now() - triedAt > 400) {
      triedAt = performance.now();
      registry = climb(bar(), ({ value: v }) => (typeof v?.resolve === "function" && !("reject" in v) && !("then" in v) && pull(v, "PlayerAPI") ? v : null), 4000);
    }
    return registry ? pull(registry, name) : null;
  };
  const player = () => service("PlayerAPI");
  const state = () => { try { return player()?.getState() || null; } catch { return null; } };
  const clients = new Set();
  let soughtAt = -1e9;
  const note = (p) => { if (typeof p.client?.getQueryCache === "function") clients.add(p.client); };
  const queries = () => {
    if (!clients.size && performance.now() - soughtAt > 1000) { soughtAt = performance.now(); for (const el of [bar(), $("#main-view")]) climb(el, note, 4000); }
    return [...clients].flatMap((c) => c.getQueryCache().getAll());
  };

  // ---------- Donde estamos ----------
  // Cada pantalla tiene su direccion ("/", "/#td-biblioteca", "/#td-explorar"). Tiene que ser distinta:
  // Spotify descarta en silencio cualquier avance a la misma direccion en la que ya esta.
  const HASH = { disco: "", biblioteca: "#td-biblioteca", explorar: "#td-explorar" };
  let view = "disco";
  const place = () => service("History")?.location || null;
  const atHome = () => (place() ? place().pathname === "/" : !!$(`#main-view ${tid("home-page")}`));
  const where = () => (!atHome() ? "otra" : place() ? Object.keys(HASH).find((k) => HASH[k] === (place().hash || "")) || "disco" : view);
  const go = (to, search = "") => {
    closeBig();
    const H = service("History");
    if (!H) { view = to; if (!atHome()) press("home-button"); }
    else {
      const there = () => where() === to && (H.location.search || "") === search, spot = { pathname: "/", search, hash: HASH[to] };
      if (!there()) H.push(spot);
      if (!there()) H.replace(spot); // por si Spotify vuelve a descartar el avance
    }
    render();
  };
  const liked = (uri) => /:collection(:tracks)?$/.test(uri || "");
  const mine = (uri) => /:(your-episodes|local-files)$/.exec(uri || "")?.[1];
  const same = (a, b) => !!a && !!b && (a === b || (liked(a) && liked(b)) || (!!mine(a) && mine(a) === mine(b)));
  const visit = (uri) => {
    const own = /:(?:collection:)?(your-episodes|local-files)$/.exec(uri), list = /:playlist:(\w+)$/.exec(uri);
    const parts = uri.split(":").slice(1).map(encodeURIComponent);
    const path = liked(uri) ? "/collection/tracks" : own ? `/collection/${own[1]}` : list ? `/playlist/${list[1]}` : parts.length > 1 ? `/${parts.join("/")}` : null;
    if (path) service("History")?.push(path);
  };
  const play = async (uri, from) => {
    const asked = [...document.querySelectorAll(".td-pagina [data-uri]")].filter((el) => same(el.dataset.uri, uri));
    const slow = setTimeout(() => { for (const el of asked) el.dataset.espera = ""; }, 120), done = () => { clearTimeout(slow); for (const el of asked) delete el.dataset.espera; };
    setTimeout(done, 8000);
    try {
      const p = player(), st = state();
      if (same(st?.context?.uri, uri)) await (st.isPaused ? p.resume() : p.pause());
      else await p.play({ uri }, { featureIdentifier: from }, {});
    } catch { say("No se pudo reproducir esto."); }
    done(); render();
  };
  // Imagen de una pieza, en el tamano mas cercano al que hace falta.
  const pic = (images, want = 300) => {
    const list = (images || []).filter((i) => i?.url).sort((a, b) => (a.width || 0) - (b.width || 0));
    const url = (list.find((i) => (i.width || 0) >= want) || list.at(-1))?.url || "";
    const [kind, type, ...rest] = url.split(":");
    if (kind === "spotify") return type === "image" ? `https://i.scdn.co/image/${rest[0]}` : type === "mosaic" ? `https://mosaic.scdn.co/300/${rest.join("")}` : "";
    return /^(https|data):/.test(url) ? url : "";
  };

  // ---------- Microfono: muestra u oculta la letra a un lado del disco ----------
  let lyricsOn = true;
  try { lyricsOn = localStorage.getItem("td-letra") !== "no"; } catch {}
  const setLyrics = (on) => { lyricsOn = on; try { localStorage.setItem("td-letra", on ? "si" : "no"); } catch {} render(); };
  document.addEventListener("click", (e) => {
    // Solo los clics de la persona; los que da el tema siguen su camino normal.
    if (!e.isTrusted || !e.target.closest?.(tid("lyrics-button")) || bigView() || document.fullscreenElement) return;
    e.preventDefault(); e.stopPropagation();
    if (onStage() && !panelOpen()) return setLyrics(!lyricsOn);
    if (panelOpen()) press("control-button-queue");
    go("disco"); setLyrics(true);
  }, true);

  // En mis pantallas la portada de la consola lleva al disco, y desde el disco al album. En las demas hace lo de siempre.
  document.addEventListener("click", (e) => {
    if (!e.isTrusted || !e.target.closest?.(tid("cover-art-button")) || bigView() || document.fullscreenElement || !place()) return;
    const at = root.dataset.vista;
    if (!at || at === "pagina") return;
    e.preventDefault(); e.stopPropagation();
    const album = state()?.item?.album?.uri;
    if (at !== "disco") go("disco"); else if (album) visit(album);
  }, true);

  // ---------- Riel ----------
  // Playlists, Tus me gusta y perfil: cabecera de lista que no es de artista ni de album.
  const isList = () => (place() ? /^\/(playlist|collection|user)\//.test(place().pathname) : !!$(`#main-view ${tid("playlist-page")}`));
  const bigOpen = () => !!$(".BKBhMtk7_HSsKiFLJtC_"); // letra grande o vista ampliada de Spotify
  const bigView = () => bigOpen() && !root.dataset.carga;
  const closeBig = () => { if (bigView()) press($(`${tid("lyrics-button")}[data-active="true"]`) ? "lyrics-button" : "cover-art-button"); };
  const icon = (...d) => s("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" }, ...d.map((p) => s("path", { d: p })));
  const item = (label, paths, onclick) => h("button", { type: "button", onclick }, icon(...paths), h("span", {}, label));
  const nav = {
    disco: item("Inicio", ["M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.500a.5.5 0 0 1-.5-.5z"], () => go("disco")),
    buscar: item("Buscar", ["M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13z", "m15.500 15.500 4.500 4.500"], () => {
      closeBig(); if (!place()) view = "otra"; press("browse-button"); render(); setTimeout(() => $(tid("search-input"))?.focus(), 60);
    }),
    biblioteca: item("Biblioteca", ["M5 4v16", "M10 4v16", "m14.500 4.500 5 15"], () => {
      if (service("LibraryAPI") && place()) {
        const known = lib.items.length > 0 && !lib.folder;
        if (where() === "biblioteca") libPage.scrollTop = 0;
        lib.folder = null; lib.at = performance.now();
        go("biblioteca"); loadLib({ keep: known, quiet: known });
      } else organize(root.dataset.biblioteca !== "si");
    }),
    explorar: item("Explorar", ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "m15.500 8.500-2 5-5 2 2-5z"], () => {
      expNative = false;
      if (where() === "explorar") expPage.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" });
      go("explorar");
    }),
  };
  const rail = h("nav", { id: "td-riel", "aria-label": "Tocadiscos" }, ...Object.values(nav));
  const plate = h("span", { class: "td-marcador", "aria-hidden": "true" });
  rail.append(plate);
  let plateOn = null;
  const movePlate = () => {
    const on = Object.values(nav).find((b) => b.hasAttribute("aria-current")) || null;
    if (on === plateOn || (on && !on.offsetHeight)) return;
    const from = plateOn;
    plateOn = on;
    plate.style.opacity = on ? 1 : 0;
    if (!on) return;
    const y0 = from ? from.offsetTop : on.offsetTop, y1 = on.offsetTop, tall = on.offsetHeight;
    plate.style.height = `${tall}px`;
    plate.style.transform = `translateY(${y1}px)`;
    // Se estira hacia su destino y se recoge al llegar.
    if (from) move(plate, [
      { transform: `translateY(${y0}px)`, height: `${tall}px` },
      { transform: `translateY(${Math.min(y0, y1)}px)`, height: `${Math.abs(y1 - y0) + tall}px`, offset: 0.45 },
      { transform: `translateY(${y1}px)`, height: `${tall}px` },
    ], { duration: 420, easing: "cubic-bezier(0.4, 0, 0.1, 1)" });
    move($("svg", on), [{ transform: "scale(0.8)" }, { transform: "scale(1.12)", offset: 0.55 }, { transform: "none" }], { duration: 420, delay: 90, fill: "none" });
  };

  // ---------- Fundas: una pieza de Biblioteca o Explorar ----------
  const PLAY = "M8 5.500v13l10.500-6.500z", PAUSE = ["M8.500 6v12", "M15.500 6v12"];
  const card = (it, from, cls = "td-funda") => {
    const cover = h("span", { class: "td-cubierta" });
    const blank = () => cover.replaceChildren(h("span", { class: "td-vacia" }, it.mark || (liked(it.uri) ? "♥" : "") || (it.name || "?").trim().charAt(0).toUpperCase()));
    if (it.img) { const img = h("img", { alt: "", loading: "lazy", draggable: "false" }); img.addEventListener("error", blank); img.src = it.img; cover.append(img); } else blank();
    const el = h("div", { class: cls, "data-tipo": it.kind || "disco", role: "listitem" },
      h("button", { type: "button", class: "td-abrir", title: it.name, onclick: () => (it.open ? it.open() : visit(it.uri)) },
        cover, h("span", { class: "td-textos" }, h("span", { class: "td-nombre" }, it.name), h("span", { class: "td-detalle" }, /^spotify$/i.test(it.sub || "") ? "" : it.sub || ""))));
    if (it.uri && !it.open) {
      el.dataset.uri = it.uri;
      const go = icon(PLAY), stop = icon(...PAUSE);
      go.classList.add("td-i-poner"); stop.classList.add("td-i-pausa");
      el.append(h("button", { type: "button", class: "td-poner", "aria-label": `Reproducir ${it.name}`, onclick: () => play(it.uri, from) }, go, stop));
    }
    return el;
  };
  // La funda de lo que suena deja salir su disco y lo hace girar.
  let markKey = null;
  const markCards = (force) => {
    const st = state(), key = `${st?.context?.uri}|${st?.isPaused}`;
    if (key === markKey && !force) return;
    markKey = key;
    for (const el of document.querySelectorAll(".td-pagina [data-uri]")) {
      const on = same(st?.context?.uri, el.dataset.uri), v = on ? (st.isPaused ? "pausa" : "si") : "no";
      if (el.dataset.suena === v) continue;
      el.dataset.suena = v;
      el.querySelector(".td-poner")?.setAttribute("aria-label", `${v === "si" ? "Pausar" : "Reproducir"} ${text(el.querySelector(".td-nombre"))}`);
    }
  };
  // La raya de las pestanas es una sola y se desliza de una a otra.
  const underline = (tabs) => requestAnimationFrame(() => {
    const on = tabs.querySelector('[aria-pressed="true"]');
    if (!on?.offsetWidth) return;
    const fresh = tabs.dataset.lista !== "si";
    for (const [k, v] of [["--x", on.offsetLeft], ["--w", on.offsetWidth], ["--y", on.offsetTop + on.offsetHeight - 4]]) tabs.style.setProperty(k, `${v}px`);
    if (fresh) requestAnimationFrame(() => { tabs.dataset.lista = "si"; });
  });
  const notice = h("div", { id: "td-aviso", role: "status" });
  let noticeTimer = 0;
  const say = (t) => { notice.textContent = t; notice.dataset.ver = "si"; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice.dataset.ver = "no"; }, 3500); };

  // ---------- Biblioteca ----------
  const lib = { folder: null, filter: null, sort: null, text: "", items: [], total: 0, seq: 0, busy: false, failed: false, at: -1e9, key: null, tabs: null, wired: false };
  const libTitle = h("h1", {}, "Biblioteca");
  const libBack = h("button", { type: "button", class: "td-volver", "aria-label": "Volver a la biblioteca", hidden: "", onclick: () => { lib.folder = lib.folder?.up || null; libPage.scrollTop = 0; loadLib(); } }, icon("m14.500 6-6 6 6 6"));
  const libFind = h("input", { type: "search", placeholder: "Buscar en tu biblioteca", "aria-label": "Buscar en tu biblioteca", spellcheck: "false" });
  const libTabs = h("div", { class: "td-pestanas", role: "group", "aria-label": "Qué mostrar" });
  const libSort = h("select", { "aria-label": "Orden" });
  const libEdit = h("button", { type: "button", class: "td-placa", onclick: () => organize(root.dataset.biblioteca !== "si") }, "Crear y organizar");
  const libGrid = h("div", { class: "td-estante", role: "list" });
  const libNote = h("div", { class: "td-estado" });
  const libPage = h("section", { id: "td-biblioteca", class: "td-pagina", "aria-label": "Biblioteca", hidden: "" },
    h("header", { class: "td-cabeza" }, h("div", { class: "td-rotulo" }, libBack, libTitle), h("div", { class: "td-util" }, libFind, libEdit)),
    h("div", { class: "td-mandos" }, libTabs, h("label", { class: "td-orden" }, libSort)), libGrid, libNote);
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const libCard = (it) => {
    const type = it.type, round = type === "artist" || type === "author";
    if (type === "folder") {
      const inside = (it.numberOfPlaylists || 0) + (it.numberOfFolders || 0);
      return { name: it.name, kind: "carpeta", mark: String(inside), sub: many(inside, "lista", "listas"), open: () => { lib.folder = { uri: it.uri, name: it.name, up: lib.folder }; libPage.scrollTop = 0; loadLib(); } };
    }
    const sub = round ? (type === "author" ? "Autor" : "Artista")
      : type === "liked-songs" ? (it.numberOfSongs ? many(it.numberOfSongs, "canción", "canciones") : "Tus canciones guardadas")
      : it.artists?.map((a) => a.name).join(", ") || it.owner?.name || it.publisher || it.authorName || it.locationName || "";
    return { uri: it.uri, name: it.name, sub, kind: round ? "artista" : "disco", img: pic(it.images) || (liked(it.uri) ? "https://misc.scdn.co/liked-songs/liked-songs-300.jpg" : "") };
  };
  const dealShelf = (els, delay = 0) => {
    const list = [...els];
    deal(list, [{ opacity: 0, transform: "translateY(34px) rotate(-1.6deg)" }, { opacity: 1, transform: "none" }], { step: 14, delay, duration: 380 });
    // El disco se asoma cuando su funda ya aterrizo.
    deal(list.map((el) => $(".td-cubierta", el)), [{ translate: "0 0" }, {}], { step: 14, delay: delay + 140, duration: 460, pseudoElement: "::before" });
  };
  const paintLib = (data, added) => {
    libTitle.textContent = lib.folder?.name || "Biblioteca";
    libBack.hidden = !lib.folder;
    if (data && !lib.folder && !lib.filter && !lib.text) lib.tabs = data.availableFilters || [];
    const tabs = lib.folder ? [] : [{ id: null, name: "Todo" }, ...(lib.tabs || [])];
    libTabs.replaceChildren(...tabs.map((f) => h("button", { type: "button", "aria-pressed": String(f.id === lib.filter), onclick: () => { lib.filter = f.id; lib.sort = null; libPage.scrollTop = 0; loadLib(); } }, f.name || "")));
    if (data?.availableSortOrders?.length) {
      libSort.replaceChildren(...data.availableSortOrders.map((o) => h("option", { value: o.id }, o.name)));
      libSort.value = data.selectedSortOrder?.id ?? data.availableSortOrders[0].id;
    }
    const key = JSON.stringify(lib.items.map((i) => [i.uri, i.name, i.images?.[0]?.url, i.numberOfPlaylists, i.numberOfSongs]));
    if (key !== lib.key) {
      lib.key = key;
      const make = (l) => l.map((i) => card(libCard(i), "your_library"));
      const cards = make(added || lib.items);
      if (added) libGrid.append(...cards); else libGrid.replaceChildren(...cards);
      markCards(true);
      if (!libPage.hidden && !lib.quiet) dealShelf(cards);
    }
    underline(libTabs);
    libNote.replaceChildren();
    if (lib.failed) libNote.append(lib.items.length ? "No llegó el resto. " : "No llegó tu biblioteca. ", h("button", { type: "button", class: "td-placa", onclick: () => loadLib() }, "Intentar de nuevo"));
    else if (!lib.items.length && lib.busy) libNote.append("Cargando tu biblioteca…");
    else if (!lib.items.length && lib.text) libNote.append(`Nada coincide con «${lib.text}». `, h("button", { type: "button", class: "td-placa", onclick: () => { libFind.value = lib.text = ""; loadLib(); } }, "Borrar búsqueda"));
    else if (!lib.items.length) libNote.append(lib.folder ? "Esta carpeta está vacía." : "Aquí todavía no hay nada. Lo que guardes aparecerá en este estante.");
  };
  const loadLib = async ({ more = false, keep = false, quiet = false } = {}) => {
    const api = service("LibraryAPI");
    if (!api || (more && lib.busy)) return;
    const seq = ++lib.seq;
    lib.busy = true; lib.failed = false;
    if (!more && !keep) { lib.items = []; paintLib(); }
    const offset = more ? lib.items.length : 0;
    let data = null;
    try {
      data = await api.getContents({
        offset, limit: keep ? Math.max(60, lib.items.length) : 60, filters: lib.filter ? [lib.filter] : [],
        ...(lib.text && { textFilter: lib.text }), ...(lib.sort && { sortOrder: lib.sort }), ...(lib.folder && { folderUri: lib.folder.uri }),
        likedSongsInclusionMode: "include-if-not-empty", yourEpisodesInclusionMode: "include-if-not-empty", includeFilePlaylist: true,
      });
    } catch {}
    if (seq !== lib.seq) return;
    lib.busy = false; lib.at = performance.now();
    if (!data) {
      lib.failed = true;
      // Lo que ya estaba cargado se queda; el aviso evita que parezca al dia sin estarlo.
      if (keep && lib.items.length) say("Sin respuesta. Esto es lo último que cargó tu biblioteca.");
      return paintLib();
    }
    const got = (data.items || []).filter((i) => i?.uri && i.name);
    const known = new Set(more ? lib.items.map((i) => i.uri) : []);
    const added = more ? got.filter((i) => !known.has(i.uri)) : null;
    lib.items = more ? [...lib.items, ...added] : got;
    lib.total = data.totalLength || 0; lib.end = !(data.items || []).length || offset + data.items.length >= lib.total;
    lib.quiet = quiet;
    paintLib(data, added);
    if (!lib.wired) {
      lib.wired = true;
      let soonLib = 0;
      const again = () => { lib.at = -1e9; clearTimeout(soonLib); soonLib = setTimeout(() => { if (!libPage.hidden) loadLib({ keep: true, quiet: true }); }, 500); };
      try { for (const type of ["update", "operation_complete", "update_pin"]) api.getEvents().addListener(type, again); } catch {}
    }
  };
  const nearEnd = () => { if (!lib.end && !lib.busy && lib.items.length && libPage.scrollTop + libPage.clientHeight > libPage.scrollHeight - 700) loadLib({ more: true }); };
  libPage.addEventListener("scroll", nearEnd, { passive: true });
  let typing = 0;
  libFind.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(() => { lib.text = libFind.value.trim(); libPage.scrollTop = 0; loadLib({ keep: true }); }, 220); });
  libSort.addEventListener("change", () => { lib.sort = libSort.value; libPage.scrollTop = 0; loadLib(); });
  // La lista propia de Spotify sirve para crear playlists, carpetas y ordenar. Siempre abierta a lo ancho, nunca como tira.
  const narrow = () => !!$(".Root__nav-bar .ucv3dIkkpwrYbvsLWrZE");
  let openedAt = 0, widened = false;
  const resize = () => $(".Root__nav-bar .YYFnbsoFvxpmrh8qJGQy")?.click();
  const organize = (on) => {
    root.dataset.biblioteca = on ? "si" : "no";
    openedAt = performance.now();
    if (on && narrow()) { widened = true; resize(); }
    // Al cerrar queda como la persona la tenia.
    else if (!on && widened) { widened = false; if (!narrow()) resize(); }
    render();
  };

  // ---------- Explorar: lo que Spotify prepara para el Inicio ----------
  const expTabs = h("div", { class: "td-pestanas", role: "group", "aria-label": "Qué mostrar" });
  const expBody = h("div", { class: "td-secciones" }, h("p", { class: "td-estado" }, "Preparando tu música…"));
  const expPage = h("section", { id: "td-explorar", class: "td-pagina", "aria-label": "Explorar", hidden: "" },
    h("header", { class: "td-cabeza" }, h("div", { class: "td-rotulo" }, h("h1", {}, "Explorar"))), h("div", { class: "td-mandos" }, expTabs), expBody);
  const plain = (html) => (html ? new DOMParser().parseFromString(html, "text/html").body.textContent.trim() : "");
  const piece = (raw) => { try { return pieceOf(raw); } catch { return null; } }; // una pieza rara no tumba la pagina
  const pieceOf = ({ content, uri }) => {
    const d = content?.data || {}, id = d.uri || uri || "";
    const src = (o) => pic(o?.sources), names = (l) => (l?.items || []).map((a) => a.profile?.name).filter(Boolean).join(", ");
    const map = {
      Album: () => ({ name: d.name, sub: names(d.artists), img: src(d.coverArt) }),
      Artist: () => ({ name: d.profile?.name, sub: "Artista", img: src(d.visuals?.avatarImage), kind: "artista" }),
      Playlist: () => ({ name: d.name, sub: plain(d.description) || d.ownerV2?.data?.name, img: src(d.images?.items?.[0]) }),
      Track: () => ({ name: d.name, sub: names(d.artists), img: src(d.albumOfTrack?.coverArt) }),
      Podcast: () => ({ name: d.name, sub: d.publisher?.name || "Podcast", img: src(d.coverArt) }),
      Audiobook: () => ({ name: d.name, sub: d.authorsV2?.map((a) => a?.name).join(", ") || "Audiolibro", img: src(d.coverArt) }),
      Episode: () => ({ name: d.name, sub: d.podcastV2?.data?.name || "Episodio", img: src(d.coverArt) }),
      User: () => ({ name: d.displayName || d.name, sub: "Perfil", img: src(d.avatar), kind: "artista" }),
    };
    const out = map[d.__typename]?.() || (liked(id) ? { name: "Tus me gusta", sub: "Tus canciones guardadas", img: "https://misc.scdn.co/liked-songs/liked-songs-300.jpg" } : null);
    return out?.name && id ? { uri: id, ...out } : null;
  };
  const heading = (d) => {
    const who = d?.headerEntity?.data, named = who?.name || who?.profile?.name || "";
    return (d?.title?.transformedLabel || "").replace("{0}", named).trim();
  };
  const SKIP = /Ads|Promotion|Onboarding|FeatureActivation|Banner|Evaluation/;
  const sections = (home) => {
    const out = [];
    for (const sec of home.sectionContainer.sections.items) {
      const type = sec.data?.__typename || "";
      if (SKIP.test(type)) continue;
      const items = (sec.sectionItems?.items || []).map(piece).filter(Boolean);
      if (!items.length) continue;
      if (type === "HomeFeedBaselineSectionData") {
        // Recomendaciones sueltas: Spotify las manda de una en una; aqui van juntas.
        let row = out.find((r) => r.feed);
        if (!row) out.push((row = { feed: true, title: "Elegido para ti", items: [] }));
        row.items.push(...items.filter((i) => !row.items.some((o) => o.uri === i.uri)));
        continue;
      }
      out.push({ quick: type === "HomeShortsSectionData", title: heading(sec.data), items, all: (sec.sectionItems?.totalCount || 0) > items.length && /^spotify:section:/.test(sec.uri || "") ? sec.uri : null });
    }
    return out;
  };
  const shelf = (row) => {
    if (row.quick) return h("section", { class: "td-accesos", role: "list", "aria-label": "Accesos rápidos" }, ...row.items.map((i) => card(i, "home", "td-acceso")));
    const line = h("div", { class: "td-fila", role: "list" }, ...row.items.map((i) => card(i, row.from || "home")));
    const slide = (way) => line.scrollBy({ left: way * line.clientWidth * 0.8, behavior: calm() ? "auto" : "smooth" });
    const back = h("button", { type: "button", class: "td-flecha", "aria-label": "Ver anteriores", onclick: () => slide(-1) }, icon("m14.500 6-6 6 6 6"));
    const next = h("button", { type: "button", class: "td-flecha", "aria-label": "Ver más", onclick: () => slide(1) }, icon("m9.500 6 6 6-6 6"));
    const ends = () => { back.disabled = line.scrollLeft < 4; next.disabled = line.scrollLeft + line.clientWidth > line.scrollWidth - 4; back.hidden = next.hidden = back.disabled && next.disabled; };
    line.addEventListener("scroll", ends, { passive: true });
    new ResizeObserver(ends).observe(line);
    const tools = h("div", { class: "td-util" }, ...(row.all ? [h("button", { type: "button", class: "td-todo", onclick: () => visit(row.all) }, "Ver todo")] : []), back, next);
    return h("section", { class: "td-seccion", "aria-label": row.title || "Recomendado" }, h("header", {}, h("h2", {}, row.title || "Recomendado"), tools), line);
  };
  const homeData = (facet) => {
    let best = null;
    for (const q of queries()) {
      const home = q.state?.data?.home || q.state?.data?.data?.home;
      if (!home?.sectionContainer?.sections?.items?.length) continue;
      let own = "";
      try { own = (/"facet":"([^"]*)"/.exec(JSON.stringify(q.queryKey)) || [])[1] || ""; } catch {}
      if (own === facet && (!best || q.state.dataUpdatedAt > best.at)) best = { home, at: q.state.dataUpdatedAt };
    }
    return best;
  };
  let expKey = null, expSince = null, expNative = false, expOwn = null;
  // Mientras Spotify no entrega recomendaciones, el estante se llena con lo ultimo de la biblioteca.
  const ownRows = () => {
    const api = service("LibraryAPI");
    if (!expOwn && api) {
      expOwn = { rows: [] };
      Promise.resolve().then(() => api.getContents({ offset: 0, limit: 24, filters: [], likedSongsInclusionMode: "include-if-not-empty", includeFilePlaylist: true }))
        .then(({ items }) => { const all = items.filter((i) => i?.uri && i.name && i.type !== "folder").map(libCard); expOwn.rows = [{ quick: true, title: "", items: all.slice(0, 8), from: "your_library" }, { title: "De tu biblioteca", items: all.slice(8), from: "your_library" }].filter((s) => s.items.length); render(); })
        .catch(() => { expOwn = null; });
    }
    return expOwn?.rows || [];
  };
  const retryHome = () => {
    expSince = null; expKey = null;
    for (const c of clients) try { c.refetchQueries({ queryKey: ["home"] }); } catch {}
    render();
  };
  const readExplore = () => {
    const facet = new URLSearchParams(place()?.search || "").get("facet") || "";
    if (expSince?.facet !== facet) expSince = { facet, at: performance.now() };
    const got = homeData(facet), rows = got ? sections(got.home) : [];
    const late = !rows.length && performance.now() - expSince.at > 6000;
    expPage.setAttribute("aria-busy", String(!rows.length && !late));
    if (!rows.length && !late) return;
    const key = rows.length ? `${facet}|${got.at}` : `${facet}|sin|${ownRows().length}`;
    if (key === expKey) return;
    const turned = expKey?.split("|")[0] !== facet || expKey.includes("|sin|") || !expKey;
    expKey = key;
    const chips = (got?.home.homeChips || []).filter((c) => c?.id && c.label?.transformedLabel && c.id !== "wrapped-chip");
    if (rows.length || !expTabs.childElementCount) expTabs.replaceChildren(...(chips.length ? [{ id: "", name: "Todo" }, ...chips.map((c) => ({ id: c.id, name: c.label.transformedLabel }))] : [])
      .map((c) => { const b = h("button", { type: "button", onclick: () => { expPage.scrollTop = 0; go("explorar", c.id ? `?facet=${encodeURIComponent(c.id)}` : ""); } }, c.name); b.dataset.id = c.id; return b; }));
    for (const b of expTabs.children) b.setAttribute("aria-pressed", String(b.dataset.id === facet));
    const missing = rows.length ? [] : [h("div", { class: "td-estado" }, h("span", {}, "Todavía no llegan tus recomendaciones. Mientras tanto, esto es de tu biblioteca."),
      h("button", { type: "button", class: "td-placa", onclick: retryHome }, "Intentar de nuevo"),
      h("button", { type: "button", class: "td-placa", onclick: () => { expNative = true; render(); } }, "Ver la página original"))];
    expBody.replaceChildren(...missing, ...(rows.length ? rows : ownRows()).map(shelf));
    markCards(true);
    underline(expTabs);
    if (turned && !expPage.hidden) enterExplore();
  };
  // Los accesos llegan rodando; cada fila entra por la derecha cuando se llega a ella.
  const seen = typeof IntersectionObserver === "function" && new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); deal(e.target.querySelectorAll(".td-funda"), [{ opacity: 0, transform: "translateX(64px)" }, { opacity: 1, transform: "none" }], { step: 24, duration: 420 }); }
  }, { root: expPage, rootMargin: "0px 0px 40px 0px" });
  const enterExplore = () => {
    deal(expBody.querySelectorAll(".td-acceso .td-cubierta"), [{ opacity: 0, transform: "translateX(-34px) rotate(-200deg) scale(0.7)" }, { opacity: 1, transform: "none" }], { step: 18, duration: 480, delay: 20 });
    deal(expBody.querySelectorAll(".td-acceso .td-textos"), [{ opacity: 0, transform: "translateX(-10px)" }, { opacity: 1, transform: "none" }], { step: 18, duration: 300, delay: 90 });
    if (seen) for (const row of expBody.querySelectorAll(".td-seccion")) { seen.unobserve(row); seen.observe(row); }
  };

  // ---------- Disco ----------
  const marks = Array.from({ length: MARKS }, () => s("line", { class: "td-marca" }));
  const drawMarks = (seedText) => {
    let seed = 7;
    for (const ch of seedText) seed = (seed * 31 + ch.codePointAt(0)) >>> 0;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    let level = 0.4;
    marks.forEach((m, i) => {
      level = level * 0.55 + rnd() * 0.45;
      const swell = 0.5 + 0.5 * Math.sin((i / MARKS) * Math.PI * 6 + (seed % 7));
      const len = 3 + 21 * level * (0.35 + 0.65 * swell);
      const a = Math.PI / 2 + (i / MARKS) * Math.PI * 2;
      const [c, n] = [Math.cos(a), Math.sin(a)];
      for (const [k, v] of Object.entries({ x1: 300 + c * 262, y1: 300 + n * 262, x2: 300 + c * (262 + len), y2: 300 + n * (262 + len) })) m.setAttribute(k, v.toFixed(1));
    });
  };
  const wave = (r, amp, n) => {
    let d = "";
    for (let i = 0; i <= 360; i += 2) {
      const a = (i * Math.PI) / 180, q = r + amp * Math.sin(a * n);
      d += `${i ? "L" : "M"}${(300 + q * Math.cos(a)).toFixed(1)} ${(300 + q * Math.sin(a)).toFixed(1)}`;
    }
    return d + "z";
  };
  const stop = (o, c) => s("stop", { offset: o, "stop-color": c });
  const defs = () => s("defs", {},
    s("linearGradient", { id: "td-m1", x1: 0, x2: 1, y1: 0, y2: 0 }, stop(0, "#4b4d50"), stop(0.22, "#d5d7da"), stop(0.38, "#fafafa"), stop(0.6, "#8c8e92"), stop(1, "#333437")),
    s("linearGradient", { id: "td-m2", x1: 0, x2: 1, y1: 0, y2: 1 }, stop(0, "#f4f5f6"), stop(0.35, "#94969a"), stop(0.65, "#3e4043"), stop(1, "#a9abae")),
    s("radialGradient", { id: "td-m3", cx: 0.36, cy: 0.3, r: 0.8 }, stop(0, "#ffffff"), stop(0.3, "#b9bbbf"), stop(0.72, "#4a4c4f"), stop(1, "#232426")),
    s("linearGradient", { id: "td-m4", x1: 0, x2: 1, y1: 0, y2: 1 }, stop(0, "#eceef0"), stop(0.5, "#6f7175"), stop(1, "#d0d2d5")));
  const spin = s("svg", { class: "td-capa td-giro", viewBox: "0 0 600 600", "aria-hidden": "true" },
    s("path", { d: wave(152, 9, 10), fill: "none", stroke: "#0a0a0b", "stroke-width": 9 }),
    s("path", { d: wave(152, 9, 10), fill: "none", stroke: "url(#td-m4)", "stroke-width": 4.5 }),
    s("path", { d: wave(152, 9, 10), fill: "none", stroke: "#ffffff", "stroke-width": 1, opacity: 0.6 }),
    ...Array.from({ length: 10 }, (_, i) => {
      const a = ((i * 36 + 9) * Math.PI) / 180;
      return s("circle", { cx: (300 + 161 * Math.cos(a)).toFixed(1), cy: (300 + 161 * Math.sin(a)).toFixed(1), r: 4.6, fill: "url(#td-m3)" });
    }));

  // Brazo: pivote en (537,117); la aguja queda a 298 del pivote.
  const tube = "M0 0C0 82 30 122 25 188S-9 246 0 272";
  const lift = s("g", { class: "td-alza" },
    s("rect", { x: -5, y: -58, width: 10, height: 52, fill: "url(#td-m1)" }),
    s("rect", { x: -19, y: -74, width: 38, height: 40, rx: 6, fill: "url(#td-m1)" }),
    ...[-66, -60, -54, -48, -42].map((y) => s("line", { x1: -19, x2: 19, y1: y, y2: y, stroke: "#2b2c2e", "stroke-width": 1, opacity: 0.55 })),
    s("path", { d: tube, fill: "none", stroke: "#1d1e20", "stroke-width": 12.500, "stroke-linecap": "round" }),
    s("path", { d: tube, fill: "none", stroke: "#77797d", "stroke-width": 10, "stroke-linecap": "round" }),
    s("path", { d: tube, fill: "none", stroke: "#c6c8cb", "stroke-width": 6, "stroke-linecap": "round" }),
    s("path", { d: tube, fill: "none", stroke: "#ffffff", "stroke-width": 2.200, "stroke-linecap": "round", transform: "translate(-1.500 0)" }),
    s("g", { transform: "translate(0 268) rotate(16)" },
      s("path", { d: "M13 14c12 1 17 7 19 15", fill: "none", stroke: "#b5b7ba", "stroke-width": 3, "stroke-linecap": "round" }),
      s("rect", { x: -8, y: -8, width: 16, height: 14, rx: 2, fill: "#3a3b3e" }),
      s("path", { d: "M-12 4h24l3 34a4 4 0 0 1-4 4h-22a4 4 0 0 1-4-4z", fill: "url(#td-m2)" }),
      s("rect", { x: -9, y: 13, width: 18, height: 22, rx: 2, fill: "#1a1b1c" }),
      s("circle", { cx: -4, cy: 18, r: 1.600, fill: "#d8dadd" }), s("circle", { cx: 4, cy: 18, r: 1.600, fill: "#d8dadd" })));
  const layer = (cls, ...kids) => s("svg", { class: `td-capa ${cls}`, viewBox: "0 0 600 600", "aria-hidden": "true" }, ...kids);
  const atPivot = (...kids) => s("g", { transform: "translate(537 117)" }, ...kids);
  // El brazo va en una capa suya entre la base y la tapa: asi gira sin volver a dibujarse.
  const armBase = layer("td-base", defs(), atPivot(s("circle", { r: 45, fill: "#0c0c0d", opacity: 0.6, cy: 5 }), s("circle", { r: 42, fill: "url(#td-m2)" }), s("circle", { r: 37, fill: "#242527" })));
  const arm = layer("td-brazo", atPivot(lift));
  const armCap = layer("td-tapa", atPivot(s("circle", { r: 25, fill: "url(#td-m3)" }), s("circle", { r: 15, fill: "url(#td-m2)" }), s("circle", { r: 6, fill: "#1b1c1d" })));
  // Los discos de las paginas usan la misma onda y el mismo brazo que el de Inicio, como imagenes.
  const asUrl = (box, ...nodes) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${nodes.map((n) => new XMLSerializer().serializeToString(n)).join("")}</svg>`)}")`;
  const shade = s("path", { d: tube, transform: "translate(530 131)", fill: "none", stroke: "#000", "stroke-width": 13, "stroke-linecap": "round", opacity: 0.32 });
  root.style.setProperty("--td-onda", asUrl("59.5 59.5 481 481", defs(), ...spin.children));
  root.style.setProperty("--td-brazo", asUrl("0 0 600 600", defs(), shade, ...armBase.querySelectorAll(":scope > g"), arm, armCap));
  const ringLayer = s("svg", { class: "td-capa", viewBox: "0 0 600 600", "aria-hidden": "true" }, ...marks);
  // El disco grande y el de la barra son el mismo: al salir de Inicio baja a la barra y al volver sale de ella.
  let shown = null, shownAt = 0, leaving = null, holdArm = 0;
  const onStage = () => shown === true;
  const flight = () => {
    const a = disc.getBoundingClientRect(), b = $(".main-nowPlayingBar-left .main-nowPlayingWidget-coverArt")?.getBoundingClientRect();
    if (!a.width || !b?.width) return "scale(0.9)";
    return `translate(${(b.x + b.width / 2 - a.x - a.width / 2).toFixed(1)}px, ${(b.y + b.height / 2 - a.y - a.height / 2).toFixed(1)}px) scale(${(b.width / (a.width * 0.832)).toFixed(3)})`;
  };
  const rest = (ms) => { holdArm = performance.now() + ms; setTimeout(() => render(), ms + 20); };
  const showStage = (on, cut) => {
    if (on === shown) return;
    const first = shown === null;
    shown = on; shownAt = performance.now();
    stage.toggleAttribute("inert", !on);
    for (const a of stage.getAnimations({ subtree: true })) if (a.id === "td-escena") a.cancel();
    leaving = null;
    delete stage.dataset.sale;
    if (!on && (first || cut || calm() || stage.hidden)) { stage.hidden = true; return; }
    if (on) {
      stage.hidden = false;
      if (calm()) return;
      rest(first ? 700 : 480);
      move(disc, [{ transform: first ? "scale(0.94)" : flight(), opacity: first ? 0 : 0.35 }, { opacity: 1, offset: 0.3 }, { transform: "none", opacity: 1 }], { id: "td-escena", duration: first ? 700 : 480 });
      move(column, [{ opacity: 0, transform: "translateX(28px)" }, { opacity: 1, transform: "none" }], { id: "td-escena", duration: 380, delay: 120 });
      move(next, [{ opacity: 0, transform: "translateY(22px)" }, { opacity: 1, transform: "none" }], { id: "td-escena", duration: 360, delay: 170 });
      return;
    }
    stage.dataset.sale = "si";
    move(column, [{ opacity: 1 }, { opacity: 0, transform: "translateX(18px)" }], { id: "td-escena", duration: 150, easing: IN, fill: "both" });
    move(next, [{ opacity: 1 }, { opacity: 0 }], { id: "td-escena", duration: 120, easing: IN, fill: "both" });
    const trip = (leaving = move(disc, [{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: flight(), opacity: 0 }], { id: "td-escena", duration: 320, easing: "cubic-bezier(0.5, 0, 0.15, 1)", fill: "both" }));
    trip.onfinish = () => { if (leaving !== trip) return; leaving = null; stage.hidden = true; delete stage.dataset.sale; for (const a of stage.getAnimations({ subtree: true })) if (a.id === "td-escena") a.cancel(); };
  };

  const art = h("img", { alt: "", class: "td-giro", hidden: "" });
  const title = h("span", { class: "td-titulo" });
  const artist = h("span", { class: "td-artista" });
  const record = h("span", { class: "td-plato" }, h("span", { class: "td-vinilo" }), spin, h("span", { class: "td-etiqueta" }, h("span", { class: "td-portada" }, art), title, artist));
  const disc = h("button", { type: "button", class: "td-disco", onclick: () => press("control-button-playpause") },
    ringLayer, h("span", { class: "td-aro" }), record, armBase, arm, armCap);
  const tape = h("span", { class: "td-cinta" });
  const lyric = h("div", { class: "td-letra" }, tape);
  const grow = h("button", { type: "button", class: "td-ampliar", "aria-label": "Ver la letra en grande", title: "Ver la letra en grande", onclick: () => press("lyrics-button") }, icon("M14 4h6v6", "M20 4l-7 7", "M10 20H4v-6", "M4 20l7-7"));
  const hint = h("p", { class: "td-nota", hidden: "" });
  const column = h("div", { class: "td-columna", role: "region", "aria-label": "Letra" }, lyric, hint, grow);
  const nextImg = h("img", { alt: "", onerror: () => { nextImg.hidden = true; } });
  const nextTitle = h("span");
  const nextArtist = h("span");
  const next = h("button", { type: "button", class: "td-siguiente", onclick: () => press("control-button-skip-forward") }, nextImg, h("div", {}, nextTitle, nextArtist), icon("M6 5.500v13l9.500-6.500z", "M18.500 5.500v13"));
  const center = h("div", { class: "td-centro" }, disc, column);
  const stage = h("section", { id: "td-escena", "aria-label": "Sonando ahora" }, center, next);

  // ---------- Datos ----------
  const seconds = (t) => {
    const p = t.replace("-", "").split(":").map(Number);
    return p.length > 1 && p.every(Number.isFinite) ? p.reduce((a, b) => a * 60 + b, 0) : null;
  };
  const TITLE = `.main-nowPlayingBar-left :is(${tid("context-item-link")}, ._HCEBnkRixXjSjsqOty7, ${tid("context-item-info-title")})`;
  const REST = -11; // grados: el brazo descansa fuera del disco
  let lastPos = "", movedAt = 0, playing = null, length = 0, armAt = 1e9, songKey = null, lyricKey = null, nextKey = null, lit = -1;

  const readSong = (b) => {
    const it = state()?.item;
    const name = it?.name || text(b && $(TITLE, b));
    const who = it?.name && it.artists?.length ? it.artists.map((a) => a.name).filter(Boolean) : b ? [...b.querySelectorAll(`.main-nowPlayingBar-left :is(${tid("now-playing-widget-v2-byline")} .KEPa1U4SJx48lR38bc8x, ${tid("context-item-info-artist")})`)].map(text).filter(Boolean) : [];
    const by = [...new Set(who)].join(", ") || text(b && $(`.main-nowPlayingBar-left :is(${tid("now-playing-widget-v2-byline")}, ${tid("context-item-info-subtitles")})`, b));
    const key = `${name}|${by}`;
    if (key === songKey) return;
    const turnOver = songKey !== null && songKey !== "|" && name && onStage() && performance.now() - shownAt > 900 && !calm();
    songKey = key;
    const write = () => {
      title.textContent = name || "Elige una canción";
      artist.textContent = by;
      const long = name.length;
      title.style.setProperty("--talla", long > 44 ? 0.036 : long > 26 ? 0.043 : 0.054);
      drawMarks(key);
    };
    flip?.cancel(); flip = null;
    if (!turnOver) return write();
    // Lado A, lado B: se levanta la aguja, el disco se voltea y la portada nueva aparece del otro lado.
    rest(980);
    raise(1700);
    const half = (flip = record.animate([{ transform: "none" }, { transform: "rotateY(90deg) scale(0.97)" }], { duration: 300, delay: 260, easing: IN, fill: "both" }));
    half.onfinish = () => {
      write(); flip = null; readArt(bar());
      half.cancel();
      move(record, [{ transform: "rotateY(-90deg) scale(0.97)" }, { transform: "none" }], { duration: 560 });
      marks.forEach((m, i) => move(m, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 420, delay: i * 3 }));
    };
  };
  let flip = null;
  const readPlay = (b) => {
    const raw = text(b && $(tid("playback-position"), b));
    const now = Date.now();
    if (raw !== lastPos) { if (lastPos) movedAt = now; lastPos = raw; }
    const shape = (b && $(`${tid("control-button-playpause")} svg path`, b)?.getAttribute("d")) || "";
    const st = state();
    const on = typeof st?.isPaused === "boolean" ? !st.isPaused : /^m(2\.7|5\.7) /i.test(shape) ? true : /^m(3 1\.7|7\.05)/i.test(shape) ? false : now - movedAt < 1700;
    if (on === playing) return;
    const first = playing === null;
    playing = on;
    clock.at = performance.now();
    root.dataset.sonando = on ? "si" : "no";
    disc.setAttribute("aria-label", on ? "Pausar" : "Reproducir");
    if (!first && onStage()) raise(1400);
  };
  // Se levanta, viaja (la transicion de .td-brazo) y vuelve a bajar.
  const raise = (duration) => {
    if (calm()) return;
    const down = { transform: "scale(1)", filter: "drop-shadow(-7px 13px 7px rgba(0,0,0,.6))" };
    const up = { transform: "scale(1.05)", filter: "drop-shadow(-18px 28px 13px rgba(0,0,0,.42))" };
    lift.getAnimations().forEach((a) => a.cancel());
    lift.animate([{ ...down, offset: 0 }, { ...up, offset: 0.2 }, { ...up, offset: 0.76 }, { ...down, offset: 1 }], { duration, easing: "ease-in-out" });
  };
  // Portada: la misma imagen de la barra, en su version grande si existe.
  let artKey = null;
  const readArt = (b) => {
    const small = (b && $(".main-nowPlayingBar-left img", b)?.src) || "";
    if (small === artKey || flip) return;
    artKey = small;
    art.hidden = !small;
    stage.dataset.portada = small ? "si" : "no";
    if (!small) { art.removeAttribute("src"); return; }
    art.onerror = () => { art.onerror = null; art.src = small; };
    art.src = small.replace(/(ab67616d0000)(?:4851|1e02)/, "$1b273");
  };
  const readTime = (b) => {
    const rawEnd = text(b && $(tid("playback-duration"), b));
    const pos = seconds(text(b && $(tid("playback-position"), b))), end = seconds(rawEnd);
    const exact = Number(state()?.duration) || 0;
    const total = exact || (end === null || pos === null ? 0 : (rawEnd.startsWith("-") ? pos + end : end) * 1000);
    const p = total ? Math.min(1, Math.max(0, nowMs()) / total) : 0;
    length = total;
    // De la orilla (radio 225) al final del surco (radio 172), sin tapar el titulo.
    const r = 225 - 53 * p;
    const turn = total && playing && performance.now() > holdArm ? 52.3 - (2 * Math.asin(r / 597) * 180) / Math.PI : REST;
    // Pasos pequenos y espaciados: si se moviera en cada pulso, la animacion volveria a empezar sin llegar nunca.
    if (Math.abs(turn - armAt) > 0.2) { arm.classList.toggle("fuera", turn === REST); armAt = turn; arm.style.transform = `rotate(${turn.toFixed(2)}deg)`; }
    const count = Math.round(p * MARKS);
    if (count !== lit) { marks.forEach((m, i) => m.classList.toggle("on", i < count)); lit = count; }
  };
  // La fila y los dispositivos se abren en el panel derecho de Spotify.
  const panelOpen = () => !!$(".Root__right-sidebar aside") && (!!$(`${tid("now-playing-bar")} ${tid("control-button-queue")}[data-active="true"]`) || !!$(".Root__right-sidebar aside.m4TmApIY0qm039aWEtuk"));
  // El segundo exacto, con la misma cuenta que hace Spotify. El reloj de la barra solo es respaldo.
  const clock = { sec: null, at: 0 };
  const readClock = (b) => {
    const sec = seconds(text(b && $(tid("playback-position"), b)));
    if (sec !== clock.sec) { clock.sec = sec; clock.at = performance.now(); }
  };
  const nowMs = () => {
    const st = state();
    if (typeof st?.positionAsOfTimestamp === "number") {
      const runs = !st.isPaused && !st.isBuffering && st.hasContext !== false;
      return Math.min(st.positionAsOfTimestamp + (runs ? (Date.now() - st.timestamp) * (st.speed ?? 1) : 0), Number(st.duration) || Infinity);
    }
    return clock.sec === null ? -1 : clock.sec * 1000 + (playing ? Math.min(990, performance.now() - clock.at) : 0);
  };
  const lineAt = (starts, ms) => { let at = -1; for (let i = 0; i < starts.length && starts[i] <= ms; i++) at = i; return at; };

  // La cancion actual, tal como la conoce el reproductor.
  const trackUri = (b) => {
    const it = state()?.item;
    if (it?.uri) return it.uri;
    const name = text(b && $(TITLE, b));
    return name && climb($(`.main-nowPlayingBar-left ${tid("cover-art-button")}`, b), (p) => (p.item?.name === name && /^spotify:/.test(p.item.uri || "") ? p.item.uri : null), 60);
  };
  const lookup = (uri) => {
    let none = false;
    for (const q of queries()) {
      const [kind, k] = Array.isArray(q.queryKey) ? q.queryKey : [];
      if (kind === "lyrics" && k?.uri === uri && q.state?.data) return q.state.data;
      if (kind === "useLyricsAvailability" && k === uri && q.state?.data === false) none = true;
    }
    return none ? { hasLyrics: false } : null;
  };
  // Se pide igual que la pide Spotify, con su propio servicio. Un fallo se intenta otra vez, no mas.
  const fetched = new Map();
  const fetchLyric = (uri) => {
    const had = fetched.get(uri), build = service("RequestBuilder"), it = state()?.item;
    if (had?.wait || had?.data || (had && (had.tries > 1 || performance.now() - had.at < 1500))) return true;
    const image = pic(it?.images, 600), id = uri.split(":")[2];
    if (!build || !image || it?.uri !== uri) return !!had;
    const slot = { wait: true, tries: (had?.tries || 0) + 1, at: performance.now(), data: null };
    fetched.set(uri, slot);
    if (fetched.size > 60) fetched.delete(fetched.keys().next().value);
    const end = (data) => { Object.assign(slot, { wait: false, at: performance.now(), data }); render(); };
    const line = ({ startTimeMs, words }) => ({ start: Number(startTimeMs) || 0, text: words || "" });
    Promise.resolve().then(() => build.build().withHost("https://spclient.wg.spotify.com/color-lyrics/v2").withPath(`/track/${encodeURIComponent(id)}/image/${encodeURIComponent(image)}`)
      .withQueryParameters({ format: "json", vocalRemoval: false }).withEndpointIdentifier("/track/{trackId}").send())
      .then(({ body }) => {
        const l = body.lyrics;
        end({ hasLyrics: true, isTimeSynced: /^(LINE|SYLLABLE)_SYNCED$/.test(l.syncType), lyrics: l.lines.map(line), previewLines: (l.previewLines || []).map(line), capStatus: l.capStatus });
      })
      .catch((e) => end(e?.status === 404 ? { hasLyrics: false } : null));
    return true;
  };
  // Respaldo si ese servicio no esta: se abre su letra sin mostrarla y se vuelve a cerrar. Una vez por cancion.
  let asked = null;
  const askLyric = (uri) => {
    const button = $(tid("lyrics-button"));
    if (asked === uri || !button || button.disabled || button.dataset.active === "true" || bigOpen() || document.fullscreenElement) return;
    asked = uri;
    root.dataset.carga = "si";
    button.click();
    const began = performance.now();
    let closing = 0;
    const timer = setInterval(() => {
      const past = performance.now() - began;
      if (!closing && !lookup(uri) && past < 5000) return;
      if (bigOpen() && past - closing > 700) { closing = past; press($(`${tid("lyrics-button")}[data-active="true"]`) ? "lyrics-button" : "home-button"); return; }
      if (bigOpen() && past < 9000) return;
      clearInterval(timer);
      delete root.dataset.carga;
      render();
    }, 120);
  };

  // Letra a un lado del disco: una cinta que sube con la cancion.
  let song = { mode: "nada", starts: [], els: [] }, lyricAt = null, since = { uri: null, at: 0 }, handAt = -1e9, handY = 0;
  const HINT = {
    aproximada: "Esta letra no trae tiempos, así que sube aproximada. Toca la línea que está sonando para ajustarla.",
    fija: "Con tu cuenta solo se puede ver este fragmento.",
  };
  const silent = (w) => !/[\p{L}\p{N}]/u.test(w || "");
  // Las pausas de la cancion se ven como tres puntos que se van llenando; varias seguidas cuentan como una.
  const arrange = (lines, starts) => {
    const out = [];
    if (starts.length && starts[0] > 4000 && !silent(lines[0])) out.push({ text: "", start: 0 });
    lines.forEach((w, i) => { const quiet = silent(w); if (!(quiet && out.length && !out.at(-1).text)) out.push({ text: quiet ? "" : w.trim(), start: starts[i] }); });
    while (!starts.length && out.length && !out.at(-1).text) out.pop();
    return out;
  };
  const putLyric = (key, mode, lines, starts = []) => {
    if (key === lyricKey) return;
    lyricKey = key;
    const rows = mode === "aviso" || mode === "nada" ? lines.map((w) => ({ text: w })) : arrange(lines, starts);
    song = {
      mode, starts: starts.length ? rows.map((x) => x.start) : [], pin: null, size: rows.map((x) => x.text.length + 8),
      els: rows.map((x) => (x.text ? h("span", {}, x.text) : h("span", { class: starts.length ? "td-pausa" : "td-hueco", "aria-hidden": "true" }, h("i"), h("i"), h("i")))),
    };
    lyricAt = null; handAt = -1e9;
    tape.replaceChildren(...song.els);
    lyric.dataset.modo = mode;
    lyric.dataset.fijada = "no";
    column.hidden = mode === "nada";
    grow.hidden = !["sincronizada", "aproximada", "fija"].includes(mode);
    hint.hidden = !HINT[mode];
    hint.textContent = HINT[mode] || "";
    center.dataset.letra = mode === "nada" ? "no" : "si";
    // Al aparecer se coloca de una vez en su linea; solo despues se desliza.
    moveLyric(true);
    const near = Math.max(0, (lyricAt ?? 0) - 2);
    if (onStage() && !stage.hidden) song.els.slice(near, near + 10).forEach((el, i) => move(el, [{ opacity: 0, translate: "0 24px" }, { opacity: 1, translate: "0 0" }], { duration: 560, delay: 60 + i * 45 }));
  };
  // "de": como llega la cinta a su sitio. salto = sin deslizar; mano = con la rueda; linea = una por una.
  const shift = (y, how) => { handY = y; tape.dataset.paso = how; tape.style.setProperty("--y", `${y.toFixed(1)}px`); };
  const readLyric = (b, panel) => {
    if (panel || !lyricsOn || songKey === "|") return putLyric("nada", "nada", []);
    const uri = trackUri(b), id = uri || songKey;
    if (since.uri !== id) since = { uri: id, at: performance.now() };
    if (uri && !/^spotify:track:/.test(uri)) return putLyric(`${id}|sin`, "aviso", ["Esto no tiene letra"]);
    const data = uri && (lookup(uri) || fetched.get(uri)?.data);
    if (data) {
      // Si Spotify limita la letra de la cuenta, se respeta: solo la muestra.
      const capped = data.capStatus === "CAPPED";
      const list = (capped ? (data.previewLines || []).slice(0, 4) : data.lyrics) || [];
      if (data.hasLyrics === false || !list.length) return putLyric(`${id}|sin`, "aviso", ["Esta canción no tiene letra"]);
      const timed = data.isTimeSynced && list.some((l) => l.start > 0);
      const mode = capped ? "fija" : timed ? "sincronizada" : "aproximada";
      return putLyric(`${id}|${mode}|${list.length}`, mode, list.map((l) => l.text || ""), timed ? list.map((l) => l.start) : []);
    }
    const wait = performance.now() - since.at;
    // Un momento de espera: muchas veces Spotify ya la esta pidiendo y no hace falta pedirla dos veces.
    const last = fetched.get(uri), spent = last && !last.wait && !last.data && last.tries > 1;
    const asking = uri && !spent && (wait < 300 || fetchLyric(uri));
    if (!asking) {
      if ($(tid("lyrics-button"))?.disabled !== false && wait > 2500) return putLyric(`${id}|sin`, "aviso", ["Esta canción no tiene letra"]);
      if (!uri && wait > 4000) return putLyric(`${id}|falla`, "aviso", ["No se pudo cargar la letra"]);
      if (uri && wait > 1500) askLyric(uri);
      if (uri && asked === uri && !root.dataset.carga) return putLyric(`${id}|falla`, "aviso", ["No se pudo cargar la letra"]);
    }
    putLyric(`${id}|espera`, "aviso", ["Buscando la letra…"]);
  };
  // Sin tiempos: se reparte la cancion segun lo larga que es cada linea, a partir del punto que marco la persona.
  const guess = (ms) => {
    const end = Math.max(length * 0.96, 1), pin = song.pin || { line: 0, ms: length * 0.05 };
    const after = ms >= pin.ms, from = after ? pin.line : 0, to = after ? song.size.length : pin.line;
    const span = after ? end - pin.ms : pin.ms;
    let left = song.size.slice(from, to).reduce((a, n) => a + n, 0) * Math.min(1, Math.max(0, (after ? ms - pin.ms : ms) / Math.max(span, 1)));
    for (let i = from; i < to; i++) { if (left < song.size[i]) return i + left / song.size[i]; left -= song.size[i]; }
    return Math.max(0, to - 0.01);
  };
  const LEAD = 120; // la linea se enciende un instante antes, para que ya se lea al sonar
  const moveLyric = (force) => {
    if (column.hidden || !onStage() || !song.els.length) return;
    const free = performance.now() - handAt > 3500;
    let at = 0, part = null;
    if (song.starts.length) at = lineAt(song.starts, nowMs() + LEAD);
    else if (song.mode === "aproximada") { part = guess(nowMs()); at = Math.floor(part); }
    if (at === lyricAt && !force && part === null && handAt < 0) return;
    const last = lyricAt;
    if (at !== lyricAt || force) {
      const lights = song.starts.length > 0 || song.pin;
      song.els.forEach((el, i) => {
        const c = !lights ? "" : i === at ? "on" : i < at ? "ya" : "", kind = el.childElementCount ? (song.starts.length ? "td-pausa " : "td-hueco ") : "";
        if (el.className !== kind + c) el.className = kind + c;
        // Las de abajo salen un instante despues, como tiradas por un hilo.
        const lag = String(Math.min(7, Math.max(0, i - at + 1)));
        if (el.style.getPropertyValue("--d") !== lag) el.style.setProperty("--d", lag);
        if (i === at && kind && song.starts.length) {
          const span = (song.starts[at + 1] ?? length) - song.starts[at];
          el.style.setProperty("--dura", `${Math.max(600, span)}ms`);
          el.style.setProperty("--va", `${Math.max(0, nowMs() - song.starts[at])}ms`);
        }
      });
    }
    lyricAt = at;
    if (!free) return;
    const back = handAt > 0;
    if (back) handAt = -1e9;
    const el = song.els[Math.max(0, at)], still = song.mode === "fija" || song.mode === "aviso";
    const into = part === null || song.pin ? 0.5 : part - at;
    shift(still ? 0 : lyric.clientHeight * 0.42 - el.offsetTop - el.offsetHeight * into, back || last === null || (force && last === at) || Math.abs(at - last) > 6 ? (last === null ? "salto" : "mano") : part !== null && !song.pin ? "suave" : "linea");
  };
  // La rueda deja leer a mano; a los pocos segundos vuelve a la linea que suena.
  lyric.addEventListener("wheel", (e) => {
    if (song.mode !== "sincronizada" && song.mode !== "aproximada") return;
    e.preventDefault();
    handAt = performance.now();
    shift(Math.min(lyric.clientHeight * 0.42, Math.max(lyric.clientHeight * 0.42 - tape.offsetHeight, handY - e.deltaY)), "mano");
  }, { passive: false });
  tape.addEventListener("click", (e) => {
    const i = song.els.indexOf(e.target.closest(".td-cinta > span"));
    if (i < 0) return;
    if (song.mode === "sincronizada") { try { player()?.seekTo(song.starts[i]); } catch {} }
    else if (song.mode === "aproximada") { song.pin = { line: i, ms: nowMs() }; lyric.dataset.fijada = "si"; }
    else return;
    handAt = -1e9; lyricAt = null;
    setTimeout(() => moveLyric(true), song.mode === "sincronizada" ? 150 : 0);
  });
  // Se recoloca si cambia el marco o si el texto se acomoda distinto (tipografia recien cargada, ventana).
  const fit = new ResizeObserver(() => moveLyric(true));
  fit.observe(lyric);
  fit.observe(tape);

  // Letra grande (microfono): marca la linea que suena y la mantiene al centro.
  let big = { first: null, count: 0, starts: [], els: [], at: null }, touched = 0;
  for (const type of ["wheel", "touchmove", "pointerdown"]) document.addEventListener(type, (e) => { if (big.first && scroller(big.first)?.contains(e.target)) touched = performance.now(); }, { capture: true, passive: true });
  const scroller = (el) => {
    for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement)
      if (p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
    return null;
  };
  const moveBig = () => {
    const els = [...document.querySelectorAll(tid("lyrics-line"))].filter((l) => !l.closest(tid("lyrics-npv-section")));
    if (!els.length) { big.first = null; return; }
    if (els[0] !== big.first || els.length !== big.count) {
      const starts = els.map((el) => { for (let f = fiberOf(el), i = 0; f && i < 6; f = f.return, i++) if (typeof f.memoizedProps?.start === "number") return f.memoizedProps.start; return null; });
      big = { first: els[0], count: els.length, els, starts, at: null, synced: starts.every((n) => n !== null) && starts.some((n) => n > 0) };
    }
    if (!big.synced) return;
    const at = lineAt(big.starts, nowMs());
    // React puede rehacer una linea al avanzar: se vuelven a marcar siempre las del DOM actual.
    els.forEach((el, i) => { const v = i === at ? "on" : i < at ? "ya" : "luego"; if (el.dataset.td !== v) el.dataset.td = v; });
    if (at === big.at) return;
    const fresh = big.at === null;
    const jump = fresh || Math.abs(at - big.at) > 4;
    big.at = at;
    if (at < 0 || (!fresh && performance.now() - touched < 4000)) return;
    const box = scroller(els[at]);
    if (!box) return;
    const a = els[at].getBoundingClientRect(), z = box.getBoundingClientRect();
    box.scrollTo({ top: box.scrollTop + a.top + a.height / 2 - z.top - z.height * 0.45, behavior: jump || calm() ? "auto" : "smooth" });
  };
  const readNext = () => {
    const up = (state()?.nextItems || []).find((i) => i?.name && !/^spotify:(ad|delimiter)/.test(i.uri || ""));
    const row = !up && $(".Root__right-sidebar .QbpLj6PfiE38KRYPiy6m")?.nextElementSibling || null;
    const leaves = row ? [...row.querySelectorAll("*")].filter((e) => !e.childElementCount && text(e).length > 1 && !e.closest("button, svg")).map(text) : [];
    const [name = "", by = ""] = up ? [up.name, up.artists?.map((a) => a.name).join(", ") || up.show?.name || ""] : [...new Set(leaves)];
    const src = up ? pic(up.images, 64) : (row && $("img", row)?.src) || "";
    const key = `${src}|${name}|${by}`;
    if (key === nextKey) return;
    nextKey = key;
    next.hidden = !name;
    nextImg.hidden = !src;
    if (src) nextImg.src = src;
    nextTitle.textContent = name;
    nextArtist.textContent = by;
    if (onStage()) [nextImg, nextTitle, nextArtist].forEach((el, i) => move(el, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 200 + i * 50 }));
    next.setAttribute("aria-label", `Pasar a la siguiente: ${name}`);
  };

  // ---------- Pagina abierta (album, lista, cancion, artista, podcast) ----------
  // Avisa al estilo si esa pagina es la que suena, le da su portada al disco y reparte sus canciones una vez.
  const KINDS = { playlist: 1, album: 1, artist: 1, track: 1, show: 1, episode: 1, user: 1 };
  const pageUri = () => {
    const [, kind, id] = (place()?.pathname || "").split("/");
    return kind === "collection" && /^(tracks|your-episodes|local-files)$/.test(id) ? `spotify:collection:${id}` : KINDS[kind] && id ? `spotify:${kind}:${id}` : null;
  };
  let sleeve = "", dealtAt = null, dealtSince = 0, dealtRows = null, dealtN = 0;
  // Al elegir algo, su portada se levanta de donde estaba y viaja hasta el centro del disco.
  const SOURCES = ".td-funda, .td-acceso, .main-card-cardContainer, [data-encore-id='listRow']";
  let trip = null;
  const drop = (ms = 160) => {
    const gone = trip;
    if (!gone) return;
    trip = null; clearTimeout(gone.late);
    const fade = gone.ghost.animate([{ opacity: 0 }], { duration: ms, fill: "forwards" });
    fade.onfinish = () => gone.ghost.remove();
  };
  document.addEventListener("click", (e) => {
    const from = e.isTrusted && !calm() && !e.metaKey && !e.ctrlKey && e.target.closest?.(SOURCES);
    if (!from || e.target.closest(`${tid("play-button")}, .td-tocar, .main-card-PlayButtonContainer, [aria-haspopup]`)) return;
    const img = $("img", from), r = img?.getBoundingClientRect();
    if (!(r?.width > 20) || img.hidden) return;
    drop(0);
    const round = getComputedStyle(img).borderRadius;
    const ghost = h("img", { class: "td-vuelo", alt: "", src: img.currentSrc || img.src, style: `left:${r.x}px;top:${r.y}px;width:${r.width}px;height:${r.height}px;border-radius:${round}` });
    document.body.append(ghost);
    ghost.animate([{ transform: "none" }, { transform: "translateY(-6px) scale(1.05)" }], { duration: 140, easing: OUT, fill: "forwards" });
    const was = place()?.pathname;
    trip = { ghost, r, round, late: setTimeout(() => (place()?.pathname === was ? drop() : (trip && (trip.ghost.animate([{ rotate: "0deg" }, { rotate: "360deg" }], { duration: 2400, iterations: 2 }), trip.ghost.style.borderRadius = "50%", trip.late = setTimeout(drop, 3200)))), 350) };
  }, true);
  // Casi todas traen su portada aparte; en artista el disco es un dibujo del estilo y el brazo (KKKW) marca su sitio.
  const HOLDER = ".main-entityHeader-container .main-entityHeader-imageContainer", DRAWN = ".main-entityHeader-container .KKKWT8vE7_jQKyn8CkSy";
  // El disco entra rodando; si la portada viene volando, la etiqueta espera a que llegue.
  const enterDisc = (box, drawn) => {
    const wrap = box.parentElement, label = $(".main-entityHeader-image, .profile-editImage-imageContainer", box);
    const parts = drawn ? ["::before", "::after"].map((pseudoElement) => (frames, opts) => move(wrap, frames, { ...opts, pseudoElement })) : [(f, o) => move(box, f, o), (f, o) => move(label, f, o)];
    move($(".main-entityHeader-headerText", wrap), [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 140 });
    move($("#main-view .main-actionBar-ActionBarRow"), [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 200 });
    if (trip && !calm()) {
      const { ghost, r } = trip, b = box.getBoundingClientRect(), side = b.width * (drawn ? 0.44 : 0.53);
      const to = `translate(${(b.x + b.width / 2 - r.x - r.width / 2).toFixed(1)}px, ${(b.y + b.height / 2 - r.y - r.height / 2).toFixed(1)}px) scale(${(side / r.width).toFixed(3)}, ${(side / r.height).toFixed(3)})`;
      clearTimeout(trip.late);
      trip.late = setTimeout(drop, 900);
      ghost.animate([{ transform: "translateY(-6px) scale(1.05)", borderRadius: trip.round }, { borderRadius: "50%", offset: 0.45 }, { transform: to, borderRadius: "50%" }], { duration: 460, easing: "cubic-bezier(0.5, 0, 0.1, 1)", fill: "forwards" }).onfinish = () => drop(130);
      parts[1]([{ opacity: 0 }, { opacity: 1 }], { duration: 130, delay: 430 });
      parts[0]([{ scale: "0.86", opacity: 0 }, { scale: "1", opacity: 1 }], { duration: 440 });
    } else {
      const roll = [{ translate: "-46% 0", rotate: "-150deg", opacity: 0 }, { opacity: 1, offset: 0.35 }, { translate: "0 0", rotate: "0deg", opacity: 1 }];
      parts[0](roll, { duration: 760 });
      if (drawn) { parts[1](roll, { duration: 760 }); move(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 420 }); }
    }
  };
  let tall = 0, discAt = null, groove = 0;
  const readPage = () => {
    const main = $("#main-view"), uri = pageUri(), st = state();
    const on = !!uri && (same(st?.context?.uri, uri) || st?.item?.uri === uri);
    root.dataset.pagina = on ? "suena" : "no";
    root.dataset.buscar = /^\/(search|genre)/.test(place()?.pathname || "") ? "si" : "no";
    if (!main) return;
    const room = $(".main-view-container__scroll-node", main)?.clientHeight || 0;
    if (room && room !== tall) { tall = room; main.style.setProperty("--td-alto", `${room}px`); }
    if (on && st?.duration) {
      const turn = 52.3 - (2 * Math.asin((225 - 53 * Math.min(1, Math.max(0, nowMs()) / st.duration)) / 597) * 180) / Math.PI;
      if (Math.abs(turn - groove) > 0.4) { groove = turn; main.style.setProperty("--td-surco", `${turn.toFixed(1)}deg`); }
    }
    const holder = uri ? $(HOLDER, main) || $(DRAWN, main) : null;
    if (!uri) discAt = null;
    else if (holder && discAt !== uri) { discAt = uri; enterDisc(holder, !holder.matches(HOLDER)); }
    const img = uri ? $(".main-entityHeader-image img, img.main-entityHeader-image, .main-entityHeader-headerText a img", main) : null;
    const photo = uri && !img ? /url\(["']?(.+?)["']?\)/.exec($(tid("background-image"), main)?.style.backgroundImage || "")?.[1] : "";
    const src = img?.currentSrc || img?.src || photo || "";
    if (src !== sleeve || (src && !main.style.getPropertyValue("--td-portada"))) {
      sleeve = src;
      src ? main.style.setProperty("--td-portada", `url("${src.replace(/["\\\n]/g, encodeURIComponent)}")`) : main.style.removeProperty("--td-portada");
    }
    const spot = place()?.pathname || null;
    if (spot !== dealtAt) { dealtAt = spot; dealtSince = performance.now(); dealtRows = null; dealtN = 0; }
    if (!uri || !dealtSince) return;
    // Spotify dibuja la lista en dos o tres tandas: se toman las de los primeros instantes y ninguna mas al bajar.
    const now = performance.now(), rows = [...main.querySelectorAll(tid("tracklist-row"))].filter((el) => !dealtRows?.has(el));
    if (rows.length) {
      dealtRows ||= Object.assign(new WeakSet(), { at: now });
      if (now - dealtRows.at < 220) {
        deal(rows, [{ opacity: 0, transform: "translateX(-26px)" }, { opacity: 1, transform: "none" }], { step: 18, delay: 60 + Math.max(0, dealtN * 18 - (now - dealtRows.at)), max: 14, duration: 340 });
        for (const el of rows) dealtRows.add(el);
        dealtN += rows.length;
      }
    }
    if (now - (dealtRows?.at ?? dealtSince) > (dealtRows ? 220 : 4000)) dealtSince = 0;
  };

  // Al cambiar de cancion, el disquito de la consola da la vuelta y el nombre entra de lado.
  let onDeck = null, way = 1;
  const swapDisc = (b) => {
    const uri = state()?.item?.uri || null, before = onDeck;
    if (uri === before) return;
    onDeck = uri;
    if (!before || !uri || !b) return;
    move($(".main-nowPlayingWidget-coverArt", b), [{ transform: `perspective(300px) rotateY(${-180 * way}deg) scale(0.8)` }, { transform: "none" }], { duration: 620 });
    move($(".main-trackInfo-overlay, .main-trackInfo-container", b), [{ opacity: 0, transform: `translateX(${22 * way}px)` }, { opacity: 1, transform: "none" }], { duration: 420, delay: 90 });
    way = 1;
  };
  // Cada boton responde al tocarlo; los de reproducir sueltan ademas un aro.
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("button");
    if (!b || b.disabled || calm()) return;
    const kind = b.dataset.testid || "";
    if (kind === "control-button-skip-back") way = -1; else if (kind === "control-button-skip-forward") way = 1;
    if (b.closest("#td-riel") || b.matches(".td-abrir")) return;
    const box = b.getBoundingClientRect(), art = $("svg", b);
    const push = kind === "control-button-skip-back" ? -5 : kind === "control-button-skip-forward" ? 5 : 0;
    if (art && box.width < 90) art.animate(push ? [{ translate: "0 0" }, { translate: `${push}px 0`, offset: 0.35 }, { translate: "0 0" }] : [{ scale: "0.72" }, { scale: "1.16", offset: 0.5 }, { scale: "1" }], { duration: 340, easing: OUT });
    if (!/play/.test(kind) && !b.matches(".td-poner")) return;
    const d = Math.min(box.width, box.height), ring = h("i", { class: "td-pulso", style: `left:${box.x + (box.width - d) / 2}px;top:${box.y + (box.height - d) / 2}px;width:${d}px;height:${d}px` });
    document.body.append(ring);
    ring.animate([{ transform: "none", opacity: 0.8 }, { transform: "scale(1.7)", opacity: 0 }], { duration: 520, easing: OUT, fill: "forwards" }).onfinish = () => ring.remove();
  }, true);
  // Al abrir la app, la consola sube y el riel entra por su lado. Una sola vez.
  let opened1 = false;
  const curtain = (b) => {
    if (opened1 || !b) return;
    opened1 = true;
    move(b, [{ transform: "translateY(120%)" }, { transform: "none" }], { duration: 760, delay: 120 });
    deal(rail.querySelectorAll("button"), [{ opacity: 0, transform: "translateX(-40px)" }, { opacity: 1, transform: "none" }], { step: 60, delay: 260, duration: 480 });
  };
  // Menus, avisos y panel sin el nombre de la marca. Los nombres de canciones, listas y artistas no se tocan.
  const unbrand = () => {
    for (const zone of document.querySelectorAll('[role="menu"], [role="dialog"], [role="tooltip"], dialog[open], .Root__right-sidebar aside, [data-testid="settings-page"]')) {
      const walk = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); ) {
        if (!n.nodeValue.includes("Spotify") || n.parentElement.closest('a, input, textarea, [data-testid="tracklist-row"]')) continue;
        n.nodeValue = n.nodeValue.replace(/Spotify Connect/g, "Conexión").replace(/ (?:en|de|con) Spotify\b/g, "").replace(/Spotify/g, "la app").replace(/^la app/, "La app");
      }
    }
  };

  // ---------- Pintar ----------
  const mark = (el, on, attr = "aria-current", yes = "page") => (on ? el.setAttribute(attr, yes) : el.removeAttribute(attr));
  const arrive = (page) => {
    move($("h1", page), [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], { duration: 320 });
    for (const [i, el] of [$(".td-util", $(".td-cabeza", page)), $(".td-mandos", page)].entries()) move(el, [{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: 30 + i * 30 });
  };
  const render = () => {
    const top = $(".Root__top-container");
    if (!top) return;
    for (const el of [rail, stage, libPage, expPage, notice]) if (el.parentNode !== top) top.append(el);
    const full = !!document.fullscreenElement || bigView();
    const at = where(), panel = panelOpen();
    const show = at === "disco" && !full;
    const shelves = at === "biblioteca" && !full;
    if (at !== "explorar") expNative = false;
    const explore = at === "explorar" && !full && !!place() && !expNative;
    showStage(show, full);
    if (libPage.hidden === shelves) {
      libPage.hidden = !shelves;
      if (shelves) {
        libPage.scrollTop = lib.scroll || 0;
        arrive(libPage); underline(libTabs); dealShelf(libGrid.children, 30);
        if (performance.now() - lib.at > 20000) loadLib({ keep: lib.items.length > 0, quiet: lib.items.length > 0 });
      }
    }
    const opened = explore && expPage.hidden;
    if (expPage.hidden === explore) expPage.hidden = !explore;
    if (explore) readExplore();
    if (opened) { expPage.scrollTop = expPage.last || 0; arrive(expPage); underline(expTabs); enterExplore(); }
    if (shelves) nearEnd();
    if (shelves || explore) markCards();
    // La lista de Spotify solo acompana a la Biblioteca, y si no cabe a lo ancho se quita.
    if (root.dataset.biblioteca === "si" && ((place() && at !== "biblioteca") || (narrow() && performance.now() - openedAt > 900))) return organize(false);
    const editing = root.dataset.biblioteca === "si";
    libEdit.setAttribute("aria-pressed", String(editing));
    root.dataset.vista = show ? "disco" : shelves ? "biblioteca" : explore ? "explorar" : "pagina";
    root.dataset.disco = show ? "si" : "no";
    root.dataset.panel = panel ? "si" : "no";
    root.dataset.letra = show && lyricsOn && !panel ? "si" : "no";
    root.dataset.lista = isList() ? "si" : "no";
    $("#main-view")?.toggleAttribute("inert", show || shelves || explore);
    $(".Root__right-sidebar")?.toggleAttribute("inert", (show || shelves || explore) && !panel);
    mark(nav.disco, at === "disco");
    mark(nav.explorar, at === "explorar");
    mark(nav.biblioteca, at === "biblioteca" || (!place() && editing));
    mark(nav.buscar, place() ? /^\/(search|genre)/.test(place().pathname) : at === "otra" && !!$(`#main-view [data-testid*="search"], #searchPage`));
    movePlate();
    const b = bar();
    readPlay(b); readClock(b); readPage(); swapDisc(b); curtain(b); unbrand();
    if (!show) return;
    readSong(b); readArt(b); readTime(b); readLyric(b, panel); readNext();
  };
  for (const [page, save] of [[libPage, (y) => { lib.scroll = y; }], [expPage, (y) => { expPage.last = y; }]]) page.addEventListener("scroll", () => { if (!page.hidden) save(page.scrollTop); }, { passive: true });

  let queued = false;
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render(); }); } };
  const watched = new Map();
  let lazy = 0;
  const later = () => { if (dealtSince) return soon(); if (!lazy) lazy = setTimeout(() => { lazy = 0; soon(); }, 220); };
  const watch = (sel, react, opts) => {
    const el = $(sel);
    if (el && watched.get(sel) !== el) { watched.set(sel, el); new MutationObserver(react).observe(el, { childList: true, subtree: true, ...opts }); }
  };
  const tick = () => {
    watch("#main-view", later);
    watch(tid("now-playing-bar"), soon, { attributes: true, attributeFilter: ["data-active", "d"], characterData: true });
    render();
  };
  document.addEventListener("fullscreenchange", soon);
  new MutationObserver(() => requestAnimationFrame(unbrand)).observe(document.body, { childList: true });
  // El reproductor y la navegacion avisan en cuanto algo cambia; el pulso de medio segundo es el respaldo.
  let wired = false;
  const wire = () => {
    if (wired || !player() || !place()) return;
    wired = true;
    try { player().getEvents().addListener("update", soon); } catch {}
    try { service("History").listen(soon); } catch {}
  };
  let warmed = 0;
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 3000 }) : (f) => setTimeout(f, 200);
  const warm = () => {
    if (!wired || warmed === 3) return;
    if (!(warmed & 1)) { warmed |= 1; if (!lib.items.length && !lib.busy) idle(() => { if (!lib.items.length && !lib.busy) loadLib({ quiet: true }); }); }
    else if (!(warmed & 2) && !expKey && homeData("")) { warmed |= 2; idle(() => { if (!expKey) { readExplore(); if (!expKey) expSince = null; } }); }
    else if (expKey) warmed |= 2;
  };
  tick();
  // Con la ventana tapada o minimizada se revisa muy de vez en cuando; en pausa la letra, menos.
  let beat = 0, away = 0;
  setInterval(() => { if (document.hidden && away++ % 8) return; wire(); tick(); warm(); }, 500);
  setInterval(() => { if (!document.hidden && (playing || beat++ % 5 === 0)) moveLyric(); }, 80);
  setInterval(() => { if (!document.hidden) moveBig(); }, 200);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) soon(); });
})();
