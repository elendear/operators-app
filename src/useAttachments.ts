import { useEffect, useRef, useState, useCallback } from "react";
import {
  changeAttachments,
  clearAttachments,
  loadAttachments,
  prepareAttachment,
  type Attachment,
} from "./attachments";
import type { PDFDocumentProxy } from "pdfjs-dist";

type Prepared = Awaited<ReturnType<typeof prepareAttachment>>;
type UploadState = {
  busy: boolean;
  errors: string[];
  version: number;
};
const initial: UploadState = { busy: false, errors: [], version: 0 };

// Keep work in the session, independent of the currently mounted request.
export function useSessionUploads(
  start: number,
  activeId: string | undefined,
  notice: { success: (text: string) => void; error: (text: string) => void },
  record: (
    id: string,
    title: string,
    detail: string,
    attachmentId?: string,
  ) => void,
) {
  const [states, setStates] = useState<Record<string, UploadState>>({});
  const pending = useRef<Prepared | undefined>(undefined);
  const epoch = useRef(0);
  const current = useRef(activeId);
  function release() {
    void pending.current?.pdf?.loadingTask.destroy();
    pending.current = undefined;
  }
  useEffect(() => {
    current.current = activeId;
    return release;
  }, [activeId]);
  useEffect(
    () => () => {
      epoch.current++;
    },
    [],
  );
  const id = activeId ?? "";
  const key = start + "." + id;
  const state = states[id] ?? initial;
  function patch(changes: Partial<UploadState>) {
    setStates((all) => ({
      ...all,
      [id]: { ...(all[id] ?? initial), ...changes },
    }));
  }
  async function add(inputs: File[]) {
    if (state.busy || !inputs.length || !id) return;
    const generation = epoch.current;
    patch({ busy: true, errors: [] });
    const errors: string[] = [];
    const added: Attachment[] = [];
    let stored = false;
    let last: Prepared | undefined;
    try {
      // Decode serially so a batch of scans doesn't keep multiple PDF workers alive.
      for (const input of inputs) {
        try {
          if (last?.pdf) {
            void last.pdf.loadingTask.destroy();
            last = undefined;
          }
          const prepared = await prepareAttachment(input);
          last = prepared;
          added.push(prepared.attachment);
        } catch (error) {
          errors.push(
            input.name +
              " — " +
              (error instanceof Error ? error.message : "Cannot open file."),
          );
        }
        if (epoch.current !== generation) return;
      }
      if (added.length) {
        await changeAttachments(key, (old) => [...old, ...added]);
        if (epoch.current !== generation) return;
        stored = true;
        for (const item of added)
          record(id, "File uploaded", item.file.name, item.id);
        if (current.current === id && last?.pdf) {
          release();
          pending.current = last;
          last = undefined;
        }
        notice.success(
          id +
            " · " +
            (added.length === 1
              ? "File saved in this browser."
              : added.length + " files saved in this browser."),
        );
      }
    } catch {
      errors.push(
        "Could not save files. Check browser storage and free space.",
      );
    } finally {
      void last?.pdf?.loadingTask.destroy();
      if (epoch.current === generation) {
        patch({
          busy: false,
          errors,
          version: stored ? state.version + 1 : state.version,
        });
        if (errors.length) record(id, "Upload failed", errors.join("\n"));
        if (errors.length)
          notice.error(
            id +
              " · " +
              (errors.length === 1
                ? errors[0]
                : errors.length + " files skipped. See Client documents."),
          );
      }
    }
  }
  async function reset() {
    epoch.current++;
    release();
    setStates({});
    await clearAttachments();
  }
  return {
    key,
    log: (title: string, detail: string, attachmentId?: string) =>
      record(id, title, detail, attachmentId),
    ...state,
    savingFiles: Object.values(states).some((item) => item.busy),
    add,
    reset,
    pending,
    dismiss: () => patch({ errors: [] }),
  };
}
export type UploadSession = ReturnType<typeof useSessionUploads>;

export function useAttachments(session: UploadSession) {
  const { key, version } = session;
  const [files, setFiles] = useState<Attachment[]>([]);
  const [loadedVersion, setLoadedVersion] = useState<number>();
  const [busy, setBusy] = useState(true);
  const [selected, setSelected] = useState<string>();
  const [page, setPage] = useState(1);
  const [failure, setFailure] = useState("");
  const choose = useCallback((id?: string) => {
    setSelected(id);
    setPage(1);
  }, []);
  useEffect(() => {
    let active = true;
    setBusy(true);
    loadAttachments(key)
      .then((saved) => {
        if (!active) return;
        setFiles(saved ?? []);
        choose(saved?.at(-1)?.id);
        setFailure("");
      })
      .catch(() => {
        if (active)
          setFailure(
            "Local files unavailable. Allow browser storage to use uploads.",
          );
      })
      .finally(() => {
        if (active) {
          setLoadedVersion(version);
          setBusy(false);
        }
      });
    return () => {
      active = false;
    };
  }, [key, version, choose]);

  async function remove(id: string) {
    setBusy(true);
    try {
      const next = await changeAttachments(key, (old) =>
        old.filter((item) => item.id !== id),
      );
      setFiles(next);
      session.log(
        "File removed",
        files.find((f) => f.id === id)?.file.name ?? id,
        id,
      );
      choose(next.at(-1)?.id);
    } catch {
      setFailure("Could not remove this file. Check browser storage.");
    } finally {
      setBusy(false);
    }
  }
  return {
    ...session,
    files,
    busy: busy || session.busy || loadedVersion !== version,
    selected,
    choose,
    page,
    setPage,
    remove,
    errors: failure ? [failure, ...session.errors] : session.errors,
    dismiss: () => {
      setFailure("");
      session.dismiss();
    },
  };
}
// The column and expanded viewer share one PDF worker and one rendered page.
export function useFilePreview(
  item: Attachment | undefined,
  page: number,
  pending: React.RefObject<Prepared | undefined>,
) {
  const file = item?.file;
  const [original, setOriginal] = useState<{ file: File; url: string }>();
  const [document, setDocument] = useState<{
    file: File;
    pdf?: PDFDocumentProxy;
  }>();
  const [rendered, setRendered] = useState<{
    pdf: PDFDocumentProxy;
    page: number;
    url?: string;
  }>();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setOriginal({ file, url });
    let disposed = false;
    let activePdf: PDFDocumentProxy | undefined;
    if (file.type === "application/pdf") {
      const transfer = pending.current;
      if (transfer?.attachment.id === item?.id && transfer?.pdf) {
        pending.current = undefined;
        activePdf = transfer.pdf;
        setDocument({ file, pdf: activePdf });
      } else
        import("./pdfPreview")
          .then((lib) => lib.openPdf(file))
          .then((pdf) => {
            if (disposed) return pdf.loadingTask.destroy();
            activePdf = pdf;
            setDocument({ file, pdf });
          })
          .catch(() => {
            if (!disposed) setDocument({ file });
          });
    }
    return () => {
      disposed = true;
      URL.revokeObjectURL(url);
      void activePdf?.loadingTask.destroy();
      setDocument(undefined);
      setOriginal(undefined);
    };
  }, [file, item?.id, pending]);

  const opened = document && document.file === file ? document : undefined;
  const pdf = opened?.pdf;
  useEffect(() => {
    if (!pdf) return;
    let disposed = false;
    let url: string | undefined;
    import("./pdfPreview")
      .then((lib) => lib.renderPage(pdf, page))
      .then((blob) => {
        if (!disposed) {
          url = URL.createObjectURL(blob);
          setRendered({ pdf, page, url });
        }
      })
      .catch(() => {
        if (!disposed) setRendered({ pdf, page });
      });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
      setRendered(undefined);
    };
  }, [pdf, page]);

  const source = original?.file === file ? original?.url : undefined;
  const current =
    rendered?.pdf === pdf && rendered?.page === page ? rendered : undefined;
  return {
    source,
    image: file?.type === "application/pdf" ? current?.url : source,
    failed: !!((opened && !pdf) || (current && !current.url)),
  };
}
