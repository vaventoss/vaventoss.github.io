window.AdminUI = {
  init(onDeleteCallback) {
    this.onDeleteCallback = onDeleteCallback;
    this.header = document.querySelector("header");
    this.siteTitle = document.querySelector(".site-title");
    this.footerYear = document.getElementById("current-year");
    this.searchInput = document.getElementById("search-input");
    this.adminModal = document.getElementById("admin-modal");
    this.statusBox = document.getElementById("publish-status");

    this.repoInput = document.getElementById("gh-repo-input");
    this.fileInput = document.getElementById("gh-file-input");
    this.tokenInput = document.getElementById("gh-token-input");
    this.titleInput = document.getElementById("post-title-input");
    this.tagsInput = document.getElementById("post-tags-input");
    this.bodyTextarea = document.getElementById("post-body-input");

    this.loadSavedSettings();
    this.bindModalEvents();
    this.bindActivationTriggers();
  },

  loadSavedSettings() {
    try {
      if (this.repoInput) this.repoInput.value = localStorage.getItem("gh_repo") || "";
      if (this.fileInput) this.fileInput.value = localStorage.getItem("gh_file") || "index.html";
      if (this.tokenInput) this.tokenInput.value = localStorage.getItem("gh_token") || "";
    } catch (e) {}
  },

  saveSettings(repo, filePath, token) {
    try {
      localStorage.setItem("gh_repo", repo);
      localStorage.setItem("gh_file", filePath);
      localStorage.setItem("gh_token", token);
    } catch (e) {}
  },

  getGitHubConfig() {
    return {
      repo: this.repoInput ? this.repoInput.value.trim() : "",
      filePath: this.fileInput ? (this.fileInput.value.trim() || "index.html") : "index.html",
      token: this.tokenInput ? this.tokenInput.value.trim() : ""
    };
  },

  getPostFormData() {
    return {
      title: this.titleInput ? this.titleInput.value.trim() : "",
      tags: this.tagsInput ? this.tagsInput.value.trim() : "",
      body: this.bodyTextarea ? this.bodyTextarea.value.trim() : ""
    };
  },

  clearPostForm() {
    if (this.titleInput) this.titleInput.value = "";
    if (this.tagsInput) this.tagsInput.value = "";
    if (this.bodyTextarea) this.bodyTextarea.value = "";
  },

  setStatus(text, color = "#ffb000") {
    if (!this.statusBox) return;
    this.statusBox.style.color = color;
    this.statusBox.textContent = text;
  },

  enableAdminMode() {
    try { localStorage.setItem("console_admin_unlocked", "true"); } catch (e) {}
    this.injectDeleteButtons();

    if (document.getElementById("open-admin-btn")) return;

    const btn = document.createElement("button");
    btn.id = "open-admin-btn";
    btn.className = "admin-trigger-btn";
    btn.textContent = "[ + NEW_POST ]";
    btn.onclick = () => {
      if (this.adminModal) this.adminModal.style.display = "flex";
    };
    this.header.prepend(btn);
  },

  disableAdminMode() {
    try { localStorage.removeItem("console_admin_unlocked"); } catch (e) {}

    const openBtn = document.getElementById("open-admin-btn");
    if (openBtn) openBtn.remove();

    document.querySelectorAll(".delete-post-btn").forEach(btn => btn.remove());

    if (this.adminModal) {
      this.adminModal.style.display = "none";
    }
  },

  bindMultiClick(element, requiredClicks, callback) {
    if (!element) return;
    let clicks = 0;
    let timer = null;
    element.addEventListener("click", () => {
      clicks++;
      clearTimeout(timer);
      timer = setTimeout(() => { clicks = 0; }, 1500);
      if (clicks >= requiredClicks) {
        clicks = 0;
        clearTimeout(timer);
        callback();
      }
    });
  },

  injectDeleteButtons() {
    document.querySelectorAll("#posts-container .post-block").forEach(post => {
      if (post.querySelector(".delete-post-btn")) return;

      const titleEl = post.querySelector("h3");
      const contentBox = post.querySelector(".post-content") || post;
      if (!titleEl) return;

      const postTitle = titleEl.textContent.trim();
      const delBtn = document.createElement("button");
      delBtn.className = "delete-post-btn";
      delBtn.textContent = "[ X DELETE_POST ]";
      delBtn.onclick = () => {
        if (this.onDeleteCallback) {
          this.onDeleteCallback(post, postTitle, delBtn);
        }
      };

      contentBox.appendChild(delBtn);
    });
  },

  bindActivationTriggers() {
    // 1. 5 быстрых кликов по заголовку (показать) и по году в футере (скрыть)
    this.bindMultiClick(this.siteTitle, 5, () => this.enableAdminMode());
    this.bindMultiClick(this.footerYear, 5, () => this.disableAdminMode());

    // 2. ?admin=1 или сохранённый вход
    const urlParams = new URLSearchParams(window.location.search);
    let savedAdmin = false;
    try { savedAdmin = localStorage.getItem("console_admin_unlocked") === "true"; } catch (e) {}
    if (urlParams.get("admin") === "1" || savedAdmin) {
      this.enableAdminMode();
    }

    // 3. Секретное слово sudo в поиске
    if (this.searchInput) {
      this.searchInput.addEventListener("input", (e) => {
        if (e.target.value.trim().toLowerCase() === "sudo") {
          this.enableAdminMode();
        }
      });
    }
  },

  bindModalEvents() {
    const closeBtn = document.getElementById("close-admin-btn");
    if (closeBtn && this.adminModal) {
      closeBtn.onclick = () => { this.adminModal.style.display = "none"; };
    }

    // Кнопки быстрой вставки тегов
    document.querySelectorAll(".mini-btn").forEach(btn => {
      btn.onclick = () => {
        if (!this.bodyTextarea) return;
        const snippet = btn.dataset.insert;
        const start = this.bodyTextarea.selectionStart;
        const end = this.bodyTextarea.selectionEnd;
        const text = this.bodyTextarea.value;
        this.bodyTextarea.value = text.substring(0, start) + snippet + text.substring(end);
        const caret = start + snippet.length;
        this.bodyTextarea.setSelectionRange(caret, caret);
        this.bodyTextarea.focus();
      };
    });
  }
};
