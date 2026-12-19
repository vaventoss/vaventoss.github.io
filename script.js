document.addEventListener("DOMContentLoaded", async () => {
  // 1. Текущий год в футере
  const yearEl = document.getElementById("current-year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  // Бегущая строка курса валют НБУ запускается сразу, не дожидаясь загрузки постов
  initNbuTicker();

  const container = document.getElementById("posts-container");
  if (container) {
    await appendExternalPosts(container);
  }

  // 2. Автосборка видео с YouTube из <div class="yt-video" data-id="...">
  document.querySelectorAll(".yt-video").forEach(box => {
    const videoId = box.dataset.id;
    if (!videoId) return;
    const iframe = document.createElement("iframe");
    iframe.src = ["https://youtube.com", "embed", encodeURIComponent(videoId)].join("/");
    iframe.setAttribute("allowfullscreen", "");
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    box.replaceWith(iframe);
  });

  // 3. Инициализация постов, аккордеона и меток
  const itemsPerPage = 10;
  const pagination = document.getElementById("pagination");
  const searchInput = document.getElementById("search-input");
  const tagsCloud = document.getElementById("tags-cloud");
  const filterStatus = document.getElementById("filter-status");

  const allItems = Array.from(container.getElementsByClassName("post-block")).reverse();
  const tagCounts = {};

  container.innerHTML = "";
  allItems.forEach((item, index) => {
    const title = item.querySelector("h3");
    if (!title) return;

    const contentWrapper = document.createElement("div");
    contentWrapper.className = "post-content";
    while (title.nextSibling) {
      contentWrapper.appendChild(title.nextSibling);
    }

    const rawTags = (item.dataset.tags || "").trim();
    const tags = rawTags ? rawTags.split(/\s+/) : [];
    item.dataset.tagList = JSON.stringify(tags);

    if (tags.length > 0) {
      const tagsDiv = document.createElement("div");
      tagsDiv.className = "post-tags-list";
      tagsDiv.append("TAGS: ");
      tags.forEach(t => {
        const span = document.createElement("span");
        span.textContent = `#${t}`;
        tagsDiv.appendChild(span);
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      });
      contentWrapper.appendChild(tagsDiv);
    }

    item.appendChild(contentWrapper);
    title.classList.add("post-toggle");

    // Самая новая запись открыта сразу + бегущая красная рамка
    if (index === 0) {
      item.classList.add("latest-post", "is-open");
      const svgNS = ["http://w3.org", "2000", "svg"].join("/");
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("class", "border-runner");
      svg.innerHTML = `
        <rect class="runner-track" x="0" y="0" width="100%" height="100%" pathLength="100"></rect>
        <rect class="runner-glow" x="0" y="0" width="100%" height="100%" pathLength="100"></rect>
        <rect class="runner-core" x="0" y="0" width="100%" height="100%" pathLength="100"></rect>
      `;
      item.appendChild(svg);
    }

    title.addEventListener("click", () => {
      item.classList.toggle("is-open");
    });

    container.appendChild(item);
  });

  // 4. Облако меток и фильтрация
  let activeTag = null;
  let searchQuery = "";

  if (tagsCloud) {
    Object.keys(tagCounts).sort().forEach(tag => {
      const btn = document.createElement("button");
      btn.className = "tag-btn";
      btn.textContent = `#${tag} (${tagCounts[tag]})`;
      btn.onclick = () => {
        if (activeTag === tag) {
          activeTag = null;
          btn.classList.remove("active");
        } else {
          activeTag = tag;
          document.querySelectorAll(".tag-btn").forEach(b => b.classList.remove("active"));
          btn.classList.add("active");
        }
        applyFilters();
      };
      tagsCloud.appendChild(btn);
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      const val = e.target.value;
      if (val.trim().toLowerCase() === "sudo") {
        e.target.value = "";
        searchQuery = "";
        applyFilters();
        return;
      }
      searchQuery = val.toLowerCase().trim();
      applyFilters();
    });
  }

  let filteredItems = [...allItems];
  let currentPage = 1;

  function applyFilters() {
    filteredItems = allItems.filter(item => {
      const tags = JSON.parse(item.dataset.tagList || "[]");
      const matchesTag = !activeTag || tags.includes(activeTag);
      const text = item.textContent.toLowerCase();
      const matchesSearch = !searchQuery || text.includes(searchQuery);
      return matchesTag && matchesSearch;
    });

    if (filterStatus) {
      if (activeTag || searchQuery) {
        filterStatus.style.display = "flex";
        const parts = [];
        if (activeTag) parts.push(`TAG: #${activeTag}`);
        if (searchQuery) parts.push(`QUERY: "${searchQuery}"`);

        filterStatus.innerHTML = "";
        const infoSpan = document.createElement("span");
        infoSpan.textContent = `FILTER [${parts.join(" | ")}] — FOUND: ${filteredItems.length}`;

        const resetBtn = document.createElement("button");
        resetBtn.className = "reset-filter-btn";
        resetBtn.id = "reset-filters";
        resetBtn.textContent = "[ X RESET ]";
        resetBtn.onclick = () => {
          activeTag = null;
          searchQuery = "";
          if (searchInput) searchInput.value = "";
          document.querySelectorAll(".tag-btn").forEach(b => b.classList.remove("active"));
          applyFilters();
        };

        filterStatus.appendChild(infoSpan);
        filterStatus.appendChild(resetBtn);
      } else {
        filterStatus.style.display = "none";
      }
    }

    showPage(1);
  }

  function showPage(page) {
    currentPage = page;
    const totalPages = Math.ceil(filteredItems.length / itemsPerPage);
    const start = (page - 1) * itemsPerPage;
    const end = start + itemsPerPage;

    allItems.forEach(item => item.style.display = "none");

    filteredItems.forEach((item, index) => {
      if (index >= start && index < end) {
        item.style.display = "block";
      }
    });

    renderControls(totalPages);
  }

  function renderControls(totalPages) {
    pagination.innerHTML = "";
    if (totalPages <= 1) return;

    const prevBtn = document.createElement("button");
    prevBtn.textContent = "[ < PREV ]";
    prevBtn.className = "page-btn";
    prevBtn.disabled = currentPage === 1;
    prevBtn.onclick = () => {
      showPage(currentPage - 1);
      window.scrollTo(0, 0);
    };

    const info = document.createElement("span");
    info.textContent = `PAGE ${currentPage} OF ${totalPages}`;

    const nextBtn = document.createElement("button");
    nextBtn.textContent = "[ NEXT > ]";
    nextBtn.className = "page-btn";
    nextBtn.disabled = currentPage === totalPages;
    nextBtn.onclick = () => {
      showPage(currentPage + 1);
      window.scrollTo(0, 0);
    };

    pagination.appendChild(prevBtn);
    pagination.appendChild(info);
    pagination.appendChild(nextBtn);
  }

  showPage(1);
  document.dispatchEvent(new CustomEvent("posts:rendered"));
});

async function appendExternalPosts(container) {
  try {
    const res = await fetch(`posts.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const posts = await res.json();
    if (!Array.isArray(posts)) return;

    posts.forEach(post => {
      if (!post || !post.title) return;
      const article = document.createElement("article");
      article.className = "post-block";
      article.dataset.source = "json";
      if (post.id) article.dataset.postId = String(post.id);
      if (post.tags) article.dataset.tags = String(post.tags);

      const h3 = document.createElement("h3");
      h3.textContent = post.title;
      article.appendChild(h3);

      if (post.bodyHtml) {
        const temp = document.createElement("div");
        temp.innerHTML = post.bodyHtml;
        while (temp.firstChild) {
          article.appendChild(temp.firstChild);
        }
      }

      container.appendChild(article);
    });
  } catch (e) {
    // Если posts.json отсутствует или недоступен (например, при открытии через file://), оставляем встроенные посты
  }
}

function initNbuTicker() {
  const track = document.getElementById("nbu-ticker-track");
  if (!track) return;

  const NBU_API_URL = "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json";
  const CACHE_KEY = "nbu_rates_cache_v1";
  const PRIORITY_CODES = [
    "USD", "EUR", "PLN", "GBP", "CHF", "CZK", "CAD", "AUD",
    "JPY", "CNY", "TRY", "NOK", "SEK", "ILS", "XAU", "XAG"
  ];

  function createSeparator() {
    const sep = document.createElement("span");
    sep.className = "nbu-ticker-sep";
    sep.textContent = "///";
    sep.setAttribute("aria-hidden", "true");
    return sep;
  }

  function renderTicker(rates) {
    if (!Array.isArray(rates) || rates.length === 0) {
      renderStatus("ДАНІ НБУ ВІДСУТНІ");
      return;
    }

    const byCode = new Map();
    rates.forEach(item => {
      if (item && item.cc && typeof item.rate === "number") {
        byCode.set(item.cc, item);
      }
    });

    const selected = PRIORITY_CODES
      .map(code => byCode.get(code))
      .filter(Boolean);

    const itemsToShow = selected.length > 0 ? selected : rates.slice(0, 16);
    const exchangeDate = itemsToShow[0]?.exchangedate || "";

    const group = document.createElement("div");
    group.className = "nbu-ticker-group";

    if (exchangeDate) {
      const dateItem = document.createElement("span");
      dateItem.className = "nbu-ticker-item";
      const dateText = document.createElement("span");
      dateText.className = "nbu-ticker-date";
      dateText.textContent = `НБУ НА ${exchangeDate}`;
      dateItem.appendChild(dateText);
      group.appendChild(dateItem);
      group.appendChild(createSeparator());
    }

    itemsToShow.forEach(item => {
      const el = document.createElement("span");
      el.className = "nbu-ticker-item";

      const codeSpan = document.createElement("span");
      codeSpan.className = "nbu-ticker-code";
      codeSpan.textContent = `${item.cc}/UAH`;

      const rateSpan = document.createElement("span");
      rateSpan.className = "nbu-ticker-rate";
      rateSpan.textContent = item.rate.toFixed(4);

      el.appendChild(codeSpan);
      if (item.txt) {
        const nameSpan = document.createElement("span");
        nameSpan.className = "nbu-ticker-name";
        nameSpan.textContent = `(${item.txt})`;
        el.appendChild(nameSpan);
      }
      el.appendChild(rateSpan);

      group.appendChild(el);
      group.appendChild(createSeparator());
    });

    const clone = group.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");

    track.classList.remove("is-animating");
    track.innerHTML = "";
    track.appendChild(group);
    track.appendChild(clone);

    requestAnimationFrame(() => {
      const groupWidth = group.offsetWidth;
      if (groupWidth > 0) {
        const duration = Math.max(18, Math.round(groupWidth / 65));
        track.style.setProperty("--ticker-duration", `${duration}s`);
      }
      track.classList.add("is-animating");
    });
  }

  function renderStatus(message) {
    track.classList.remove("is-animating");
    track.innerHTML = "";
    const status = document.createElement("span");
    status.className = "nbu-ticker-status";
    status.textContent = message;
    track.appendChild(status);
  }

  async function loadRates() {
    try {
      const response = await fetch(NBU_API_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      } catch (e) {}
      renderTicker(data);
    } catch (err) {
      try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
          renderTicker(JSON.parse(cached));
          return;
        }
      } catch (e) {}
      renderStatus("НБУ API ТИМЧАСОВО НЕДОСТУПНИЙ");
    }
  }

  loadRates();
  setInterval(loadRates, 30 * 60 * 1000);
}
