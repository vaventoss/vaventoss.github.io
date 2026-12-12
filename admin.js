document.addEventListener("DOMContentLoaded", () => {
  const header = document.querySelector("header");
  const siteTitle = document.querySelector(".site-title");
  const searchInput = document.getElementById("search-input");
  const adminModal = document.getElementById("admin-modal");

  function enableAdminMode() {
    try { localStorage.setItem("console_admin_unlocked", "true"); } catch (e) {}
    if (document.getElementById("open-admin-btn")) return;

    const btn = document.createElement("button");
    btn.id = "open-admin-btn";
    btn.className = "admin-trigger-btn";
    btn.textContent = "[ + NEW_POST ]";
    btn.onclick = () => {
      if (adminModal) adminModal.style.display = "flex";
    };
    header.prepend(btn);
  }

  // Активация 1: 5 быстрых кликов по заголовку сайта
  let titleClicks = 0;
  let clickTimer = null;
  if (siteTitle) {
    siteTitle.addEventListener("click", () => {
      titleClicks++;
      clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { titleClicks = 0; }, 1500);
      if (titleClicks >= 5) {
        enableAdminMode();
        titleClicks = 0;
      }
    });
  }

  // Активация 2: ?admin=1 или сохранённый вход
  const urlParams = new URLSearchParams(window.location.search);
  let savedAdmin = false;
  try { savedAdmin = localStorage.getItem("console_admin_unlocked") === "true"; } catch (e) {}
  if (urlParams.get("admin") === "1" || savedAdmin) {
    enableAdminMode();
  }

  // Активация 3: Секретное слово sudo в поиске
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      if (e.target.value.trim().toLowerCase() === "sudo") {
        enableAdminMode();
      }
    });
  }

  // Быстрая вставка тегов по мини-кнопкам
  const bodyTextarea = document.getElementById("post-body-input");
  document.querySelectorAll(".mini-btn").forEach(btn => {
    btn.onclick = () => {
      const snippet = btn.dataset.insert;
      const start = bodyTextarea.selectionStart;
      const end = bodyTextarea.selectionEnd;
      const text = bodyTextarea.value;
      bodyTextarea.value = text.substring(0, start) + snippet + text.substring(end);
      bodyTextarea.focus();
    };
  });

  // Подгрузка настроек GitHub из памяти браузера
  const repoInput = document.getElementById("gh-repo-input");
  const fileInput = document.getElementById("gh-file-input");
  const tokenInput = document.getElementById("gh-token-input");
  const statusBox = document.getElementById("publish-status");

  try {
    if (repoInput) repoInput.value = localStorage.getItem("gh_repo") || "";
    if (fileInput) fileInput.value = localStorage.getItem("gh_file") || "index.html";
    if (tokenInput) tokenInput.value = localStorage.getItem("gh_token") || "";
  } catch (e) {}

  const closeBtn = document.getElementById("close-admin-btn");
  if (closeBtn && adminModal) {
    closeBtn.onclick = () => { adminModal.style.display = "none"; };
  }

  // Сборка HTML-блока статьи
  function buildPostHTML() {
    const title = document.getElementById("post-title-input").value.trim() || "LOG_NEW.TXT";
    const tags = document.getElementById("post-tags-input").value.trim();
    let body = bodyTextarea.value.trim();

    if (body && !body.startsWith("<")) {
      body = body.split("\n").filter(line => line.trim() !== "").map(line => `          <p>${line}</p>`).join("\n");
    } else {
      body = "          " + body;
    }

    const tagsAttr = tags ? ` data-tags="${tags}"` : "";
    return `        <article class="post-block"${tagsAttr}>\n          <h3>${title}</h3>\n${body}\n        </article>`;
  }

  function insertPostIntoHTML(currentHTML, newPostHTML) {
    const marker = "<" + "!-- END_POSTS --" + ">";
    if (currentHTML.includes(marker)) {
      return currentHTML.replace(marker, `${newPostHTML}\n        ${marker}`);
    }
    const navIndex = currentHTML.indexOf('<nav id="pagination"');
    const closingTag = "<" + "/div" + ">";
    const closingDivIndex = currentHTML.lastIndexOf(closingTag, navIndex);
    if (closingDivIndex === -1) {
      throw new Error("Не найден контейнер #posts-container в index.html");
    }
    return currentHTML.slice(0, closingDivIndex) + newPostHTML + "\n      " + currentHTML.slice(closingDivIndex);
  }

  // Кнопка 1: Предпросмотр HTML
  const genBtn = document.getElementById("generate-code-btn");
  if (genBtn) {
    genBtn.onclick = () => {
      const out = document.getElementById("generated-output");
      out.style.display = "block";
      out.value = buildPostHTML();
    };
  }

  // Кнопка 2: Прямая запись в локальный index.html
  const saveLocalBtn = document.getElementById("save-local-btn");
  if (saveLocalBtn) {
    saveLocalBtn.onclick = async () => {
      const postTitle = document.getElementById("post-title-input").value.trim();
      const postBody = bodyTextarea.value.trim();

      if (!postTitle || !postBody) {
        statusBox.style.color = "#ff3333";
        statusBox.textContent = "> ERROR: Заполните заголовок и текст статьи!";
        return;
      }

      if (!window.showOpenFilePicker) {
        statusBox.style.color = "#ff3333";
        statusBox.textContent = "> ERROR: Браузер не поддерживает запись на диск. Нажмите [ HTML_CODE ].";
        return;
      }

      try {
        statusBox.style.color = "#ffb000";
        statusBox.textContent = "> ВЫБЕРИТЕ ВАШ ФАЙЛ index.html...";

        const [fileHandle] = await window.showOpenFilePicker({
          types: [{ description: "HTML Files", accept: { "text/html": [".html"] } }],
          multiple: false
        });

        const file = await fileHandle.getFile();
        const currentHTML = await file.text();
        const updatedHTML = insertPostIntoHTML(currentHTML, buildPostHTML());

        const writable = await fileHandle.createWritable();
        await writable.write(updatedHTML);
        await writable.close();

        statusBox.style.color = "#1eff00";
        statusBox.textContent = "> SAVED! Записано в index.html. Обновите страницу (F5).";

        document.getElementById("post-title-input").value = "";
        document.getElementById("post-tags-input").value = "";
        bodyTextarea.value = "";
      } catch (err) {
        if (err.name !== "AbortError") {
          statusBox.style.color = "#ff3333";
          statusBox.textContent = `> FAILED: ${err.message}`;
        } else {
          statusBox.textContent = "";
        }
      }
    };
  }

  // Кнопка 3: Публикация напрямую на GitHub
  function utf8ToBase64(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }
  function base64ToUtf8(str) {
    return decodeURIComponent(escape(atob(str.replace(/\n/g, ""))));
  }

  const publishBtn = document.getElementById("publish-gh-btn");
  if (publishBtn) {
    publishBtn.onclick = async () => {
      const repo = repoInput.value.trim();
      const filePath = fileInput.value.trim() || "index.html";
      const token = tokenInput.value.trim();
      const postTitle = document.getElementById("post-title-input").value.trim();
      const postBody = bodyTextarea.value.trim();

      if (!repo || !token) {
        statusBox.style.color = "#ff3333";
        statusBox.textContent = "> ERROR: Откройте настройки GitHub выше и укажите USER/REPO и TOKEN!";
        return;
      }
      if (!postTitle || !postBody) {
        statusBox.style.color = "#ff3333";
        statusBox.textContent = "> ERROR: Заполните заголовок и текст статьи!";
        return;
      }

      try {
        localStorage.setItem("gh_repo", repo);
        localStorage.setItem("gh_file", filePath);
        localStorage.setItem("gh_token", token);
      } catch (e) {}

      publishBtn.disabled = true;
      statusBox.style.color = "#ffb000";
      statusBox.textContent = "> CONNECTING TO GITHUB API...";

	  const host = ["api", "github", "com"].join(".");
	  const apiUrl = `https://${host}/repos/${repo}/contents/${filePath}`;




      try {
        const getRes = await fetch(apiUrl, {
          headers: {
            "Authorization": `Bearer ${token}`,
            "Accept": "application/vnd.github.v3+json"
          }
        });

        if (!getRes.ok) {
          throw new Error(`Ошибка доступа (${getRes.status}). Проверьте репозиторий и токен.`);
        }

        const fileData = await getRes.json();
        const currentHTML = base64ToUtf8(fileData.content);
        const updatedHTML = insertPostIntoHTML(currentHTML, buildPostHTML());

        statusBox.textContent = "> COMMITTING NEW POST...";

        const putRes = await fetch(apiUrl, {
          method: "PUT",
          headers: {
            "Authorization": `Bearer ${token}`,
            "Accept": "application/vnd.github.v3+json",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            message: `Add post: ${postTitle}`,
            content: utf8ToBase64(updatedHTML),
            sha: fileData.sha
          })
        });

        if (!putRes.ok) {
          throw new Error(`Ошибка сохранения (${putRes.status})`);
        }

        statusBox.style.color = "#1eff00";
        statusBox.textContent = "> SUCCESS! Статья отправлена на GitHub. Сайт обновится через ~30-60 сек.";

        document.getElementById("post-title-input").value = "";
        document.getElementById("post-tags-input").value = "";
        bodyTextarea.value = "";
      } catch (err) {
        statusBox.style.color = "#ff3333";
        statusBox.textContent = `> FAILED: ${err.message}`;
      } finally {
        publishBtn.disabled = false;
      }
    };
  }
});
