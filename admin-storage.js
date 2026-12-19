window.AdminStorage = {
  utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (const byte of bytes) {
      bin += String.fromCharCode(byte);
    }
    return btoa(bin);
  },

  base64ToUtf8(str) {
    const bin = atob(str.replace(/\s/g, ""));
    const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  },

  escapeHTML(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  // Форматирование тела статьи в HTML
  formatPostBody(rawBody) {
    let body = rawBody.trim();
    if (body && !body.startsWith("<")) {
      return body.split("\n")
        .filter(line => line.trim() !== "")
        .map(line => {
          const trimmed = line.trim();
          if (/^<(img|div|pre|p|h[1-6]|ul|ol|blockquote|iframe|video)\b/i.test(trimmed)) {
            return `          ${trimmed}`;
          }
          return `          <p>${this.escapeHTML(line)}</p>`;
        })
        .join("\n");
    }
    return body ? `          ${body}` : "";
  },

  // Сборка HTML-блока новой статьи
  buildPostHTML(title, tags, rawBody) {
    const cleanTitle = this.escapeHTML(title.trim() || "LOG_NEW.TXT");
    const cleanTags = this.escapeHTML(tags.trim());
    const body = this.formatPostBody(rawBody);

    const tagsAttr = cleanTags ? ` data-tags="${cleanTags}"` : "";
    return `        <article class="post-block"${tagsAttr}>\n          <h3>${cleanTitle}</h3>\n${body}\n        </article>`;
  },

  // Сборка объекта статьи для posts.json
  buildPostRecord(title, tags, rawBody) {
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim() || "LOG_NEW.TXT",
      tags: tags.trim(),
      bodyHtml: this.formatPostBody(rawBody).trim(),
      createdAt: new Date().toISOString()
    };
  },

  parsePostsJSON(rawText) {
    const trimmed = (rawText || "").trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      throw new Error("Формат posts.json повреждён (ожидается массив).");
    }
    return parsed;
  },

  insertPostIntoJSON(rawText, postRecord) {
    const posts = this.parsePostsJSON(rawText);
    posts.push(postRecord);
    return JSON.stringify(posts, null, 2) + "\n";
  },

  removePostFromJSON(rawText, targetTitle, targetId = "") {
    const posts = this.parsePostsJSON(rawText);
    const normalizedTarget = targetTitle.trim();
    let removeIndex = -1;

    if (targetId) {
      removeIndex = posts.findIndex(item => item && item.id === targetId);
    }
    if (removeIndex === -1) {
      for (let i = posts.length - 1; i >= 0; i--) {
        if (posts[i] && String(posts[i].title || "").trim() === normalizedTarget) {
          removeIndex = i;
          break;
        }
      }
    }

    if (removeIndex === -1) {
      throw new Error(`Статья "${targetTitle}" не найдена в posts.json.`);
    }

    posts.splice(removeIndex, 1);
    return JSON.stringify(posts, null, 2) + "\n";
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

  // Удаление статьи из кода index.html по заголовку (удаляет последнюю совпавшую запись)
  removePostFromHTML(currentHTML, targetTitle) {
    const normalizedTarget = targetTitle.trim();
    const parser = new DOMParser();
    const articleRegex = /[ \t]*<article\b[^>]*class="[^"]*\bpost-block\b[^"]*"[^>]*>[\s\S]*?<\/article>[ \t]*(?:\r?\n)?/gi;

    let matchToDelete = null;
    let match;
    while ((match = articleRegex.exec(currentHTML)) !== null) {
      const fragmentDoc = parser.parseFromString(match[0], "text/html");
      const h3 = fragmentDoc.querySelector("h3");
      if (h3 && h3.textContent.trim() === normalizedTarget) {
        matchToDelete = { start: match.index, end: match.index + match[0].length };
      }
    }

    if (!matchToDelete) {
      throw new Error(`Статья "${targetTitle}" не найдена в коде файла.`);
    }

    return currentHTML.slice(0, matchToDelete.start) + currentHTML.slice(matchToDelete.end);
  },

  // Запись в локальный файл через File System Access API
  async updateLocalFile(transformCallback, preferredType = "any") {
    if (!window.showOpenFilePicker) {
      throw new Error("Браузер не поддерживает прямую запись на диск.");
    }

    const accept = preferredType === "json"
      ? { "application/json": [".json"] }
      : { "application/json": [".json"], "text/html": [".html"] };

    const [fileHandle] = await window.showOpenFilePicker({
      types: [{ description: "Blog Files (posts.json / index.html)", accept }],
      multiple: false
    });

    const file = await fileHandle.getFile();
    const currentText = await file.text();
    const updatedText = transformCallback(currentText, file.name);

    const writable = await fileHandle.createWritable();
    await writable.write(updatedText);
    await writable.close();
  },

  // Обновление файла в репозитории через GitHub API
  async updateGitHubFile(repo, filePath, token, commitMessage, transformCallback, options = {}) {
    const host = ["api", "github", "com"].join(".");
    const apiUrl = `https://${host}/repos/${repo}/contents/${filePath}`;

    const getRes = await fetch(apiUrl, {
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/vnd.github.v3+json"
      },
      cache: "no-store"
    });

    let currentContent = "";
    let sha = undefined;

    if (getRes.status === 404 && options.allowCreate) {
      currentContent = "";
    } else if (!getRes.ok) {
      throw new Error(`Ошибка доступа к GitHub (${getRes.status}). Проверьте репозиторий и токен.`);
    } else {
      const fileData = await getRes.json();
      currentContent = this.base64ToUtf8(fileData.content);
      sha = fileData.sha;
    }

    const updatedContent = transformCallback(currentContent);
    const payload = {
      message: commitMessage,
      content: this.utf8ToBase64(updatedContent)
    };
    if (sha) {
      payload.sha = sha;
    }

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (!putRes.ok) {
      throw new Error(`Ошибка сохранения на GitHub (${putRes.status})`);
    }
  },

  // Загрузка бинарного файла (картинки) в репозиторий через GitHub API
  async uploadGitHubBinaryFile(repo, filePath, token, commitMessage, base64Content) {
    const host = ["api", "github", "com"].join(".");
    const apiUrl = `https://${host}/repos/${repo}/contents/${filePath}`;

    const putRes = await fetch(apiUrl, {
      method: "PUT",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message: commitMessage,
        content: base64Content
      })
    });

    if (!putRes.ok) {
      throw new Error(`Ошибка загрузки ${filePath} на GitHub (${putRes.status})`);
    }
  }
};
