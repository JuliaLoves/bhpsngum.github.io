(function () {
  "use strict";

  const container = document.querySelector("#tools");
  const status = document.querySelector("#welcome-text");
  const searchInput = document.querySelector("#tool-search");
  const filtersHost = document.querySelector("#tool-filters");
  const countEl = document.querySelector("#tool-count");
  const statsEl = document.querySelector("#tool-stats");
  if (!container) return;

  const toolsUrl = new URL("tools.json", document.baseURI);
  const fallbackImage = new URL("../icon.png", document.baseURI).href;
  const projectRoot = new URL("../", document.baseURI);

  const CATEGORY_LABELS = {
    creation: "Creation",
    modding: "Modding",
    live: "Live data",
    reference: "Reference",
    community: "Community"
  };
  const CATEGORY_ORDER = ["creation", "modding", "live", "reference", "community"];

  let tools = [];
  let activeCategory = "all";
  let query = "";

  function safeToolUrl(value, baseUrl) {
    if (typeof value !== "string" || !value.trim()) return null;
    try {
      const clean = value.trim();
      // GitHub Pages project sites live below /<repository>/, while legacy
      // pages in this repository still describe images as /starblast/... .
      const url = clean.startsWith("/") && !clean.startsWith("//")
        ? new URL(clean.slice(1), projectRoot)
        : new URL(clean, baseUrl);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      return url;
    } catch (_) {
      return null;
    }
  }

  function categoryName(slug) {
    const known = CATEGORY_LABELS[slug];
    if (known) return known;
    return String(slug || "other")
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function categoryRank(slug) {
    const index = CATEGORY_ORDER.indexOf(slug);
    return index === -1 ? CATEGORY_ORDER.length : index;
  }

  function metaValue(documentText, name) {
    const parsed = new DOMParser().parseFromString(documentText, "text/html");
    const item = parsed.querySelector('meta[property="' + name + '"], meta[name="' + name + '"]');
    if (!item) return "";
    return (item.getAttribute("content") || "").trim();
  }

  function folderName(url) {
    return url.pathname.replace(/\/$/, "").split("/").pop().replace(/[-_]/g, " ");
  }

  // Accepts either a rich entry from tools.json (preferred — no extra requests)
  // or a plain path string, in which case metadata is scraped from the page.
  async function loadEntry(entry) {
    const raw = typeof entry === "string" ? entry : entry && entry.dir;
    if (typeof raw !== "string") return null;

    let destination;
    if (/^https?:\/\//i.test(raw)) {
      destination = safeToolUrl(raw, document.baseURI);
    } else {
      const clean = raw.replace(/^\/+/, "");
      const path = clean.startsWith("starblast/") ? clean.slice("starblast/".length) : clean;
      const resolved = safeToolUrl(path, document.baseURI);
      if (resolved) destination = new URL(path.replace(/\/?$/, "/"), document.baseURI);
    }
    if (!destination) return null;

    const external = destination.origin !== window.location.origin;
    const base = {
      url: destination.href,
      external,
      category: "other",
      tags: []
    };

    if (typeof entry === "object" && entry !== null) {
      return Object.assign(base, {
        name: entry.name || "Starblast tool",
        description: entry.description || "Open this community tool.",
        preview: entry.preview || "",
        category: entry.category || "other",
        tags: Array.isArray(entry.tags) ? entry.tags.filter((t) => typeof t === "string") : []
      });
    }

    try {
      const response = await fetch(destination.href);
      if (!response.ok) throw new Error("Metadata unavailable");
      const html = await response.text();
      return Object.assign(base, {
        name: metaValue(html, "og:title") || folderName(destination) || "Starblast tool",
        description: metaValue(html, "description") || metaValue(html, "og:description") || "A community tool for Starblast.",
        preview: metaValue(html, "og:image") || ""
      });
    } catch (_) {
      return Object.assign(base, {
        name: folderName(destination) || "Starblast tool",
        description: "Open this Starblast community tool.",
        preview: ""
      });
    }
  }

  function makeCard(tool, index) {
    const destination = tool.url;
    const card = document.createElement("article");
    card.className = "toolBox card";
    card.dataset.category = tool.category;

    const media = document.createElement("div");
    media.className = "card-media";
    const preview = document.createElement("img");
    const imageUrl = safeToolUrl(tool.preview, destination);
    preview.src = imageUrl ? imageUrl.href : fallbackImage;
    preview.alt = "";
    preview.decoding = "async";
    if (index < 3) {
      preview.loading = "eager";
      preview.fetchPriority = "high";
    } else {
      preview.loading = "lazy";
    }
    preview.onerror = () => {
      preview.onerror = null;
      preview.src = fallbackImage;
    };
    const tag = document.createElement("span");
    tag.className = "card-tag";
    tag.textContent = categoryName(tool.category);
    media.append(preview, tag);

    const body = document.createElement("div");
    body.className = "card-body";
    const title = document.createElement("h3");
    const titleLink = document.createElement("a");
    titleLink.href = destination;
    titleLink.textContent = tool.name;
    const description = document.createElement("p");
    description.textContent = tool.description;
    const link = document.createElement("a");
    link.className = "card-link";
    link.href = destination;
    link.textContent = tool.external ? "Open tool ↗" : "Open tool →";
    if (tool.external) {
      titleLink.target = "_blank";
      titleLink.rel = "noopener noreferrer";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    title.append(titleLink);
    body.append(title, description, link);

    card.append(media, body);
    card.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      if (tool.external) window.open(destination, "_blank", "noopener,noreferrer");
      else window.location.assign(destination);
    });
    card.style.cursor = "pointer";
    return card;
  }

  function makeEmptyState() {
    const box = document.createElement("div");
    box.className = "state-box";
    const title = document.createElement("p");
    title.className = "state-title";
    title.textContent = "No tools match your search.";
    const hint = document.createElement("p");
    hint.className = "muted";
    hint.textContent = "Try a different keyword, or clear the active filters.";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "button";
    reset.textContent = "Clear filters";
    reset.addEventListener("click", () => {
      activeCategory = "all";
      query = "";
      if (searchInput) searchInput.value = "";
      syncChips();
      render();
      if (searchInput) searchInput.focus();
    });
    box.append(title, hint, reset);
    return box;
  }

  function syncChips() {
    if (!filtersHost) return;
    for (const chip of filtersHost.querySelectorAll(".chip")) {
      chip.setAttribute("aria-pressed", String(chip.dataset.category === activeCategory));
    }
  }

  function buildFilters() {
    if (!filtersHost) return;
    const counts = new Map();
    for (const tool of tools) {
      counts.set(tool.category, (counts.get(tool.category) || 0) + 1);
    }
    const categories = [...counts.keys()].sort((a, b) => categoryRank(a) - categoryRank(b));

    const makeChip = (value, label, count) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.dataset.category = value;
      btn.setAttribute("aria-pressed", String(value === activeCategory));
      const text = document.createElement("span");
      text.textContent = label;
      const num = document.createElement("span");
      num.className = "chip-count";
      num.textContent = String(count);
      btn.append(text, num);
      btn.addEventListener("click", () => {
        activeCategory = value;
        syncChips();
        render();
      });
      return btn;
    };

    filtersHost.replaceChildren(
      makeChip("all", "All", tools.length),
      ...categories.map((cat) => makeChip(cat, categoryName(cat), counts.get(cat)))
    );
  }

  function render() {
    if (!tools.length) return;
    const q = query.trim().toLowerCase();
    const matched = tools.filter((tool) => {
      if (activeCategory !== "all" && tool.category !== activeCategory) return false;
      if (q && !tool.searchIndex.includes(q)) return false;
      return true;
    });

    container.replaceChildren(...matched.map((tool, index) => makeCard(tool, index)));
    if (!matched.length) container.append(makeEmptyState());

    if (countEl) {
      countEl.textContent = matched.length === tools.length
        ? tools.length + " tool" + (tools.length === 1 ? "" : "s")
        : "Showing " + matched.length + " of " + tools.length + " tools";
    }
  }

  function showSkeletons() {
    const skeletons = [];
    for (let i = 0; i < 6; i++) {
      const el = document.createElement("article");
      el.className = "toolBox card skeleton";
      el.setAttribute("aria-hidden", "true");
      el.innerHTML =
        '<div class="card-media sk"></div>' +
        '<div class="card-body">' +
        '<div class="sk sk-line w-70"></div>' +
        '<div class="sk sk-line"></div>' +
        '<div class="sk sk-line w-50"></div>' +
        "</div>";
      skeletons.push(el);
    }
    container.replaceChildren(...skeletons);
  }

  function updateStats() {
    if (!statsEl) return;
    const categories = new Set(tools.map((tool) => tool.category));
    statsEl.textContent =
      tools.length + " tool" + (tools.length === 1 ? "" : "s") +
      " · " + categories.size + " categor" + (categories.size === 1 ? "y" : "ies") +
      " · free to use";
  }

  function injectJsonLd() {
    const data = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Starblast Tools and Utilities",
      description: "A curated collection of community Starblast tools and utilities.",
      numberOfItems: tools.length,
      itemListElement: tools.map((tool, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: tool.name,
        url: tool.url
      }))
    };
    const previous = document.getElementById("tool-ld");
    if (previous) previous.remove();
    const script = document.createElement("script");
    script.id = "tool-ld";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(data);
    document.head.append(script);
  }

  function load() {
    showSkeletons();
    if (status) {
      status.hidden = false;
      status.className = "muted";
      status.textContent = "Loading tools…";
    }

    fetch(toolsUrl)
      .then((response) => {
        if (!response.ok) throw new Error("Could not load tools list");
        return response.json();
      })
      .then(async (entries) => {
        if (!Array.isArray(entries)) throw new Error("Invalid tools list");
        const loaded = (await Promise.all(entries.map(loadEntry))).filter(Boolean);
        if (!loaded.length) throw new Error("No valid tools were found");

        tools = loaded.map((tool) => {
          tool.searchIndex = [
            tool.name,
            tool.description,
            categoryName(tool.category),
            tool.tags.join(" ")
          ].join(" ").toLowerCase();
          return tool;
        });

        buildFilters();
        render();
        updateStats();
        injectJsonLd();
        if (status) status.remove();
      })
      .catch(() => {
        container.replaceChildren();
        if (status) {
          status.hidden = false;
          status.className = "error-state";
          status.textContent = "Tools could not be loaded right now. ";
          const retry = document.createElement("button");
          retry.type = "button";
          retry.className = "button";
          retry.textContent = "Try again";
          retry.addEventListener("click", load);
          status.append(retry);
        }
      });
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      query = searchInput.value;
      render();
    });
  }

  // Keyboard: "/" focuses search, Escape clears/blurs it.
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const active = document.activeElement;
      const tag = active ? active.tagName : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || (active && active.isContentEditable)) return;
      event.preventDefault();
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    } else if (event.key === "Escape" && document.activeElement === searchInput && searchInput.value) {
      searchInput.value = "";
      query = "";
      render();
    }
  });

  load();
})();
