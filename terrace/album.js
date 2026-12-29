const query = () => new URLSearchParams(location.search);
const getKey = (e) =>
  e.metaKey ||
  e.ctrlKey ||
  e.altKey ||
  e.shiftKey ||
  e.target.closest?.(
    "input,textarea,select,[contenteditable=true],[role=dialog],.float-panel",
  );
const choose = (items, skip) => {
  const options = items.filter((x) => x !== skip);
  return options.length
    ? options[Math.floor(Math.random() * options.length)]
    : items[0];
};
const jump = (y) => window.scrollTo({ top: y, behavior: "instant" });
const navigate = (url) =>
  window.swup?.navigate ? window.swup.navigate(url) : location.assign(url);
const note = (k, v) => {
  try {
    sessionStorage.setItem("terrace:" + k, v);
  } catch {}
};
const recall = (k) => {
  try {
    return sessionStorage.getItem("terrace:" + k);
  } catch {
    return null;
  }
};
class RiverAlbum extends HTMLElement {
  connectedCallback() {
    if (this.booted) return;
    this.booted = true;
    this.abort = new AbortController();
    const on = (el, type, fn, opts = {}) =>
      el.addEventListener(type, fn, { ...opts, signal: this.abort.signal });
    const $ = (s) => this.querySelector(s),
      all = (s) => [...this.querySelectorAll(s)];
    const labels = this.dataset;
    const gallery = $(".tr-days"),
      cinema = $(".tr-theatre"),
      cover = $(".tr-shot img"),
      reel = $(".tr-reel"),
      title = $(".tr-caption h2"),
      quote = $(".tr-caption p"),
      meta = $(".tr-caption .tr-meta"),
      read = $(".tr-read");
    const rows = all(".tr-days .tr-entry"),
      films = [...$(".tr-works").content.querySelectorAll(".tr-entry")],
      thumbs = all(".tr-reel button");
    const dialog = $("dialog"),
      preview = dialog.querySelector("img"),
      counter = dialog.querySelector("output");
    const params = query(),
      target = [...rows, ...films].find(
        (el) => el.dataset.id === params.get("item"),
      );
    let pos = Math.max(0, films.indexOf(target)),
      active = false,
      slide = 0,
      pages = [],
      oldY = 0;
    const setUrl = () => {
      const url = new URL(location.href);
      url.searchParams.delete("item");
      if (active) {
        url.searchParams.set("view", "screening");
        url.searchParams.set("item", films[pos].dataset.id);
      } else {
        url.searchParams.delete("view");
      }
      history.replaceState(history.state, "", url);
    };
    function refresh() {
      const row = films[pos],
        img = row.querySelector(".tr-photo img");
      const href = new URL(
        row.querySelector(".tr-link").getAttribute("href"),
        location.origin,
      );
      href.searchParams.set("from", "screening");
      read.href = href.href;
      $(".tr-frame").hidden = !img;
      if (img) {
        cover.src = img.getAttribute("src");
        cover.alt = img.alt;
      }
      gallery
        .closest("river-album")
        .style.setProperty(
          "--light",
          img ? 'url("' + encodeURI(cover.src) + '")' : "none",
        );
      const parts = row.querySelector(".tr-meta").cloneNode(true);
      meta.replaceChildren(...parts.childNodes);
      title.textContent = row.querySelector("h2").textContent;
      quote.textContent = row.querySelector(".tr-copy p")?.textContent || "";
      quote.hidden = !quote.textContent;
      const n = JSON.parse(row.dataset.images).length;
      $(".tr-shot").setAttribute(
        "aria-label",
        n > 1 ? labels.all.replace("{count}", n) : labels.enlarge,
      );
      if (n > 1) {
        const count = document.createElement("span");
        count.textContent = labels.count.replace("{count}", n);
        meta.append(document.createElement("i"), count);
      }
      thumbs.forEach((t, i) => {
        if (pos === i) t.setAttribute("aria-current", "true");
        else t.removeAttribute("aria-current");
      });
      const current = thumbs[pos];
      reel.scrollLeft +=
        current.getBoundingClientRect().left -
        reel.getBoundingClientRect().left -
        (reel.clientWidth - current.offsetWidth) / 2;
    }
    const onScroll = () =>
      this.toggleAttribute("data-scrolled", window.scrollY > 40);
    function switchMode(next, at, initial = false) {
      if (next && !films.length) return;
      if (!initial && !active && next) oldY = window.scrollY;
      if (at >= 0) pos = at;
      active = next;
      gallery.hidden = active;
      cinema.hidden = !active;
      $("[data-shuffle]").hidden = (active ? films : rows).length < 2;
      const root = gallery.closest("river-album");
      root.toggleAttribute("data-cinema", active);
      all("[data-switch]").forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String((button.dataset.switch === "screening") === active),
        ),
      );
      if (active) refresh();
      if (!initial) {
        setUrl();
        jump(active ? 0 : oldY);
      }
      onScroll();
    }
    function step(d) {
      pos = (pos + d + films.length) % films.length;
      refresh();
      setUrl();
    }
    function changePhoto(d) {
      slide = (slide + d + pages.length) % pages.length;
      preview.src = pages[slide][0];
      preview.alt = pages[slide][1];
      dialog
        .querySelectorAll("[data-slide],output")
        .forEach((el) => (el.hidden = pages.length < 2));
      counter.value = slide + 1 + " / " + pages.length;
    }
    function open(kind) {
      const scene = $(".tr-art");
      pages =
        kind === "art"
          ? [[scene.src, scene.alt]]
          : JSON.parse(films[pos].dataset.images);
      slide = 0;
      changePhoto(0);
      dialog.showModal();
    }
    function remember(row) {
      note("id", row.dataset.id);
      note("offset", row.getBoundingClientRect().top);
      note("scroll", active ? oldY : scrollY);
    }
    function shuffle() {
      if ((active ? films : rows).length < 2) return;
      if (active) {
        pos = films.indexOf(choose(films, films[pos]));
        refresh();
        setUrl();
      } else {
        const r = choose(rows, target);
        note("id", "");
        navigate(r.querySelector("a").href);
      }
    }
    on(this, "click", (e) => {
      const a = e.target.closest("a");
      if (a && !getKey(e)) {
        const row = active ? films[pos] : a.closest(".tr-entry");
        if (row) remember(row);
        return;
      }
      const b = e.target.closest("button,[data-zoom]");
      if (!b) {
        if (e.target === preview || e.target === dialog) dialog.close();
        return;
      }
      const d = b.dataset;
      if (b.hasAttribute("disabled")) return;
      if ("zoom" in d) open(d.zoom);
      if ("slide" in d) changePhoto(Number(d.slide));
      if ("close" in d) dialog.close();
      if ("switch" in d && active !== (d.switch === "screening"))
        switchMode(d.switch === "screening");
      if ("step" in d) step(Number(d.step));
      if ("film" in d) {
        const i = films.findIndex((el) => el.dataset.id === d.film);
        if (active) {
          pos = i;
          refresh();
          setUrl();
        } else {
          switchMode(true, i);
          $('[data-switch="screening"]').focus({ preventScroll: true });
        }
      }
      if ("shuffle" in d) shuffle();
      if ("top" in d)
        window.scrollTo({
          top: 0,
          behavior: matchMedia("(prefers-reduced-motion:reduce)").matches
            ? "instant"
            : "smooth",
        });
    });
    on(window, "scroll", onScroll, { passive: true });
    on(document, "keydown", (e) => {
      if (
        getKey(e) ||
        e.defaultPrevented ||
        document.querySelector("dialog[open]:not(.tr-view)")
      )
        return;
      const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (dialog.open) {
        if (dir) {
          e.preventDefault();
          changePhoto(dir);
        }
        return;
      }
      if (active && dir) {
        e.preventDefault();
        step(dir);
      }
      if (active && e.key === "Escape") switchMode(false);
      if (e.key.toLowerCase() === "r") shuffle();
    });
    let touch;
    for (const el of [$(".tr-shot"), dialog]) {
      on(
        el,
        "touchstart",
        (e) => {
          touch = e.touches.length === 1 ? e.touches[0] : null;
        },
        { passive: true },
      );
      on(
        el,
        "touchend",
        (e) => {
          if (!touch) return;
          const dx = e.changedTouches[0].clientX - touch.clientX,
            dy = e.changedTouches[0].clientY - touch.clientY;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 2) {
            if (el === dialog) changePhoto(dx < 0 ? 1 : -1);
            else step(dx < 0 ? 1 : -1);
          }
          touch = null;
        },
        { passive: true },
      );
    }
    const screen = target
      ? films.includes(target)
      : (params.get("view") === "screening" || !rows.length) &&
        films.length > 0;
    switchMode(Boolean(screen), pos, true);
    if (screen) oldY = Math.max(0, Number(recall("scroll")) || 0);
    if (target && !screen) {
      const restore = () => {
        if (!this.isConnected || active) return;
        const desired =
          recall("id") === target.dataset.id ? Number(recall("offset")) : 96;
        let y = 0;
        for (let el = target; el; el = el.offsetParent) y += el.offsetTop;
        jump(y - Math.max(75, Math.min(innerHeight * 0.7, desired)));
      };
      requestAnimationFrame(() => requestAnimationFrame(restore));
      on(document, "swup:visit:end", restore, { once: true });
    }
  }
  disconnectedCallback() {
    this.abort?.abort();
    this.booted = false;
  }
}
if (!customElements.get("river-album"))
  customElements.define("river-album", RiverAlbum);
// The reader is also reached by Swup. Its actions must be rebound when a visit replaces main.
let reader;
function syncReader() {
  const el = document.querySelector(".pianke-reader");

  if (reader === el) return;
  reader = el;
  if (!el) return;
  const from = el.dataset.view === "screening" ? "screening" : "album";
  const id = el.dataset.id;
  const url = new URL("/pianke/", location.origin);
  url.searchParams.set("view", from);
  url.searchParams.set("item", id);
  el.querySelector("#pianke-back-link").href = url.href;
  const more = JSON.parse(el.dataset.otherUrls || "[]");
  function withMode(path) {
    const u = new URL(path, location.origin);
    u.searchParams.set("from", from);
    u.searchParams.set(
      "item",
      decodeURIComponent(u.pathname.split("/").filter(Boolean).pop()),
    );
    return u.href;
  }
  for (const a of el.querySelectorAll(".nav-side a")) a.href = withMode(a.href);
  const random = el.querySelector("#pianke-random-jump");
  if (random)
    random.onclick = () => {
      if (more.length) navigate(withMode(choose(more)));
    };
}
document.addEventListener("keydown", (e) => {
  if (
    !reader?.isConnected ||
    getKey(e) ||
    e.defaultPrevented ||
    document.querySelector("dialog[open],.fancybox__container")
  )
    return;
  const direction =
    e.key === "ArrowLeft"
      ? ".nav-side:first-child a"
      : e.key === "ArrowRight"
        ? ".nav-side:last-child a"
        : e.key.toLowerCase() === "r"
          ? "#pianke-random-jump"
          : null;
  if (direction) {
    e.preventDefault();
    reader.querySelector(direction)?.click();
  }
});
document.addEventListener("swup:page:view", syncReader);
document.addEventListener("swup:content:replace", syncReader);
syncReader();
// Swup's smooth scroll can outlive the page transition and undo an item restore.
function localScroll() {
  window.swup.hooks.before("visit:start", (visit) => {
    const to = new URL(visit.to.url, location.origin);
    if (to.pathname.startsWith("/pianke/")) {
      visit.scroll.animate = false;
      if (
        to.pathname === "/pianke/" &&
        to.searchParams.has("item") &&
        to.searchParams.get("view") !== "screening"
      )
        visit.scroll.reset = false;
    }
  });
}
if (window.swup?.hooks) localScroll();
else document.addEventListener("swup:enable", localScroll, { once: true });
