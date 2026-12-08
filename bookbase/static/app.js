const state = {
  chapters: [],
  activeChapterId: null,
  backStack: [],
  forwardStack: [],
  deletedStack: [],
  autosaveTimer: null,
  metaMode: "create",
  editChapterId: null,
  linkSelection: null,
  modalTags: [],
};

const contentsView = document.getElementById("contents-view");
const chapterView = document.getElementById("chapter-view");
const tabContents = document.getElementById("tab-contents");
const tabChapter = document.getElementById("tab-chapter");
const tableBody = document.querySelector("#contents-table tbody");
const editor = document.getElementById("editor");
const editorHighlight = document.getElementById("editor-highlight");
const renderBox = document.getElementById("render");
const backBtn = document.getElementById("back-btn");
const forwardBtn = document.getElementById("forward-btn");
const activeChapterLabel = document.getElementById("active-chapter-label");
const newChapterButton = document.getElementById("new-chapter-button");
const metaModal = document.getElementById("meta-modal");
const metaModalTitle = document.getElementById("meta-modal-title");
const metaId = document.getElementById("meta-id");
const metaName = document.getElementById("meta-name");
const metaSave = document.getElementById("meta-save");
const metaCancel = document.getElementById("meta-cancel");
const tagInput = document.getElementById("tag-input");
const tagChips = document.getElementById("tag-chips");
const tagSuggestions = document.getElementById("tag-suggestions");
const linkModal = document.getElementById("link-modal");
const linkQuery = document.getElementById("link-query");
const linkSuggestions = document.getElementById("link-suggestions");
const linkCancel = document.getElementById("link-cancel");

function escHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function updateEditorHighlight() {
  const escaped = escHtml(editor.value);
  const highlighted = escaped.replace(
    /reference_by_id\(".*?",\s*\d+\)/g,
    (token) => `<span class="ref-token">${token}</span>`
  );
  editorHighlight.innerHTML = `${highlighted}\n`;
  editorHighlight.scrollTop = editor.scrollTop;
  editorHighlight.scrollLeft = editor.scrollLeft;
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

function switchToContents() {
  contentsView.classList.add("active");
  chapterView.classList.remove("active");
  tabContents.classList.add("active");
  tabChapter.classList.remove("active");
}

function switchToChapter() {
  if (!state.activeChapterId) {
    return;
  }
  contentsView.classList.remove("active");
  chapterView.classList.add("active");
  tabContents.classList.remove("active");
  tabChapter.classList.add("active");
}

function chapterById(chapterId) {
  return state.chapters.find((c) => c.id === chapterId) || null;
}

function updateHistoryButtons() {
  backBtn.disabled = state.backStack.length === 0;
  forwardBtn.disabled = state.forwardStack.length === 0;
}

function setActiveChapter(chapterId, fromHistory = false) {
  if (!chapterId) return;
  if (!fromHistory && state.activeChapterId && state.activeChapterId !== chapterId) {
    state.backStack.push(state.activeChapterId);
    state.forwardStack = [];
  }
  state.activeChapterId = chapterId;
  tabChapter.disabled = false;
  const chapter = chapterById(chapterId);
  activeChapterLabel.textContent = chapter ? `#${chapter.id}: ${chapter.name}` : `#${chapterId}`;
  if (chapter) {
    editor.value = chapter.body || "";
    updateEditorHighlight();
    refreshRenderedChapter();
  }
  switchToChapter();
  updateHistoryButtons();
}

async function loadChapters() {
  const data = await fetchJSON("/api/chapters?include_body=1");
  state.chapters = data.chapters;
  renderContents();
}

function closeRowMenu() {
  const menu = document.querySelector(".row-menu");
  if (menu) menu.remove();
}

function showRowMenu(evt, chapter) {
  closeRowMenu();
  const menu = document.createElement("div");
  menu.className = "row-menu";
  menu.style.left = `${evt.pageX}px`;
  menu.style.top = `${evt.pageY}px`;
  const deleteBtn = document.createElement("button");
  deleteBtn.textContent = "Delete";
  deleteBtn.onclick = async () => {
    await deleteChapter(chapter.id);
    closeRowMenu();
  };
  const editBtn = document.createElement("button");
  editBtn.textContent = "Edit meta fields";
  editBtn.onclick = () => {
    openMetaModal("edit", chapter);
    closeRowMenu();
  };
  menu.appendChild(editBtn);
  menu.appendChild(deleteBtn);
  document.body.appendChild(menu);
}

function renderContents() {
  tableBody.innerHTML = "";
  state.chapters
    .slice()
    .sort((a, b) => a.id - b.id)
    .forEach((chapter) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${chapter.id}</td><td>${escHtml(chapter.name)}</td><td>${escHtml(chapter.tags.join(", "))}</td>`;
      tr.addEventListener("dblclick", () => setActiveChapter(chapter.id));
      tr.addEventListener("click", (evt) => showRowMenu(evt, chapter));
      tableBody.appendChild(tr);
    });
}

async function refreshRenderedChapter() {
  const body = editor.value;
  const data = await fetchJSON("/api/render", {
    method: "POST",
    body: JSON.stringify({ body }),
  });
  renderBox.innerHTML = data.html;
}

async function autosaveBody() {
  if (!state.activeChapterId) return;
  const chapter = chapterById(state.activeChapterId);
  if (!chapter) return;
  chapter.body = editor.value;
  await fetchJSON(`/api/chapters/${state.activeChapterId}/body`, {
    method: "PATCH",
    body: JSON.stringify({ body: editor.value }),
  });
}

function scheduleAutosave() {
  if (state.autosaveTimer) clearTimeout(state.autosaveTimer);
  state.autosaveTimer = setTimeout(() => {
    autosaveBody().catch(console.error);
  }, 300);
}

function insertAtSelection(text) {
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const before = editor.value.slice(0, start);
  const selected = editor.value.slice(start, end);
  const after = editor.value.slice(end);
  editor.value = `${before}${text(selected)}${after}`;
  updateEditorHighlight();
  const newPos = before.length + text(selected).length;
  editor.selectionStart = newPos;
  editor.selectionEnd = newPos;
  scheduleAutosave();
  refreshRenderedChapter().catch(console.error);
}

function handleEditorHotkeys(evt) {
  if (!(evt.ctrlKey || evt.metaKey)) return;
  const key = evt.key.toLowerCase();
  if (key === "b") {
    evt.preventDefault();
    insertAtSelection((s) => `**${s || "bold"}**`);
  } else if (key === "t") {
    evt.preventDefault();
    insertAtSelection(
      () =>
        "\n|   |   |   |\n|---|---|---|\n|   |   |   |\n|   |   |   |\n|   |   |   |\n"
    );
  } else if (key === "u") {
    evt.preventDefault();
    openLinkModal();
  } else if (key === "n") {
    evt.preventDefault();
    openMetaModal("create", null);
  } else if (key === "z" && state.deletedStack.length > 0) {
    evt.preventDefault();
    restoreLastDeleted().catch(console.error);
  }
}

function nextChapterId() {
  return state.chapters.reduce((m, c) => Math.max(m, c.id), 0) + 1;
}

function drawTagChips() {
  tagChips.innerHTML = "";
  state.modalTags.forEach((tag) => {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = tag;
    tagChips.appendChild(chip);
  });
}

async function showTagSuggestions(query) {
  const data = await fetchJSON(`/api/tags?q=${encodeURIComponent(query)}`);
  if (data.tags.length === 0) {
    tagSuggestions.classList.add("hidden");
    tagSuggestions.innerHTML = "";
    return;
  }
  tagSuggestions.innerHTML = "";
  data.tags.forEach((tag) => {
    if (state.modalTags.some((x) => x.toLowerCase() === tag.toLowerCase())) return;
    const row = document.createElement("div");
    row.className = "suggestion";
    row.textContent = tag;
    row.onclick = () => {
      state.modalTags.push(tag);
      tagInput.value = "";
      drawTagChips();
      tagSuggestions.classList.add("hidden");
    };
    tagSuggestions.appendChild(row);
  });
  tagSuggestions.classList.remove("hidden");
}

function openMetaModal(mode, chapter) {
  state.metaMode = mode;
  state.editChapterId = chapter ? chapter.id : null;
  state.modalTags = chapter ? [...chapter.tags] : [];
  drawTagChips();
  tagInput.value = "";
  tagSuggestions.classList.add("hidden");
  tagSuggestions.innerHTML = "";
  metaName.value = chapter ? chapter.name : "";
  metaId.value = chapter ? chapter.id : nextChapterId();
  metaModalTitle.textContent = mode === "create" ? "New chapter" : "Edit chapter";
  metaSave.textContent = mode === "create" ? "Create" : "Save changes";
  metaModal.classList.remove("hidden");
}

function closeMetaModal() {
  metaModal.classList.add("hidden");
}

async function submitMetaModal() {
  const name = metaName.value.trim();
  const tags = state.modalTags;
  if (!name || tags.length === 0) {
    alert("Name and tags are required.");
    return;
  }
  if (state.metaMode === "create") {
    const chapter = await fetchJSON("/api/chapters", {
      method: "POST",
      body: JSON.stringify({ name, tags, body: "" }),
    });
    state.chapters.push(chapter);
    renderContents();
    setActiveChapter(chapter.id);
  } else {
    const existing = chapterById(state.editChapterId);
    const chapter = await fetchJSON(`/api/chapters/${state.editChapterId}`, {
      method: "PUT",
      body: JSON.stringify({ name, tags, body: existing ? existing.body : "" }),
    });
    const idx = state.chapters.findIndex((c) => c.id === chapter.id);
    if (idx >= 0) state.chapters[idx] = chapter;
    renderContents();
    if (state.activeChapterId === chapter.id) {
      activeChapterLabel.textContent = `#${chapter.id}: ${chapter.name}`;
    }
  }
  closeMetaModal();
}

async function deleteChapter(chapterId) {
  const chapter = await fetchJSON(`/api/chapters/${chapterId}`, { method: "DELETE" });
  state.deletedStack.push(chapter);
  state.chapters = state.chapters.filter((c) => c.id !== chapterId);
  if (state.activeChapterId === chapterId) {
    state.activeChapterId = null;
    tabChapter.disabled = true;
    switchToContents();
  }
  renderContents();
}

async function restoreLastDeleted() {
  const chapter = state.deletedStack.pop();
  if (!chapter) return;
  const restored = await fetchJSON("/api/chapters/restore", {
    method: "POST",
    body: JSON.stringify(chapter),
  });
  state.chapters.push(restored);
  renderContents();
}

function suggestionScore(name, query) {
  const n = name.toLowerCase();
  const q = query.toLowerCase();
  if (!q) return 1;
  if (n === q) return 100;
  if (n.startsWith(q)) return 50;
  if (n.includes(q)) return 20;
  return 0;
}

function openLinkModal() {
  const selectedText = editor.value.slice(editor.selectionStart, editor.selectionEnd).trim();
  state.linkSelection = {
    start: editor.selectionStart,
    end: editor.selectionEnd,
    text: selectedText,
  };
  linkQuery.value = selectedText;
  linkModal.classList.remove("hidden");
  renderLinkSuggestions();
}

function closeLinkModal() {
  linkModal.classList.add("hidden");
}

function renderLinkSuggestions() {
  const query = linkQuery.value.trim();
  const ranked = state.chapters
    .map((c) => ({ chapter: c, score: suggestionScore(c.name, query) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.chapter.id - b.chapter.id)
    .slice(0, 8);
  linkSuggestions.innerHTML = "";
  ranked.forEach(({ chapter }) => {
    const row = document.createElement("div");
    row.className = "suggestion";
    row.textContent = `${chapter.name} (#${chapter.id})`;
    row.onclick = () => {
      const label = state.linkSelection.text || chapter.name;
      const token = `reference_by_id("${label.replaceAll('"', '\\"')}", ${chapter.id})`;
      const before = editor.value.slice(0, state.linkSelection.start);
      const after = editor.value.slice(state.linkSelection.end);
      editor.value = `${before}${token}${after}`;
      updateEditorHighlight();
      closeLinkModal();
      scheduleAutosave();
      refreshRenderedChapter().catch(console.error);
    };
    linkSuggestions.appendChild(row);
  });
}

function hookEvents() {
  tabContents.onclick = () => switchToContents();
  tabChapter.onclick = () => switchToChapter();
  newChapterButton.onclick = () => openMetaModal("create", null);
  metaCancel.onclick = closeMetaModal;
  metaSave.onclick = () => submitMetaModal().catch((e) => alert(e.message));
  linkCancel.onclick = closeLinkModal;
  linkQuery.oninput = () => renderLinkSuggestions();
  tagInput.oninput = () => {
    showTagSuggestions(tagInput.value).catch(console.error);
  };
  tagInput.onkeydown = (evt) => {
    if (evt.key === "Escape") {
      evt.preventDefault();
      tagSuggestions.classList.add("hidden");
      return;
    }
    if (evt.key === "Enter") {
      evt.preventDefault();
      const value = tagInput.value.trim();
      if (value) {
        state.modalTags.push(value);
        state.modalTags = [...new Set(state.modalTags.map((t) => t.trim()).filter(Boolean))];
        drawTagChips();
        tagInput.value = "";
        tagSuggestions.classList.add("hidden");
      }
    }
  };
  editor.oninput = () => {
    updateEditorHighlight();
    scheduleAutosave();
    refreshRenderedChapter().catch(console.error);
  };
  editor.onscroll = () => updateEditorHighlight();
  editor.onkeydown = handleEditorHotkeys;
  renderBox.addEventListener("click", (evt) => {
    const target = evt.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.matches("a[data-chapter-id]")) {
      evt.preventDefault();
      const chapterId = Number(target.dataset.chapterId);
      if (!Number.isNaN(chapterId)) setActiveChapter(chapterId);
    }
  });
  backBtn.onclick = () => {
    if (state.backStack.length === 0) return;
    if (state.activeChapterId) state.forwardStack.push(state.activeChapterId);
    const previous = state.backStack.pop();
    setActiveChapter(previous, true);
  };
  forwardBtn.onclick = () => {
    if (state.forwardStack.length === 0) return;
    if (state.activeChapterId) state.backStack.push(state.activeChapterId);
    const next = state.forwardStack.pop();
    setActiveChapter(next, true);
  };
  document.addEventListener("click", (evt) => {
    const target = evt.target;
    if (!(target instanceof HTMLElement)) return;
    if (!target.closest(".row-menu") && !target.closest("#contents-table")) {
      closeRowMenu();
    }
  });
  document.addEventListener("keydown", (evt) => {
    if (!(evt.ctrlKey || evt.metaKey)) return;
    if (evt.key.toLowerCase() === "n") {
      evt.preventDefault();
      openMetaModal("create", null);
    }
    if (evt.key.toLowerCase() === "z" && state.deletedStack.length > 0) {
      evt.preventDefault();
      restoreLastDeleted().catch(console.error);
    }
  });
}

async function boot() {
  hookEvents();
  updateEditorHighlight();
  await loadChapters();
  updateHistoryButtons();
}

boot().catch((e) => {
  console.error(e);
  alert(`Failed to initialize app: ${e.message}`);
});
