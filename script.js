document.addEventListener("DOMContentLoaded", () => {
  // 1. Текущий год в футере
  const yearEl = document.getElementById("current-year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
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
  const container = document.getElementById("posts-container");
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
});
