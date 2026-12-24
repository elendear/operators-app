import { clear, createStore, get, update } from "idb-keyval";

export const maxMB = 20;
export const formats = "JPG, PNG, WebP or PDF";
const extensions: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};
export const accept = Object.keys(extensions)
  .map((ext) => "." + ext)
  .join(",");
export interface Attachment {
  id: string;
  file: File;
  pages: number;
}

const store = createStore("clearing-desk.attachments.v1", "requests");
export const loadAttachments = async (key: string) =>
  get<Attachment[]>(key, store);
export const clearAttachments = () => clear(store);

export async function changeAttachments(
  key: string,
  change: (files: Attachment[]) => Attachment[],
) {
  let result: Attachment[] = [];
  await update<Attachment[]>(
    key,
    (files) => (result = change(files ?? [])),
    store,
  );
  return result;
}

function matchesHeader(type: string, header: string) {
  switch (type) {
    case "application/pdf":
      return header.startsWith("%PDF-");
    case "image/png":
      return header.startsWith("\x89PNG\r\n\x1a\n");
    case "image/jpeg":
      return header.startsWith("\xff\xd8\xff");
    case "image/webp":
      return header.startsWith("RIFF") && header.slice(8) === "WEBP";
    default:
      return false;
  }
}

export async function checkFile(file: File) {
  if (!file.size) throw new Error("This file is empty.");
  if (file.size > maxMB * 1024 * 1024)
    throw new Error(`Choose a file up to ${maxMB} MB.`);
  const data = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const header = String.fromCharCode(...data);
  // Only serve the original blob with the supported MIME type detected from its bytes.
  const ext = /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase();
  const type = ext && extensions[ext];
  if (!type || !matchesHeader(type, header)) {
    throw new Error(`Choose a valid ${formats} file.`);
  }
  return new File([file], file.name, { type, lastModified: file.lastModified });
}

export async function prepareAttachment(input: File) {
  const file = await checkFile(input);
  if (file.type === "application/pdf") {
    try {
      const { openPdf } = await import("./pdfPreview");
      const pdf = await openPdf(file);
      try {
        await pdf.getPage(1);
        return {
          attachment: { id: crypto.randomUUID(), file, pages: pdf.numPages },
          pdf,
        };
      } catch (error) {
        await pdf.loadingTask.destroy();
        throw error;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "PasswordException")
        throw new Error("Choose a PDF without password protection.");
      throw new Error("Unable to read this PDF. Try another copy.");
    }
  } else {
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
    } catch {
      throw new Error("Unable to read this photo. Try another copy.");
    }
  }
  return { attachment: { id: crypto.randomUUID(), file, pages: 1 } };
}
