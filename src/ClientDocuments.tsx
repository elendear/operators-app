import {
  Button,
  Popconfirm,
  Segmented,
  Select,
  Spin,
  Tooltip,
  Upload,
} from "antd";
import {
  ChevronLeft,
  ChevronRight,
  Upload as UploadIcon,
  Trash2,
  Download,
  Expand,
  ExternalLink,
  FileImage,
  FileText,
  Minus,
  Paperclip,
  Plus,
  RotateCw,
  Scan,
} from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { DeskModal } from "./DeskModal";
import {
  money,
  type Deposit,
  type ClientDocument,
  type DocumentSnapshot,
} from "./data";
import {
  accept,
  formats,
  maxMB,
  loadAttachments,
  type Attachment,
} from "./attachments";
import {
  useAttachments,
  useFilePreview,
  type UploadSession,
} from "./useAttachments";
import "./documents.css";

type PreviewStatus = "loading" | "ready" | "failed";

function DocumentPreview({
  file,
  source,
  thumbnail,
  image,
  error,
  remove,
  description,
  enlarge,
  onStatus,
}: {
  file: string;
  source?: string;
  thumbnail?: string;
  image?: string;
  error?: boolean;
  remove?: () => Promise<void>;
  description: string;
  enlarge?: () => void;
  onStatus?: (status: PreviewStatus) => void;
}) {
  const [aspect, setAspect] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);
  const [zoom, setZoom] = useState(1);
  const showThumbnail = zoom === 1 && !!thumbnail && !useOriginal;
  const src = showThumbnail ? thumbnail : image;
  const [loaded, setLoaded] = useState<string>();
  const status =
    failed || error ? "failed" : src && loaded === src ? "ready" : "loading";
  useLayoutEffect(() => onStatus?.(status), [status, onStatus]);
  const [rotation, rotate] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const sideways = rotation % 180 !== 0;
  const ratio = aspect && (sideways ? 1 / aspect : aspect);
  const Icon = file.toLowerCase().endsWith(".pdf") ? FileText : FileImage;
  useLayoutEffect(() => {
    const el = viewport.current;
    if (el)
      el.scrollTo(
        (el.scrollWidth - el.clientWidth) / 2,
        (el.scrollHeight - el.clientHeight) / 2,
      );
  }, [zoom, rotation, aspect]);
  const fit = () => {
    setZoom(1);
    rotate(0);
  };
  return (
    <>
      <div className="document-frame">
        <div
          className="document-viewport"
          ref={viewport}
          data-zoomed={zoom > 1}
          tabIndex={zoom > 1 ? 0 : undefined}
          role="region"
          aria-label="Document preview"
          onPointerDown={(e) => {
            if (zoom === 1 || e.pointerType !== "mouse" || e.button !== 0)
              return;
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            drag.current = {
              x: e.clientX + el.scrollLeft,
              y: e.clientY + el.scrollTop,
            };
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            e.currentTarget.scrollTo(
              drag.current.x - e.clientX,
              drag.current.y - e.clientY,
            );
          }}
        >
          {failed || error ? (
            <p role="alert">
              Preview unavailable. Open the original file below.
              {failed && (
                <Button onClick={() => setFailed(false)}>Retry preview</Button>
              )}
            </p>
          ) : (
            <>
              {!aspect && <Spin delay={160} />}
              {image && (
                <div
                  className="document-sheet"
                  style={
                    ratio
                      ? {
                          width: `calc(min(100cqw - 24px, (100cqh - 24px) * ${ratio}) * ${zoom})`,
                          aspectRatio: ratio,
                        }
                      : { visibility: "hidden" }
                  }
                >
                  <img
                    src={src}
                    alt={description}
                    draggable={false}
                    onLoad={(e) => {
                      setLoaded(src);
                      setAspect(
                        e.currentTarget.naturalWidth /
                          e.currentTarget.naturalHeight,
                      );
                    }}
                    onError={() => {
                      setLoaded(undefined);
                      if (showThumbnail) setUseOriginal(true);
                      else setFailed(true);
                    }}
                    style={{
                      width: sideways ? `${100 * (aspect ?? 1)}%` : "100%",
                      transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                    }}
                  />
                  {enlarge && zoom === 1 && (
                    <button
                      className="open-preview"
                      aria-label={
                        "Enlarge " + description.split(" · ")[0].toLowerCase()
                      }
                      onClick={enlarge}
                    />
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div
        className="document-tools"
        role="group"
        aria-label="Document controls"
      >
        <Button
          type="text"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={!aspect || zoom <= 1}
          icon={<Minus size={17} />}
          onClick={() => setZoom(zoom - 0.5)}
        />
        <span aria-live="polite">{zoom * 100}%</span>
        <Button
          type="text"
          aria-label="Zoom in"
          title="Zoom in"
          disabled={!aspect || zoom >= 4}
          icon={<Plus size={17} />}
          onClick={() => setZoom(zoom + 0.5)}
        />
        <Button
          type="text"
          aria-label="Rotate clockwise"
          title="Rotate clockwise"
          disabled={!aspect}
          icon={<RotateCw size={17} />}
          onClick={() => rotate((rotation + 90) % 360)}
        />
        <Button
          type="text"
          aria-label="Reset view"
          title="Reset view"
          disabled={!aspect || (!rotation && zoom === 1)}
          icon={<Scan size={17} />}
          onClick={fit}
        />
      </div>
      <div className="document-source">
        <a
          href={source}
          target="_blank"
          rel="noopener noreferrer"
          title="Open original in a new tab"
        >
          <Icon size={18} />
          <span title={file}>{file}</span>
          <ExternalLink size={14} />
        </a>
        <Button
          type="text"
          href={source}
          disabled={!source}
          download={file}
          aria-label={"Download " + file}
          title="Download original"
          icon={<Download size={18} />}
        />
        {remove && (
          <Popconfirm
            title="Remove this file?"
            styles={{ container: { maxWidth: "min(290px, 90vw)" } }}
            description="This removes the local copy from this request."
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={remove}
            placement="topRight"
          >
            <Button
              type="text"
              danger
              icon={<Trash2 size={17} />}
              title="Remove file"
              aria-label="Remove file"
            />
          </Popconfirm>
        )}
      </div>
    </>
  );
}

const uploadNotice =
  "Use sample files only. Files stay in this browser, visible to all demo accounts.";

function DocumentPicker({
  documents,
  uploads,
}: {
  documents: ClientDocument[];
  uploads: ReturnType<typeof useAttachments>;
}) {
  const { files, selected, choose, busy, add } = uploads;
  const current = selected ?? documents[0].file;
  function chooseDocument(value: string) {
    choose(value);
    const attachment = files.find((f) => f.id === value);
    uploads.log(
      "Document selected",
      attachment?.file.name ?? value,
      attachment?.id,
    );
  }
  const [hint, showHint] = useState(false);
  const noticeId = useId();
  return (
    <div className="document-picker">
      {files.length ? (
        <Select
          aria-label="Choose document"
          value={current}
          onChange={chooseDocument}
          options={[
            {
              label: "Your files · " + files.length,
              options: files.map(({ id, file }) => ({
                value: id,
                label: "#" + id.slice(0, 8) + " · " + file.name,
              })),
            },
            {
              label: "Demo files",
              options: documents.map((doc) => ({
                value: doc.file,
                label: doc.label,
              })),
            },
          ]}
          popupMatchSelectWidth={false}
          classNames={{ popup: { root: "document-options" } }}
        />
      ) : documents.length > 1 ? (
        <Segmented
          block
          aria-label="Client documents"
          options={documents.map((doc) => ({
            label: doc.label,
            value: doc.file,
          }))}
          value={current}
          onChange={chooseDocument}
        />
      ) : (
        <span className="document-label">
          {documents[0].preview ? (
            <FileText size={16} />
          ) : (
            <FileImage size={16} />
          )}{" "}
          {documents[0].label} · {documents[0].preview ? "PDF" : "Photo"}
        </span>
      )}
      <Upload
        accept={accept}
        multiple
        disabled={busy}
        showUploadList={false}
        beforeUpload={(file, files) => {
          if (file === files[0]) void add(files);
          return Upload.LIST_IGNORE;
        }}
      >
        <Tooltip
          open={hint && !busy}
          onOpenChange={showHint}
          trigger={["hover", "focus"]}
          placement="left"
          styles={{ root: { pointerEvents: "none" } }}
          mouseEnterDelay={0.45}
          title={`Choose or drop ${formats} · ${maxMB} MB each.`}
        >
          <Button
            type="text"
            aria-describedby={noticeId}
            disabled={busy}
            loading={busy}
            onClick={() => showHint(false)}
            icon={<UploadIcon size={16} />}
          >
            {uploads.errors.length ? "Retry" : "Upload"}
          </Button>
        </Tooltip>
      </Upload>
      <p className="upload-notice" id={noticeId}>{uploadNotice}</p>
    </div>
  );
}

export type DocumentReview = {
  key: string;
  busy: boolean;
  failed: boolean;
  unavailable: boolean;
  snapshot: DocumentSnapshot;
};

export function ClientDocuments({
  onReview,
  uploadFailed,
  deposit: d,
  session,
  expanded,
  onExpand,
}: {
  deposit: Deposit;
  onReview: (review: DocumentReview) => void;
  uploadFailed: boolean;
  session: UploadSession;
  expanded: boolean;
  onExpand: (value: boolean) => void;
}) {
  const uploads = useAttachments(session);
  const [dragging, setDragging] = useState(false);
  const attached = uploads.files.find((f) => f.id === uploads.selected);
  const { page, setPage, selected, busy, remove } = uploads;
  const current =
    d.documents.find((doc) => doc.file === selected) ?? d.documents[0];
  const preview = useFilePreview(attached, page, session.pending);
  const [status, setStatus] = useState<PreviewStatus>("loading");
  const processing = busy || status === "loading";
  const failed =
    uploadFailed || uploads.errors.length > 0 || status === "failed";
  const pdfPage = attached?.file.type === "application/pdf" ? page : undefined;
  useLayoutEffect(() => {
    onReview({
      key: session.key,
      busy: processing,
      failed,
      unavailable: status === "failed",
      snapshot: {
        selected: selected ?? current.file,
        page: pdfPage,
        files: uploads.files.map(({ id, file }) => ({ id, name: file.name })),
      },
    });
  }, [
    onReview,
    session.key,
    processing,
    failed,
    status,
    selected,
    current.file,
    pdfPage,
    uploads.files,
  ]);
  const description = attached
    ? attached.file.name + " · Page " + page
    : [
        "Payment " + current.label.toLowerCase(),
        d.provider,
        money(d.amount) + " USD",
        d.referenceClient,
        d.account,
        d.paymentDate,
        d.time,
        d.receiptId,
        d.reference,
      ].join(" · ");
  const view = (full: boolean) => (
    <>
      <DocumentPicker documents={d.documents} uploads={uploads} />
      {processing && (
        <p className="supporting-file" role="status">
          Processing document…
        </p>
      )}
      {attached && (
        <p className="supporting-file">
          Supporting file · Review manually
          <br />
          Checks use {d.receiptId} only.
        </p>
      )}
      {uploadFailed && !uploads.errors.length && !busy && (
        <p className="supporting-file" role="status">
          Upload failed. Upload again or choose a source when approving.
        </p>
      )}
      {uploads.errors.length > 0 && (
        <details className="upload-errors" open>
          <summary>Upload issues ({uploads.errors.length})</summary>
          <ul>
            {uploads.errors.map((error, i) => (
              <li key={i}>{error}</li>
            ))}
          </ul>
          <Button type="text" size="small" onClick={uploads.dismiss}>
            Dismiss
          </Button>
        </details>
      )}
      {dragging && full === expanded && (
        <div className="document-drop">
          <UploadIcon size={26} />
          Drop files here
          <small>{uploadNotice}</small>
          <small>
            {formats} · {maxMB} MB each
          </small>
        </div>
      )}
      <DocumentPreview
        onStatus={full ? undefined : setStatus}
        thumbnail={
          !full && !attached && current.thumbnail
            ? "/documents/" + current.thumbnail
            : undefined
        }
        key={(attached?.id ?? current.file) + ":" + page}
        file={attached?.file.name ?? current.file}
        source={attached ? preview.source : "/documents/" + current.file}
        image={
          attached
            ? preview.image
            : "/documents/" + (current.preview ?? current.file)
        }
        error={preview.failed}
        description={description}
        enlarge={full ? undefined : () => expandDocument()}
        remove={attached && !busy ? () => remove(attached.id) : undefined}
      />
      {attached && attached.pages > 1 && (
        <PageControls page={page} pages={attached.pages} setPage={setPage} />
      )}
    </>
  );
  function expandDocument() {
    session.log(
      "Document opened",
      attached?.file.name ?? current.file,
      attached?.id,
    );
    onExpand(true);
  }
  return (
    <section
      className="proof"
      aria-label="Client documents"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = uploads.busy ? "none" : "copy";
        setDragging(!uploads.busy);
      }}
      onDragLeave={(e) => {
        if (
          !(e.relatedTarget instanceof Node) ||
          !e.currentTarget.contains(e.relatedTarget)
        )
          setDragging(false);
      }}
      onDropCapture={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        setDragging(false);
        void uploads.add(Array.from(e.dataTransfer.files));
      }}
    >
      <h2 className="panel-title">
        <Paperclip size={20} />
        Client documents
        <Button
          type="text"
          icon={<Expand size={18} />}
          aria-label="Expand document viewer"
          title="Expand document viewer"
          onClick={expandDocument}
        />
      </h2>
      {view(false)}
      {expanded && (
        <DeskModal
          centered
          className="document-dialog"
          width={890}
          title={"Client documents · " + d.id}
          icon={Paperclip}
          onCancel={() => onExpand(false)}
        >
          {view(true)}
        </DeskModal>
      )}
    </section>
  );
}

function PageControls({
  page,
  pages,
  setPage,
}: {
  page: number;
  pages: number;
  setPage: (page: number) => void;
}) {
  return (
    <div className="document-pages">
      <Button
        type="text"
        aria-label="Previous page"
        aria-disabled={page <= 1}
        icon={<ChevronLeft size={17} />}
        onClick={() => setPage(Math.max(page - 1, 1))}
      />
      <span aria-live="polite">
        Page {page} of {pages}
      </span>
      <Button
        type="text"
        aria-label="Next page"
        aria-disabled={page >= pages}
        icon={<ChevronRight size={17} />}
        onClick={() => setPage(Math.min(page + 1, pages))}
      />
    </div>
  );
}

// History never falls back to another file if an upload has been deleted.
// A replacement with the same name has a different immutable attachment ID.
export function ReviewedDocuments({
  deposit,
  snapshot,
  startedAt,
  close,
}: {
  deposit: Deposit;
  snapshot?: DocumentSnapshot;
  startedAt: number;
  close: () => void;
}) {
  const [selected, select] = useState(
    snapshot?.selected ?? deposit.documents[0].file,
  );
  const [requestedPage, setPage] = useState(snapshot?.page ?? 1);
  const [files, setFiles] = useState<Attachment[]>();
  const [failed, setFailed] = useState(false);
  const pending = useRef(undefined);
  const original = deposit.documents.find((doc) => doc.file === selected);
  const saved = snapshot?.files.find((item) => item.id === selected);
  const attached = saved && files?.find((item) => item.id === saved.id);
  const page = Math.min(attached?.pages ?? 1, Math.max(1, requestedPage));
  const preview = useFilePreview(attached, page, pending);
  useEffect(() => {
    if (!snapshot?.files.length) return;
    let active = true;
    loadAttachments(startedAt + "." + deposit.id)
      .then((result) => {
        if (active) setFiles(result ?? []);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [startedAt, deposit.id, snapshot]);
  const options = [
    ...deposit.documents.map((doc) => ({
      value: doc.file,
      label: doc.label + " · " + deposit.receiptId,
    })),
    ...(snapshot?.files.map(({ id, name }) => ({
      value: id,
      label: "#" + id.slice(0, 8) + " · " + name,
    })) ?? []),
  ];
  return (
    <DeskModal
      centered
      className="document-dialog"
      width={890}
      title={"Reviewed documents · " + deposit.id}
      icon={Paperclip}
      onCancel={close}
    >
      <div className="document-picker">
        <Select
          aria-label="Review document"
          value={selected}
          options={options.map((item) => ({
            ...item,
            label:
              item.label +
              (item.value === snapshot?.selected ? " · Open at decision" : ""),
          }))}
          onChange={(value) => {
            select(value);
            setPage(value === snapshot?.selected ? (snapshot.page ?? 1) : 1);
          }}
        />
      </div>
      {!snapshot && (
        <p className="dialog-help">
          Earlier decision · Only original documents were recorded.
        </p>
      )}
      {saved && (
        <p className="supporting-file">
          Supporting file · Checks used {deposit.receiptId} only.
        </p>
      )}
      {original || attached ? (
        <DocumentPreview
          key={selected + ":" + page}
          file={original?.file ?? attached!.file.name}
          source={original ? "/documents/" + original.file : preview.source}
          image={
            original
              ? "/documents/" + (original.preview ?? original.file)
              : preview.image
          }
          error={preview.failed}
          description={
            deposit.id +
            " · " +
            (original?.label ?? saved?.name) +
            " · Page " +
            page
          }
        />
      ) : failed ? (
        <p role="alert">
          Cannot read local files. Allow browser storage and reopen this view.
        </p>
      ) : files || !saved ? (
        <p role="status">
          File no longer available. Choose an original document above.
        </p>
      ) : (
        <Spin />
      )}
      {attached && attached.pages > 1 && (
        <PageControls page={page} pages={attached.pages} setPage={setPage} />
      )}
    </DeskModal>
  );
}
