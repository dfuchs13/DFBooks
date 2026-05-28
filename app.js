import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs";

const CONTACT_EMAIL = "derekfuchsberger@gmail.com";

const books = [
  {
    title: "Foxes Go!",
    description: "A playful children's book ready to flip through online.",
    file: "books/Foxes_Go.pdf",
  },
  {
    title: "Shark Adventure",
    description: "An ocean adventure for young readers.",
    file: "books/Shark_Adventure_web.pdf",
  },
];

const bookList = document.querySelector("#book-list");
const activeTitle = document.querySelector("#active-title");
const emptyState = document.querySelector("#empty-state");
const flipbookShell = document.querySelector(".flipbook-shell");
let flipbookElement = document.querySelector("#flipbook");
const loading = document.querySelector("#loading");
const pageStatus = document.querySelector("#page-status");
const prevButton = document.querySelector("#prev-page");
const nextButton = document.querySelector("#next-page");
const uploadInput = document.querySelector("#pdf-upload");
const contactForm = document.querySelector("#contact-form");
const formNote = document.querySelector("#form-note");

let pageFlip = null;
let pageCount = 0;
let currentBookTitle = "";
let currentIsSpread = false;
let loadRequestId = 0;

function destroyFlipbook() {
  if (!pageFlip) return;

  try {
    pageFlip.destroy();
  } catch (error) {
    console.warn("Previous flipbook cleanup skipped.", error?.message || error);
  }

  pageFlip = null;
}

function ensureFlipbookElement() {
  if (document.body.contains(flipbookElement)) return;

  flipbookElement = document.createElement("div");
  flipbookElement.id = "flipbook";
  flipbookElement.className = "flipbook";
  flipbookShell.append(flipbookElement);
}

function renderBookList() {
  bookList.innerHTML = "";

  books.forEach((book, index) => {
    const button = document.createElement("button");
    button.className = "book-card";
    button.type = "button";
    button.innerHTML = `
      <span class="cover-chip" aria-hidden="true"></span>
      <span>
        <strong>${book.title}</strong>
        <span>${book.description}</span>
      </span>
    `;
    button.addEventListener("click", () => {
      setActiveBookButton(button);
      loadPdf(book.file, book.title);
    });
    bookList.append(button);

    if (index === 0) {
      button.classList.add("is-active");
    }
  });
}

function setActiveBookButton(activeButton) {
  document.querySelectorAll(".book-card").forEach((button) => {
    button.classList.toggle("is-active", button === activeButton);
  });
}

function setLoading(isLoading) {
  ensureFlipbookElement();
  loading.hidden = !isLoading;
  flipbookElement.classList.toggle("is-ready", !isLoading && pageCount > 0);
}

function resetReader() {
  destroyFlipbook();
  ensureFlipbookElement();

  pageCount = 0;
  flipbookElement.innerHTML = "";
  flipbookElement.classList.remove("is-ready");
  emptyState.hidden = false;
  pageStatus.textContent = "No book loaded";
}

async function loadPdf(source, title) {
  const requestId = (loadRequestId += 1);
  currentBookTitle = title;
  activeTitle.textContent = title;
  emptyState.hidden = true;
  setLoading(true);

  try {
    destroyFlipbook();
    ensureFlipbookElement();

    flipbookElement.innerHTML = "";
    const pdf = await pdfjsLib.getDocument(source).promise;
    if (requestId !== loadRequestId) return;

    const firstPage = await pdf.getPage(1);
    if (requestId !== loadRequestId) return;

    const firstViewport = firstPage.getViewport({ scale: 1 });
    const shell = document.querySelector(".flipbook-shell");
    const dimensions = getPageDimensions(firstViewport, shell);
    currentIsSpread = dimensions.isSpread;

    await appendRenderedPage(firstPage, dimensions, 1);

    for (let pageNumber = 2; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      if (requestId !== loadRequestId) return;

      await appendRenderedPage(page, dimensions, pageNumber);
      if (requestId !== loadRequestId) return;
    }

    if (requestId !== loadRequestId) return;

    pageCount = pdf.numPages;
    pageFlip = new St.PageFlip(flipbookElement, {
      width: dimensions.width,
      height: dimensions.height,
      autoSize: false,
      maxShadowOpacity: 0.25,
      mobileScrollSupport: false,
      showCover: true,
      size: "fixed",
      useMouseEvents: true,
      usePortrait: false,
    });

    pageFlip.loadFromHTML(document.querySelectorAll(".page"));
    pageFlip.on("flip", updatePageStatus);
    setLoading(false);
    flipbookElement.classList.add("is-ready");
    updatePageStatus();
  } catch (error) {
    if (requestId !== loadRequestId) return;

    console.error(error?.name || "PDF error", error?.message || error);
    resetReader();
    activeTitle.textContent = currentBookTitle;
    emptyState.hidden = false;
    emptyState.textContent =
      "This PDF could not be opened yet. Check that the file exists in the books folder, or use the + button to open it from your computer.";
  } finally {
    if (requestId === loadRequestId) {
      setLoading(false);
    }
  }
}

function getPageDimensions(viewport, shell) {
  const shellWidth = Math.max(shell.clientWidth - 40, 280);
  const shellHeight = Math.max(shell.clientHeight - 40, 320);
  const isSpread = shellWidth >= 620;
  const availablePageWidth = isSpread ? shellWidth / 2 : shellWidth;
  const scale = Math.min(availablePageWidth / viewport.width, shellHeight / viewport.height, 1.6);

  return {
    width: Math.floor(viewport.width * scale),
    height: Math.floor(viewport.height * scale),
    isSpread,
    scale,
  };
}

async function appendRenderedPage(pdfPage, dimensions, pageNumber) {
  const renderScale = dimensions.scale * Math.min(window.devicePixelRatio || 1, 1.5);
  const viewport = pdfPage.getViewport({ scale: renderScale });
  const page = document.createElement("div");
  page.className = "page";

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.style.width = `${dimensions.width}px`;
  canvas.style.height = `${dimensions.height}px`;
  page.append(canvas);
  flipbookElement.append(page);

  try {
    await pdfPage.render({ canvasContext: context, viewport }).promise;
  } catch (error) {
    console.warn(`Could not render page ${pageNumber}`, error?.message || error);
    canvas.remove();
    page.classList.add("page-error");
    page.innerHTML = `<span>Page ${pageNumber} could not be previewed.</span>`;
  }
}

function updatePageStatus() {
  if (!pageFlip || pageCount === 0) {
    pageStatus.textContent = "No book loaded";
    return;
  }

  const visiblePage = pageFlip.getCurrentPageIndex() + 1;
  const spreadEnd =
    currentIsSpread && visiblePage > 1 ? Math.min(visiblePage + 1, pageCount) : visiblePage;
  const pageLabel = visiblePage === spreadEnd ? `Page ${visiblePage}` : `Pages ${visiblePage}-${spreadEnd}`;
  pageStatus.textContent = `${pageLabel} of ${pageCount}`;
}

prevButton.addEventListener("click", () => {
  pageFlip?.flipPrev();
});

nextButton.addEventListener("click", () => {
  pageFlip?.flipNext();
});

uploadInput.addEventListener("change", () => {
  const [file] = uploadInput.files;
  if (!file) return;

  document.querySelectorAll(".book-card").forEach((button) => button.classList.remove("is-active"));
  const fileUrl = URL.createObjectURL(file);
  loadPdf(fileUrl, file.name.replace(/\.pdf$/i, ""));
});

contactForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(contactForm);
  const subject = encodeURIComponent("Book inquiry");
  const body = encodeURIComponent(
    `Name: ${formData.get("name")}
Email: ${formData.get("email")}

${formData.get("message")}`,
  );

  window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
  formNote.textContent = "Your email app should open with the message ready to send.";
});

renderBookList();
loadPdf(books[0].file, books[0].title);
