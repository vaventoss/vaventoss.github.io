document.addEventListener("DOMContentLoaded", () => {
  const Storage = window.AdminStorage;
  const UI = window.AdminUI;

  // Логика удаления поста (вызывается при клике на [ X DELETE_POST ])
  async function handleDeletePost(postElement, postTitle, delBtn) {
    if (!confirm(`Точно удалить запись "${postTitle}"?`)) return;

    const { repo, filePath, token } = UI.getGitHubConfig();
    const isJsonPost = postElement.dataset.source === "json";
    const postId = postElement.dataset.postId || "";
    const targetRemoteFile = isJsonPost
      ? (filePath.endsWith(".json") ? filePath : "posts.json")
      : "index.html";

    delBtn.disabled = true;
    delBtn.textContent = "[ DELETING... ]";

    try {
      if (repo && token) {
        await Storage.updateGitHubFile(
          repo,
          targetRemoteFile,
          token,
          `Delete post: ${postTitle}`,
          (content) => isJsonPost
            ? Storage.removePostFromJSON(content, postTitle, postId)
            : Storage.removePostFromHTML(content, postTitle)
        );
        postElement.remove();
        alert(`Статья "${postTitle}" удалена из репозитория (${targetRemoteFile})! Сайт обновится через ~30-60 сек.`);
      } else {
        await Storage.updateLocalFile((content, fileName) => {
          if (isJsonPost || (fileName && fileName.endsWith(".json"))) {
            return Storage.removePostFromJSON(content, postTitle, postId);
          }
          return Storage.removePostFromHTML(content, postTitle);
        }, isJsonPost ? "json" : "any");
        postElement.remove();
        alert(`Статья "${postTitle}" удалена из локального файла!`);
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        alert(`Ошибка удаления: ${err.message}`);
      }
      delBtn.disabled = false;
      delBtn.textContent = "[ X DELETE_POST ]";
    }
  }

  // Заменяет временные ID картинок на Data URL (для локального сохранения и HTML_CODE)
  function resolveImagesToDataUrls(body, pendingImages) {
    let resolved = body;
    for (const [pendingId, imgData] of Object.entries(pendingImages)) {
      if (resolved.includes(pendingId)) {
        resolved = resolved.split(pendingId).join(imgData.dataUrl);
      }
    }
    return resolved;
  }

  // Загружает использованные картинки на GitHub и заменяет временные ID на пути в репозитории
  async function uploadAndResolveGitHubImages(body, pendingImages, repo, token) {
    const usedEntries = Object.entries(pendingImages).filter(([id]) => body.includes(id));
    let resolved = body;

    for (let i = 0; i < usedEntries.length; i++) {
      const [pendingId, imgData] = usedEntries[i];
      const remotePath = `images/${Date.now()}-${i}-${imgData.safeName}`;
      UI.setStatus(`> UPLOADING IMAGE ${i + 1}/${usedEntries.length}: ${imgData.fileName}...`, "#ffb000");

      await Storage.uploadGitHubBinaryFile(
        repo,
        remotePath,
        token,
        `Add image: ${imgData.safeName}`,
        imgData.base64
      );

      resolved = resolved.split(pendingId).join(remotePath);
    }

    return resolved;
  }

  // Запускаем интерфейс админки
  UI.init(handleDeletePost);

  // Кнопка предпросмотра HTML
  const genBtn = document.getElementById("generate-code-btn");
  if (genBtn) {
    genBtn.onclick = () => {
      UI.insertCurrentImageSelection();
      const { title, tags, body } = UI.getPostFormData();
      const resolvedBody = resolveImagesToDataUrls(body, UI.getPendingImages());
      const out = document.getElementById("generated-output");
      if (out) {
        out.style.display = "block";
        out.value = Storage.buildPostHTML(title, tags, resolvedBody);
      }
    };
  }

  // Кнопка сохранения в локальный index.html
  const saveLocalBtn = document.getElementById("save-local-btn");
  if (saveLocalBtn) {
    saveLocalBtn.onclick = async () => {
      UI.insertCurrentImageSelection();
      const { title, tags, body } = UI.getPostFormData();
      if (!title || !body) {
        UI.setStatus("> ERROR: Заполните заголовок и текст статьи!", "#ff3333");
        return;
      }

      try {
        UI.setStatus("> ВЫБЕРИТЕ ФАЙЛ posts.json (ИЛИ index.html)...", "#ffb000");
        const resolvedBody = resolveImagesToDataUrls(body, UI.getPendingImages());

        await Storage.updateLocalFile((content, fileName) => {
          if (fileName && fileName.endsWith(".json")) {
            const record = Storage.buildPostRecord(title, tags, resolvedBody);
            return Storage.insertPostIntoJSON(content, record);
          }
          const newPostHTML = Storage.buildPostHTML(title, tags, resolvedBody);
          return Storage.insertPostIntoHTML(content, newPostHTML);
        });

        UI.setStatus("> SAVED! Записано в файл. Обновите страницу (F5).", "#1eff00");
        UI.clearPostForm();
      } catch (err) {
        if (err.name !== "AbortError") {
          UI.setStatus(`> FAILED: ${err.message}`, "#ff3333");
        } else {
          UI.setStatus("");
        }
      }
    };
  }

  // Кнопка публикации на GitHub
  const publishBtn = document.getElementById("publish-gh-btn");
  if (publishBtn) {
    publishBtn.onclick = async () => {
      const { repo, filePath, token } = UI.getGitHubConfig();
      UI.insertCurrentImageSelection();
      const { title, tags, body } = UI.getPostFormData();

      if (!repo || !token) {
        UI.setStatus("> ERROR: Откройте настройки GitHub выше и укажите USER/REPO и TOKEN!", "#ff3333");
        return;
      }
      if (!title || !body) {
        UI.setStatus("> ERROR: Заполните заголовок и текст статьи!", "#ff3333");
        return;
      }

      const targetFile = filePath.endsWith(".json") ? filePath : "posts.json";
      UI.saveSettings(repo, targetFile, token);
      publishBtn.disabled = true;
      UI.setStatus("> CONNECTING TO GITHUB API...", "#ffb000");

      try {
        const resolvedBody = await uploadAndResolveGitHubImages(body, UI.getPendingImages(), repo, token);
        UI.setStatus(`> PUBLISHING POST TO ${targetFile}...`, "#ffb000");
        const postRecord = Storage.buildPostRecord(title, tags, resolvedBody);

        await Storage.updateGitHubFile(
          repo,
          targetFile,
          token,
          `Add post: ${title}`,
          (raw) => Storage.insertPostIntoJSON(raw, postRecord),
          { allowCreate: true }
        );

        UI.setStatus(`> SUCCESS! Статья сохранена в ${targetFile} на GitHub. Сайт обновится через ~30-60 сек.`, "#1eff00");
        UI.clearPostForm();
      } catch (err) {
        UI.setStatus(`> FAILED: ${err.message}`, "#ff3333");
      } finally {
        publishBtn.disabled = false;
      }
    };
  }
});
