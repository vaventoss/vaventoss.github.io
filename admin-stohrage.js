window.AdminStorage = {
  utf8ToBase64(str) {
    return btoa(unescape(encodeURIComponent(str)));
  },

  base64ToUtf8(str) {
    return decodeURIComponent(escape(atob(str.replace(/\n/g, ""))));
  },

  // Сборка HTML-блока новой статьи
  buildPostHTML(title, tags, rawBody) {
    const cleanTitle = title.trim() || "LOG_NEW.TXT";
    const cleanTags = tags.trim();
    let body = rawBody.trim();

    if (body && !body.startsWith("<")) {
      body = body.split("\n")
        .filter(line => line.trim() !== "")
        .map(line => `          <p>${line}</p>`)
        .join("\n");
    } else {
      body = "          " + body;
    }

    const tagsAttr = cleanTags ? ` data-tags="${cleanTags}"` : "";
    return `        <article class="post-block"${tagsAttr}>\n          <h3>${cleanTitle}</h3>\n${body}\n        </article>`;
  },

  // Вставка новой статьи в код index.html
  insertPostIntoHTML(currentHTML, newPostHTML) {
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
  },

  // Удаление статьи из кода index.html по заголовку
  removePostFromHTML(currentHTML, targetTitle) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(currentHTML, "text/html");
    const articles = Array.from(doc.querySelectorAll("#posts-container .post-block"));

    const found = articles.reverse().find(art => {
      const h3 = art.querySelector("h3");
      return h3 && h3.textContent.trim() === targetTitle.trim();
    });

    if (!found) {
      throw new Error(`Статья "${targetTitle}" не найдена в коде файла.`);
    }

    const escapedTitle = targetTitle.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const blockRegex = new RegExp(
      `[ \\t]*<article class="post-block"[^>]*>\\s*<h3>\\s*${escapedTitle}\\s*<\\/h3>[\\s\\S]*?<\\/article>\\s*`,
      "i"
    );

    if (!blockRegex.test(currentHTML)) {
      throw new Error("Не удалось точно сопоставить блок в разметке.");
    }

    return currentHTML.replace(blockRegex, "\n");
  },

  // Запись в локальный файл через File System Access API
  async updateLocalFile(transformCallback) {
    if (!window.showOpenFilePicker) {
      throw new Error("Браузер не поддерживает прямую запись на диск.");
    }

    const [fileHandle] = await window.showOpenFilePicker({
      types: [{ description: "HTML Files", accept: { "text/html": [".html"] } }],
      multiple: false
    });

    const file = await fileHandle.getFile();
    const currentHTML = await file.text();
    const updatedHTML = transformCallback(currentHTML);

    const writable = await fileHandle.createWritable();
    await writable.write(updatedHTML);
    await writable.close();
  },

  // Обновление файла в репозитории через GitHub API
  async updateGitHubFile(repo, filePath, token, commitMessage, transformCallback) {
    const host = ["api", "github", "com"].join(".");
    const apiUrl = `https://${host}/repos/${repo}/contents/${filePath}`;

    const getRes = await fetch(apiUrl, {
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/vnd.github.v3+json"
      }
    });

    if (!getRes.ok) {
      throw new Error(`Ошибка доступа к GitHub (${getRes.status}). Проверьте репозиторий и токен.`);
    }

    const fileData = await getRes.json();
    const currentHTML = this.base64ToUtf8(fileData.content);
    const updatedHTML = transformCallback(currentHTML);

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: commitMessage,
        content: this.utf8ToBase64(updatedHTML),
        sha: fileData.sha
      })
    });

    if (!putRes.ok) {
      throw new Error(`Ошибка сохранения на GitHub (${putRes.status})`);
    }
  }
};
