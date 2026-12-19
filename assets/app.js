(() => {
  const UI_TEXT = {
    tr: {
      searchPlaceholder: "Arşivde ara (ör. Honda, Yamaha, TÜİK)…",
      showEmpty: "Boş bölümleri göster",
      hideEmpty: "Boş bölümleri gizle",
      archiveBanner: (d) => `ARŞİV: ${d} tarihli bülteni görüntülüyorsunuz.`,
      backLatest: "Son sayıya dön",
      updated: (ts) => `Son indeks: ${ts}`,
      noResults: "Eşleşen haber bulunamadı.",
      loadError: "Bülten verisi yüklenemedi.",
    },
    en: {
      searchPlaceholder: "Search archive (e.g. Honda, Yamaha)…",
      showEmpty: "Show empty sections",
      hideEmpty: "Hide empty sections",
      archiveBanner: (d) => `ARCHIVE: Viewing the ${d} edition.`,
      backLatest: "Back to latest",
      updated: (ts) => `Last indexed: ${ts}`,
      noResults: "No matching stories found.",
      loadError: "Could not load bulletin data.",
    },
    jp: {
      searchPlaceholder: "アーカイブ検索（例: Honda, Yamaha）…",
      showEmpty: "空のセクションを表示",
      hideEmpty: "空のセクションを隠す",
      archiveBanner: (d) => `アーカイブ：${d} 号を表示しています。`,
      backLatest: "最新号へ戻る",
      updated: (ts) => `最終更新: ${ts}`,
      noResults: "該当する記事が見つかりませんでした。",
      loadError: "データを読み込めませんでした。",
    },
  };

  const state = {
    lang: localStorage.getItem("mb-lang") || "tr",
    theme: localStorage.getItem("mb-theme") || "light",
    fontScale: parseFloat(localStorage.getItem("mb-font-scale") || "1"),
    showEmpty: false,
    days: [],
    latest: null,
    currentDate: null,
    cache: new Map(),
    searchIndex: null,
  };

  const el = {
    content: document.getElementById("content"),
    dateSelect: document.getElementById("dateSelect"),
    archiveBanner: document.getElementById("archiveBanner"),
    archiveBannerText: document.getElementById("archiveBannerText"),
    backLatestBtn: document.getElementById("backLatestBtn"),
    catNav: document.getElementById("catNav"),
    searchInput: document.getElementById("searchInput"),
    searchResults: document.getElementById("searchResults"),
    toggleEmptyBtn: document.getElementById("toggleEmptyBtn"),
    themeBtn: document.getElementById("themeBtn"),
    fontUp: document.getElementById("fontUp"),
    fontDown: document.getElementById("fontDown"),
    updatedStamp: document.getElementById("updatedStamp"),
    logoHome: document.getElementById("logoHome"),
    lightbox: document.getElementById("lightbox"),
    lightboxImg: document.getElementById("lightboxImg"),
    lightboxClose: document.getElementById("lightboxClose"),
  };

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    el.themeBtn.textContent = state.theme === "dark" ? "☀" : "☾";
    localStorage.setItem("mb-theme", state.theme);
  }

  function applyFontScale() {
    const clamped = Math.min(1.3, Math.max(0.85, state.fontScale));
    state.fontScale = Number(clamped.toFixed(2));
    document.documentElement.style.setProperty("--font-scale", String(state.fontScale));
    localStorage.setItem("mb-font-scale", String(state.fontScale));
  }

  function applyLangButtons() {
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === state.lang);
    });
    const t = UI_TEXT[state.lang] || UI_TEXT.tr;
    el.searchInput.placeholder = t.searchPlaceholder;
    el.backLatestBtn.textContent = t.backLatest;
    el.toggleEmptyBtn.textContent = state.showEmpty ? t.hideEmpty : t.showEmpty;
    el.toggleEmptyBtn.setAttribute("aria-pressed", String(state.showEmpty));
  }

  function populateDateSelect() {
    el.dateSelect.innerHTML = "";
    [...state.days].reverse().forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d;
      opt.textContent = d;
      el.dateSelect.appendChild(opt);
    });
    if (state.currentDate) el.dateSelect.value = state.currentDate;
  }

  function updateUrl(dateStr) {
    const url = new URL(window.location.href);
    if (dateStr === state.latest) {
      url.searchParams.delete("date");
    } else {
      url.searchParams.set("date", dateStr);
    }
    window.history.replaceState({}, "", url.toString());
  }

  function updateBanner() {
    const t = UI_TEXT[state.lang] || UI_TEXT.tr;
    const isArchive = state.currentDate && state.latest && state.currentDate !== state.latest;
    el.archiveBanner.hidden = !isArchive;
    if (isArchive) {
      el.archiveBannerText.textContent = t.archiveBanner(state.currentDate);
    }
  }

  function enhanceRenderedContent() {
    el.catNav.innerHTML = "";
    const sections = el.content.querySelectorAll("section");
    sections.forEach((sec, idx) => {
      const h2 = sec.querySelector("h2");
      const hasArticles = sec.querySelectorAll("article").length > 0;
      const isEmpty = !hasArticles;
      sec.classList.toggle("is-empty", isEmpty);
      sec.classList.toggle("hide-empty", isEmpty && !state.showEmpty);
      if (h2) {
        const id = `sec-${idx}`;
        sec.id = id;
        if (!isEmpty || state.showEmpty) {
          const pill = document.createElement("a");
          pill.className = "cat-pill";
          pill.href = `#${id}`;
          pill.textContent = h2.textContent.trim();
          el.catNav.appendChild(pill);
        }
      }
    });

    el.content.querySelectorAll("article img").forEach((img) => {
      img.addEventListener("click", () => {
        el.lightboxImg.src = img.src;
        el.lightboxImg.alt = img.alt || "";
        el.lightbox.hidden = false;
      });
    });

    el.content.querySelectorAll("a[href^='http']").forEach((a) => {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    });
  }

  async function fetchEdition(dateStr) {
    if (state.cache.has(dateStr)) return state.cache.get(dateStr);
    const resp = await fetch(`b/${dateStr}.json`, { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    state.cache.set(dateStr, data);
    return data;
  }

  async function renderDate(dateStr) {
    state.currentDate = dateStr;
    if (el.dateSelect.value !== dateStr) el.dateSelect.value = dateStr;
    updateUrl(dateStr);
    updateBanner();

    try {
      const data = await fetchEdition(dateStr);
      const html = (data.panes && (data.panes[state.lang] || data.panes.tr)) || "";
      el.content.innerHTML = html;
      enhanceRenderedContent();
    } catch (err) {
      const t = UI_TEXT[state.lang] || UI_TEXT.tr;
      el.content.innerHTML = `<div class="loading">${t.loadError}</div>`;
    }
  }

  async function ensureSearchIndex() {
    if (state.searchIndex) return state.searchIndex;
    const resp = await fetch("b/search-index.json", { cache: "no-store" });
    if (!resp.ok) return [];
    const payload = await resp.json();
    state.searchIndex = payload.items || [];
    return state.searchIndex;
  }

  async function runSearch(query) {
    const q = query.trim().toLowerCase();
    if (q.length < 2) {
      el.searchResults.hidden = true;
      el.searchResults.innerHTML = "";
      return;
    }

    const items = await ensureSearchIndex();
    const matches = items
      .filter(
        (it) =>
          (it.title || "").toLowerCase().includes(q) ||
          (it.brand || "").toLowerCase().includes(q) ||
          (it.category || "").toLowerCase().includes(q) ||
          (it.excerpt || "").toLowerCase().includes(q)
      )
      .slice(0, 15);

    el.searchResults.innerHTML = "";
    if (matches.length === 0) {
      const empty = document.createElement("div");
      empty.className = "search-item";
      empty.textContent = (UI_TEXT[state.lang] || UI_TEXT.tr).noResults;
      el.searchResults.appendChild(empty);
    } else {
      matches.forEach((m) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "search-item";
        btn.innerHTML = `<div class="search-item-meta">${m.date} · ${m.category} · ${m.brand}</div><div class="search-item-title">${m.title}</div>`;
        btn.addEventListener("click", () => {
          el.searchResults.hidden = true;
          el.searchInput.value = "";
          renderDate(m.date);
        });
        el.searchResults.appendChild(btn);
      });
    }
    el.searchResults.hidden = false;
  }

  async function init() {
    applyTheme();
    applyFontScale();
    applyLangButtons();

    try {
      const resp = await fetch("b/index.json", { cache: "no-store" });
      if (!resp.ok) throw new Error("index.json okunamadı");
      const index = await resp.json();
      state.days = Array.isArray(index.days) ? index.days : [];
      state.latest = index.latest || state.days[state.days.length - 1];
      if (index.updated_at) {
        const t = UI_TEXT[state.lang] || UI_TEXT.tr;
        el.updatedStamp.textContent = t.updated(index.updated_at.slice(0, 10));
      }
    } catch (err) {
      el.content.innerHTML = `<div class="loading">${(UI_TEXT[state.lang] || UI_TEXT.tr).loadError}</div>`;
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const reqDate = params.get("date");
    const initialDate = reqDate && state.days.includes(reqDate) ? reqDate : state.latest;
    populateDateSelect();
    if (initialDate) {
      await renderDate(initialDate);
    }
  }

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.lang = btn.dataset.lang;
      localStorage.setItem("mb-lang", state.lang);
      applyLangButtons();
      if (state.currentDate) renderDate(state.currentDate);
    });
  });

  el.dateSelect.addEventListener("change", () => renderDate(el.dateSelect.value));
  el.backLatestBtn.addEventListener("click", () => {
    if (state.latest) renderDate(state.latest);
  });
  el.logoHome.addEventListener("click", (e) => {
    if (state.latest) {
      e.preventDefault();
      renderDate(state.latest);
    }
  });
  el.toggleEmptyBtn.addEventListener("click", () => {
    state.showEmpty = !state.showEmpty;
    applyLangButtons();
    enhanceRenderedContent();
  });
  el.themeBtn.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme();
  });
  el.fontUp.addEventListener("click", () => {
    state.fontScale += 0.08;
    applyFontScale();
  });
  el.fontDown.addEventListener("click", () => {
    state.fontScale -= 0.08;
    applyFontScale();
  });

  let searchTimer = null;
  el.searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => runSearch(el.searchInput.value), 160);
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-wrap")) {
      el.searchResults.hidden = true;
    }
  });

  el.lightboxClose.addEventListener("click", () => (el.lightbox.hidden = true));
  el.lightbox.addEventListener("click", (e) => {
    if (e.target === el.lightbox) el.lightbox.hidden = true;
  });

  init();
})();
