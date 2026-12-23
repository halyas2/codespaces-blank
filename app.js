const STORAGE_KEY = "dasibom-wrong-notes-v1";

const elements = {
  today: document.querySelector("#today-label"),
  total: document.querySelector("#total-stat"),
  due: document.querySelector("#due-stat"),
  reviewed: document.querySelector("#reviewed-stat"),
  subjects: document.querySelector("#subject-stat"),
  sidebarCount: document.querySelector("#sidebar-count"),
  notesCount: document.querySelector("#notes-count"),
  notesList: document.querySelector("#notes-list"),
  emptyState: document.querySelector("#empty-state"),
  emptyTitle: document.querySelector("#empty-title"),
  emptyCopy: document.querySelector("#empty-copy"),
  search: document.querySelector("#search-input"),
  subjectFilter: document.querySelector("#subject-filter"),
  reviewBannerCopy: document.querySelector("#review-banner-copy"),
  reviewDialog: document.querySelector("#review-dialog"),
  noteDialog: document.querySelector("#note-dialog"),
  noteForm: document.querySelector("#note-form"),
  toast: document.querySelector("#toast"),
};

let notes = loadNotes();
let activeFilter = "all";
let sortNewestFirst = true;
let reviewQueue = [];
let reviewIndex = 0;
let activeReviewNote = null;
let toastTimer;

function loadNotes() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter((note) =>
      note &&
      typeof note.id === "string" &&
      typeof note.subject === "string" &&
      typeof note.question === "string" &&
      typeof note.answer === "string"
    ).map((note) => ({
      id: note.id,
      subject: note.subject,
      question: note.question,
      answer: note.answer,
      reason: typeof note.reason === "string" ? note.reason : "",
      createdAt: validDate(note.createdAt) ? note.createdAt : new Date().toISOString(),
      nextReview: validDate(note.nextReview) ? note.nextReview : new Date(0).toISOString(),
      reviewCount: Number.isInteger(note.reviewCount) && note.reviewCount >= 0 ? note.reviewCount : 0,
    }));
  } catch (error) {
    console.error("저장된 오답노트를 불러오지 못했습니다.", error);
    return [];
  }
}

function validDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function saveNotes() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  } catch (error) {
    console.error("오답노트를 저장하지 못했습니다.", error);
    showToast("저장 공간이 부족해요. 브라우저 저장 공간을 확인해 주세요.");
    return false;
  }
  return true;
}

function isDue(note) {
  return Date.parse(note.nextReview) <= Date.now();
}

function formatDate(value) {
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(new Date(value));
}

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function render() {
  const dueCount = notes.filter(isDue).length;
  const reviewedCount = notes.reduce((sum, note) => sum + note.reviewCount, 0);
  const subjects = [...new Set(notes.map((note) => note.subject.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
  const selectedSubject = elements.subjectFilter.value;

  elements.today.textContent = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(new Date());
  elements.total.innerHTML = `${notes.length}<span>개</span>`;
  elements.due.innerHTML = `${dueCount}<span>개</span>`;
  elements.reviewed.innerHTML = `${reviewedCount}<span>회</span>`;
  elements.subjects.innerHTML = `${subjects.length}<span>개</span>`;
  elements.sidebarCount.textContent = String(notes.length);
  elements.notesCount.textContent = String(notes.length);
  elements.reviewBannerCopy.textContent = dueCount
    ? `오늘 복습할 오답 ${dueCount}개를 확인하고 기억을 오래 남겨보세요.`
    : notes.length
      ? "오늘 복습할 오답은 없어요. 새로운 문제를 기록해 볼까요?"
      : "오답을 기록하면 복습할 때 다시 만날 수 있어요.";

  elements.subjectFilter.innerHTML = '<option value="all">모든 과목</option>' +
    subjects.map((subject) => `<option value="${escapeHTML(subject)}">${escapeHTML(subject)}</option>`).join("");
  elements.subjectFilter.value = subjects.includes(selectedSubject) ? selectedSubject : "all";

  let visibleNotes = [...notes];
  if (elements.subjectFilter.value !== "all") {
    visibleNotes = visibleNotes.filter((note) => note.subject === elements.subjectFilter.value);
  }
  const query = elements.search.value.trim().toLocaleLowerCase("ko");
  if (query) {
    visibleNotes = visibleNotes.filter((note) =>
      `${note.subject} ${note.question} ${note.answer} ${note.reason}`.toLocaleLowerCase("ko").includes(query),
    );
  }
  if (activeFilter === "due") visibleNotes = visibleNotes.filter(isDue);
  if (activeFilter === "mastered") visibleNotes = visibleNotes.filter((note) => note.reviewCount > 0 && !isDue(note));
  visibleNotes.sort((a, b) => sortNewestFirst
    ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
    : Date.parse(a.createdAt) - Date.parse(b.createdAt));

  elements.notesList.innerHTML = visibleNotes.map(noteCard).join("");
  elements.emptyState.hidden = visibleNotes.length > 0;
  elements.notesList.hidden = visibleNotes.length === 0;
  if (notes.length === 0) {
    elements.emptyTitle.textContent = "첫 오답을 기록해볼까요?";
    elements.emptyCopy.innerHTML = "틀린 문제와 헷갈렸던 이유를 적어두면<br />다음엔 같은 문제를 더 쉽게 풀 수 있어요.";
  } else {
    elements.emptyTitle.textContent = "조건에 맞는 오답이 없어요";
    elements.emptyCopy.textContent = "검색어나 필터를 바꾸거나 새 오답을 기록해 보세요.";
  }
}

function noteCard(note) {
  const dueLabel = isDue(note) ? "복습 예정" : "다음 복습 " + formatDate(note.nextReview);
  const dueClass = isDue(note) ? "" : " done";
  const reviewLabel = note.reviewCount ? `복습 <b>${note.reviewCount}회</b>` : "아직 복습 전";
  return `
    <article class="note-card" data-note-id="${escapeHTML(note.id)}">
      <div class="note-card-top">
        <span class="subject-pill">${escapeHTML(note.subject)}</span>
        <span class="note-date">${formatDate(note.createdAt)} 기록</span>
        <span class="due-pill${dueClass}">${dueLabel}</span>
      </div>
      <p class="note-question">${escapeHTML(note.question)}</p>
      <div class="answer-preview" id="answer-${escapeHTML(note.id)}">
        <strong>정답 및 핵심 내용</strong><p>${escapeHTML(note.answer)}</p>
        ${note.reason ? `<p class="preview-reason">틀린 이유 · ${escapeHTML(note.reason)}</p>` : ""}
      </div>
      <div class="note-footer">
        <div class="note-meta"><span>↻ ${reviewLabel}</span></div>
        <div class="note-actions">
          <button class="note-action" data-action="answer" type="button">정답 보기</button>
          <button class="note-action" data-action="edit" type="button">수정</button>
          <button class="note-action delete" data-action="delete" type="button">삭제</button>
        </div>
      </div>
    </article>`;
}

function openNoteDialog(note = null) {
  elements.noteForm.reset();
  document.querySelector("#note-id").value = note?.id ?? "";
  document.querySelector("#note-subject").value = note?.subject ?? "";
  document.querySelector("#note-question").value = note?.question ?? "";
  document.querySelector("#note-answer").value = note?.answer ?? "";
  document.querySelector("#note-reason").value = note?.reason ?? "";
  document.querySelector("#note-dialog-title").textContent = note ? "오답 수정하기" : "오답 기록하기";
  elements.noteDialog.showModal();
  document.querySelector("#note-subject").focus();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("show"), 2600);
}

function startReview() {
  reviewQueue = notes.filter(isDue).sort((a, b) => Date.parse(a.nextReview) - Date.parse(b.nextReview));
  reviewIndex = 0;
  if (!reviewQueue.length) {
    showToast(notes.length ? "오늘 복습할 오답이 없어요!" : "먼저 오답을 기록해 주세요.");
    return;
  }
  showReviewCard();
  elements.reviewDialog.showModal();
}

function showReviewCard() {
  activeReviewNote = reviewQueue[reviewIndex];
  document.querySelector("#review-subject").textContent = activeReviewNote.subject;
  document.querySelector("#review-position").textContent = `${reviewIndex + 1} / ${reviewQueue.length}`;
  document.querySelector("#review-question").textContent = activeReviewNote.question;
  document.querySelector("#review-answer").textContent = activeReviewNote.answer;
  document.querySelector("#review-reason").textContent = activeReviewNote.reason;
  document.querySelector("#reason-block").hidden = !activeReviewNote.reason;
  document.querySelector("#answer-area").hidden = true;
  document.querySelector("#reveal-answer-button").hidden = false;
  document.querySelector("#review-ratings").hidden = true;
}

function rateReview(rating) {
  if (!activeReviewNote) return;
  const intervals = { again: 1, good: 3, easy: 7 };
  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + intervals[rating]);
  const target = notes.find((note) => note.id === activeReviewNote.id);
  if (!target) return;
  target.nextReview = nextReview.toISOString();
  target.reviewCount += 1;
  if (!saveNotes()) return;

  reviewIndex += 1;
  if (reviewIndex < reviewQueue.length) {
    showReviewCard();
  } else {
    elements.reviewDialog.close();
    showToast(`${reviewQueue.length}개의 오답을 복습했어요. 잘했어요!`);
  }
  render();
}

elements.noteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const id = document.querySelector("#note-id").value;
  const data = {
    subject: document.querySelector("#note-subject").value.trim(),
    question: document.querySelector("#note-question").value.trim(),
    answer: document.querySelector("#note-answer").value.trim(),
    reason: document.querySelector("#note-reason").value.trim(),
  };
  if (!data.subject || !data.question || !data.answer) return;

  if (id) {
    const note = notes.find((item) => item.id === id);
    if (!note) return;
    Object.assign(note, data);
  } else {
    notes.unshift({
      id: crypto.randomUUID(),
      ...data,
      createdAt: new Date().toISOString(),
      nextReview: new Date(0).toISOString(),
      reviewCount: 0,
    });
  }
  if (!saveNotes()) return;
  elements.noteDialog.close();
  render();
  showToast(id ? "오답노트를 수정했어요." : "오답을 기록했어요. 복습 때 다시 만나요!");
});

document.querySelector("#add-note-button").addEventListener("click", () => openNoteDialog());
document.querySelector("#empty-add-button").addEventListener("click", () => openNoteDialog());
document.querySelector("#start-review-button").addEventListener("click", startReview);
document.querySelector("#nav-review").addEventListener("click", startReview);
document.querySelector("#help-button").addEventListener("click", () => document.querySelector("#help-dialog").showModal());
document.querySelector("#reveal-answer-button").addEventListener("click", () => {
  document.querySelector("#answer-area").hidden = false;
  document.querySelector("#reveal-answer-button").hidden = true;
  document.querySelector("#review-ratings").hidden = false;
});
document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => document.getElementById(button.dataset.close).close());
});
document.querySelectorAll(".view-tab").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".view-tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    render();
  });
});
document.querySelectorAll(".rating-button").forEach((button) => {
  button.addEventListener("click", () => rateReview(button.dataset.rating));
});
elements.search.addEventListener("input", render);
elements.subjectFilter.addEventListener("change", render);
document.querySelector("#sort-button").addEventListener("click", (event) => {
  sortNewestFirst = !sortNewestFirst;
  event.currentTarget.innerHTML = `${sortNewestFirst ? "최근 기록순" : "오래된 기록순"} <span aria-hidden="true">⌄</span>`;
  render();
});
elements.notesList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const card = button.closest("[data-note-id]");
  const note = notes.find((item) => item.id === card.dataset.noteId);
  if (!note) return;
  if (button.dataset.action === "answer") {
    const preview = card.querySelector(".answer-preview");
    preview.classList.toggle("open");
    button.textContent = preview.classList.contains("open") ? "정답 닫기" : "정답 보기";
  } else if (button.dataset.action === "edit") {
    openNoteDialog(note);
  } else if (button.dataset.action === "delete") {
    if (!window.confirm("이 오답노트를 삭제할까요? 삭제한 기록은 복구할 수 없어요.")) return;
    notes = notes.filter((item) => item.id !== note.id);
    if (saveNotes()) {
      render();
      showToast("오답노트를 삭제했어요.");
    }
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
});

render();
