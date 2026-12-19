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

    this.imgPickerBtn = document.getElementById("toggle-img-picker-btn");
    this.imgPickerPanel = document.getElementById("img-picker-panel");
    this.imgFileInput = document.getElementById("img-file-input");
    this.imgUrlInput = document.getElementById("img-url-input");
    this.imgAltInput = document.getElementById("img-alt-input");
    this.insertImgBtn = document.getElementById("insert-img-btn");
    this.clearImgBtn = document.getElementById("clear-img-btn");
    this.imgPreviewBox = document.getElementById("img-preview-box");
    this.imgPreviewThumb = document.getElementById("img-preview-thumb");
    this.imgPreviewInfo = document.getElementById("img-preview-info");

    this.pendingImages = {};
    this.selectedImage = null;

    this.loadSavedSettings();
    this.bindModalEvents();
    this.bindActivationTriggers();
  },

  loadSavedSettings() {
    try {
      if (this.repoInput) this.repoInput.value = localStorage.getItem("gh_repo") || "";
      if (this.fileInput) {
        const savedFile = localStorage.getItem("gh_file");
        this.fileInput.value = (!savedFile || savedFile === "index.html") ? "posts.json" : savedFile;
      }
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
      filePath: this.fileInput ? (this.fileInput.value.trim() || "posts.json") : "posts.json",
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

  getPendingImages() {
    return this.pendingImages || {};
  },

  clearSelectedImage() {
    this.selectedImage = null;
    if (this.imgFileInput) this.imgFileInput.value = "";
    if (this.imgPreviewBox) this.imgPreviewBox.style.display = "none";
    if (this.imgPreviewThumb) this.imgPreviewThumb.removeAttribute("src");
    if (this.imgPreviewInfo) this.imgPreviewInfo.textContent = "";
  },

  clearPostForm() {
    if (this.titleInput) this.titleInput.value = "";
    if (this.tagsInput) this.tagsInput.value = "";
    if (this.bodyTextarea) this.bodyTextarea.value = "";
    this.pendingImages = {};
    this.clearSelectedImage();
    if (this.imgUrlInput) this.imgUrlInput.value = "";
    if (this.imgAltInput) this.imgAltInput.value = "";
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

    document.addEventListener("posts:rendered", () => {
      let unlocked = false;
      try { unlocked = localStorage.getItem("console_admin_unlocked") === "true"; } catch (e) {}
      if (unlocked || document.getElementById("open-admin-btn")) {
        this.injectDeleteButtons();
      }
    });

    // 3. Секретное слово sudo в поиске
    if (this.searchInput) {
      this.searchInput.addEventListener("input", (e) => {
        if (e.target.value.trim().toLowerCase() === "sudo") {
          this.enableAdminMode();
        }
      });
    }
  },

  insertTextAtCursor(snippet) {
    if (!this.bodyTextarea) return;
    const start = this.bodyTextarea.selectionStart;
    const end = this.bodyTextarea.selectionEnd;
    const text = this.bodyTextarea.value;
    this.bodyTextarea.value = text.substring(0, start) + snippet + text.substring(end);
    const caret = start + snippet.length;
    this.bodyTextarea.setSelectionRange(caret, caret);
    this.bodyTextarea.focus();
  },

  sanitizeFileName(name) {
    return (name || "image.png")
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "image.png";
  },

  readImageFile(file, onLoaded) {
    if (!file || !file.type.startsWith("image/")) {
      this.setStatus("> ERROR: Выберите файл изображения (PNG, JPG, GIF, WEBP).", "#ff3333");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const base64 = dataUrl.split(",")[1] || "";
      const safeName = this.sanitizeFileName(file.name);
      onLoaded({
        fileName: file.name,
        safeName,
        sizeKB: Math.max(1, Math.round(file.size / 1024)),
        dataUrl,
        base64
      });
    };
    reader.readAsDataURL(file);
  },

  stageImageFile(file) {
    this.readImageFile(file, (imgData) => {
      this.selectedImage = imgData;
      if (this.imgUrlInput) this.imgUrlInput.value = "";
      if (this.imgPreviewThumb) this.imgPreviewThumb.src = imgData.dataUrl;
      if (this.imgPreviewInfo) {
        this.imgPreviewInfo.textContent = `${imgData.fileName} (${imgData.sizeKB} KB)`;
      }
      if (this.imgPreviewBox) this.imgPreviewBox.style.display = "flex";
    });
  },

  registerPendingImage(imgData) {
    const pendingId = `pending-img://${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${imgData.safeName}`;
    this.pendingImages[pendingId] = imgData;
    return pendingId;
  },

  /** Inserts the currently selected file or URL from the image picker into the post body. */
  insertCurrentImageSelection() {
    const altText = this.escapeAttr((this.imgAltInput ? this.imgAltInput.value.trim() : "") || "скрин");
    let src = "";

    if (this.selectedImage) {
      src = this.registerPendingImage(this.selectedImage);
    } else if (this.imgUrlInput && this.imgUrlInput.value.trim()) {
      src = this.escapeAttr(this.imgUrlInput.value.trim());
    } else {
      return false;
    }

    const needsNewlineBefore = this.bodyTextarea && this.bodyTextarea.value.length > 0 && !this.bodyTextarea.value.endsWith("\n");
    const prefix = needsNewlineBefore ? "\n" : "";
    this.insertTextAtCursor(`${prefix}<img src="${src}" alt="${altText}" loading="lazy">\n`);

    this.clearSelectedImage();
    if (this.imgUrlInput) this.imgUrlInput.value = "";
    if (this.imgAltInput) this.imgAltInput.value = "";
    if (this.imgPickerPanel) this.imgPickerPanel.style.display = "none";
    if (this.imgPickerBtn) this.imgPickerBtn.classList.remove("active");
    return true;
  },

  escapeAttr(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  },

  bindModalEvents() {
    const closeBtn = document.getElementById("close-admin-btn");
    if (closeBtn && this.adminModal) {
      closeBtn.onclick = () => { this.adminModal.style.display = "none"; };
    }

    // Кнопки быстрой вставки тегов
    document.querySelectorAll(".mini-btn[data-insert]").forEach(btn => {
      btn.onclick = () => {
        this.insertTextAtCursor(btn.dataset.insert);
      };
    });

    // Открытие / закрытие панели добавления картинки
    if (this.imgPickerBtn && this.imgPickerPanel) {
      this.imgPickerBtn.onclick = () => {
        const isOpen = this.imgPickerPanel.style.display !== "none";
        this.imgPickerPanel.style.display = isOpen ? "none" : "flex";
        this.imgPickerBtn.classList.toggle("active", !isOpen);
      };
    }

    // Выбор файла через проводник
    if (this.imgFileInput) {
      this.imgFileInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) this.stageImageFile(file);
      });
    }

    // Сброс выбранного файла
    if (this.clearImgBtn) {
      this.clearImgBtn.onclick = () => this.clearSelectedImage();
    }

    // Drag & drop на панель картинок
    if (this.imgPickerPanel) {
      this.imgPickerPanel.addEventListener("dragover", (e) => {
        e.preventDefault();
        this.imgPickerPanel.classList.add("drag-over");
      });
      this.imgPickerPanel.addEventListener("dragleave", () => {
        this.imgPickerPanel.classList.remove("drag-over");
      });
      this.imgPickerPanel.addEventListener("drop", (e) => {
        e.preventDefault();
        this.imgPickerPanel.classList.remove("drag-over");
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) this.stageImageFile(file);
      });
    }

    // Ввод URL сбрасывает выбранный локальный файл
    if (this.imgUrlInput) {
      this.imgUrlInput.addEventListener("input", () => {
        if (this.imgUrlInput.value.trim()) {
          this.clearSelectedImage();
        }
      });
    }

    // Вставка <img> в текст статьи
    if (this.insertImgBtn) {
      this.insertImgBtn.onclick = () => {
        if (!this.insertCurrentImageSelection()) {
          this.setStatus("> ERROR: Выберите файл или укажите URL картинки!", "#ff3333");
          return;
        }
        this.setStatus("");
      };
    }

    // Вставка картинки из буфера обмена (Ctrl+V) прямо в редактор
    if (this.bodyTextarea) {
      this.bodyTextarea.addEventListener("paste", (e) => {
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (const item of items) {
          if (item.type && item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (!file) continue;
            e.preventDefault();
            this.readImageFile(file, (imgData) => {
              const pendingId = this.registerPendingImage(imgData);
              this.insertTextAtCursor(`<img src="${pendingId}" alt="скрин" loading="lazy">\n`);
              this.setStatus(`> Картинка "${imgData.fileName}" добавлена из буфера.`, "#1eff00");
            });
            break;
          }
        }
      });
    }
  }
};
