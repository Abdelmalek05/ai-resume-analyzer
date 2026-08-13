export interface PdfConversionResult {
  imageUrl: string;
  file: File | null;
  error?: string;
}

// Vite will copy this into the build and give us a URL we can point PDF.js at.
// This avoids relying on a manually-copied `/public/pdf.worker.min.mjs`.
// eslint-disable-next-line import/no-unresolved
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

let pdfjsLib: any = null;
let isLoading = false;
let loadPromise: Promise<any> | null = null;

async function loadPdfJs(): Promise<any> {
  if (pdfjsLib) return pdfjsLib;
  if (loadPromise) return loadPromise;

  isLoading = true;
  // @ts-expect-error - pdfjs-dist/build/pdf.mjs is not a module
  loadPromise = import("pdfjs-dist/build/pdf.mjs").then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    pdfjsLib = lib;
    isLoading = false;
    return lib;
  });

  return loadPromise;
}

export interface PdfTextResult {
  text: string;
  pages: number;
  error?: string;
}

/**
 * Pull the text layer out of every page. We send this to the AI instead of
 * attaching the PDF itself — a plain-text prompt is the call shape Puter
 * handles most reliably, and it covers the whole document rather than the
 * single page `convertPdfToImage` rasterises for the preview.
 *
 * Returns empty `text` for scanned/image-only PDFs, which have no text layer.
 */
export async function extractPdfText(
  file: File | Blob
): Promise<PdfTextResult> {
  try {
    const lib = await loadPdfJs();

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await lib.getDocument({ data: arrayBuffer }).promise;

    const pages: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();

      // `hasEOL` marks the end of a visual line — keep those breaks, since
      // section headings and bullets carry meaning in a resume.
      const pageText = (content.items as any[])
        .map((item) =>
          typeof item?.str === "string" ? item.str + (item.hasEOL ? "\n" : "") : ""
        )
        .join("")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      if (pageText) pages.push(pageText);
    }

    return { text: pages.join("\n\n"), pages: pdf.numPages };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : typeof err === "string"
          ? err
          : JSON.stringify(err);
    return { text: "", pages: 0, error: `Failed to read PDF text: ${message}` };
  }
}

export async function convertPdfToImage(
  file: File
): Promise<PdfConversionResult> {
  try {
    const lib = await loadPdfJs();

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await lib.getDocument({ data: arrayBuffer }).promise;
    const page = await pdf.getPage(1);

    const viewport = page.getViewport({ scale: 4 });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    if (!context) {
      return {
        imageUrl: "",
        file: null,
        error: "Failed to create canvas rendering context",
      };
    }

    if (context) {
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
    }

    await page.render({ canvasContext: context, viewport }).promise;

    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            // Create a File from the blob with the same name as the pdf
            const originalName = file.name.replace(/\.pdf$/i, "");
            const imageFile = new File([blob], `${originalName}.png`, {
              type: "image/png",
            });

            resolve({
              imageUrl: URL.createObjectURL(blob),
              file: imageFile,
            });
          } else {
            resolve({
              imageUrl: "",
              file: null,
              error: "Failed to create image blob",
            });
          }
        },
        "image/png",
        1.0
      ); // Set quality to maximum (1.0)
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : typeof err === "string"
          ? err
          : JSON.stringify(err);
    return {
      imageUrl: "",
      file: null,
      error: `Failed to convert PDF: ${message}`,
    };
  }
}