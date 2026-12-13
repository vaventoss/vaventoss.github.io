document.addEventListener("DOMContentLoaded", () => {
  const Storage = window.AdminStorage;
  const UI = window.AdminUI;

  // Логика удаления поста (вызывается при клике на [ X DELETE_POST ])
  async function handleDeletePost(postElement, postTitle, delBtn) {
    if (!confirm(`Точно удалить запись "${postTitle}"?`)) return;

    const { repo, filePath, token } = UI.getGitHubConfig();
    delBtn.disabled = true;
    delBtn.textContent = "[ DELETING... ]";

    try {
      if (repo && token) {
        await Storage.updateGitHubFile(
          repo,
          filePath,
          token,
          `Delete post: ${postTitle}`,
          (html) => Storage.removePostFromHTML(html, postTitle)
        );
        postElement.remove();
        alert(`Статья "${postTitle}" удалена из репозитория! Сайт обновится через ~30-60 сек.`);
      } else {
        await Storage.updateLocalFile((html) => Storage.removePostFromHTML(html, postTitle));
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

  // Запускаем интерфейс админки
  UI.init(handleDeletePost);

  // Кнопка предпросмотра HTML
  const genBtn = document.getElementById("generate-code-btn");
  if (genBtn) {
    genBtn.onclick = () => {
      const { title, tags, body } = UI.getPostFormData();
      const out = document.getElementById("generated-output");
      if (out) {
        out.style.display = "block";
        out.value = Storage.buildPostHTML(title, tags, body);
      }
    };
  }

  // Кнопка сохранения в локальный index.html
  const saveLocalBtn = document.getElementById("save-local-btn");
  if (saveLocalBtn) {
    saveLocalBtn.onclick = async () => {
      const { title, tags, body } = UI.getPostFormData();
      if (!title || !body) {
        UI.setStatus("> ERROR: Заполните заголовок и текст статьи!", "#ff3333");
        return;
      }

      try {
        UI.setStatus("> ВЫБЕРИТЕ ВАШ ФАЙЛ index.html...", "#ffb000");
        const newPostHTML = Storage.buildPostHTML(title, tags, body);

        await Storage.updateLocalFile((html) => Storage.insertPostIntoHTML(html, newPostHTML));

        UI.setStatus("> SAVED! Записано в index.html. Обновите страницу (F5).", "#1eff00");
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
      const { title, tags, body } = UI.getPostFormData();

      if (!repo || !token) {
        UI.setStatus("> ERROR: Откройте настройки GitHub выше и укажите USER/REPO и TOKEN!", "#ff3333");
        return;
      }
      if (!title || !body) {
        UI.setStatus("> ERROR: Заполните заголовок и текст статьи!", "#ff3333");
        return;
      }

      UI.saveSettings(repo, filePath, token);
      publishBtn.disabled = true;
      UI.setStatus("> CONNECTING TO GITHUB API...", "#ffb000");

      try {
        const newPostHTML = Storage.buildPostHTML(title, tags, body);

        await Storage.updateGitHubFile(
          repo,
          filePath,
          token,
          `Add post: ${title}`,
          (html) => Storage.insertPostIntoHTML(html, newPostHTML)
        );

        UI.setStatus("> SUCCESS! Статья отправлена на GitHub. Сайт обновится через ~30-60 сек.", "#1eff00");
        UI.clearPostForm();
      } catch (err) {
        UI.setStatus(`> FAILED: ${err.message}`, "#ff3333");
      } finally {
        publishBtn.disabled = false;
      }
    };
  }
});
