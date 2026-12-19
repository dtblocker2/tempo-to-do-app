import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export interface PdfPageImage {
  dataUrl: string;
  width: number;
  height: number;
  numPages: number;
}

/** Render one page of a PDF (by data URL or file) to a PNG image. */
export async function renderPdfPageToImage(
  source: string | File | Blob,
  pageIndex = 0,
  scale = 1.5,
): Promise<PdfPageImage> {
  let data: ArrayBuffer;
  if (typeof source === 'string') {
    const response = await fetch(source);
    data = await response.arrayBuffer();
  } else {
    data = await source.arrayBuffer();
  }

  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(pageIndex + 1);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create a canvas context.');
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    return { dataUrl, width: canvas.width, height: canvas.height, numPages: pdf.numPages };
  } finally {
    await loadingTask.destroy();
  }
}

/** Render every page of a PDF to PNG images. */
export async function renderPdfAllPages(
  source: string | File | Blob,
  scale = 1.5,
): Promise<{ pages: string[]; numPages: number }> {
  let data: ArrayBuffer;
  if (typeof source === 'string') {
    const response = await fetch(source);
    data = await response.arrayBuffer();
  } else {
    data = await source.arrayBuffer();
  }
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not create a canvas context.');
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      pages.push(canvas.toDataURL('image/png'));
    }
    return { pages, numPages: pdf.numPages };
  } finally {
    await loadingTask.destroy();
  }
}