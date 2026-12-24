import { Button, Checkbox, Input, Tag } from "antd";
import { flushSync } from "react-dom";
import type { Editor } from "@tiptap/react";
import { FormattedNote, controls, editableNote } from "./FormattedNote";
import "./comment-editor.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PanelRightClose, MessageSquare, Pencil, X } from "lucide-react";
import type { JSONContent } from "@tiptap/core";
import type { Note } from "./data";
import { useShiftTime } from "./shift";

// Notes stay readable while the optional editor bundle loads.
const loadComposer = () => import("./CommentEditor");
const preloadComposer = () => {
  void loadComposer().catch(() => {});
};
type ComposerModule = typeof import("./CommentEditor");
function plainDoc(text: string): JSONContent {
  return {
    type: "doc",
    content: text.split("\n").map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  };
}
type Draft = { doc: JSONContent; private: boolean };
export type ComposerDraft = Draft & { editingId?: string; original?: Draft };

export function draftText({ doc }: Draft) {
  return (
    doc.content
      ?.map((p) => p.content?.map((n) => n.text).join("") ?? "")
      .join("\n") ?? ""
  );
}

export function Comments({
  currentOperator,
  focusRequested,
  onFocused,
  depositId,
  inDrawer,
  collapse,
  drafts,
  notes,
  change,
  remove,
}: {
  currentOperator: string;
  focusRequested: boolean;
  onFocused: () => void;
  depositId: string;
  inDrawer?: boolean;
  collapse?: () => void;
  drafts: Map<string, ComposerDraft>;
  notes: Note[];
  change: (notes: Note[]) => void;
  remove: (index: number) => void;
}) {
  // This component is keyed by deposit. Restore the editor and its edit mode together.
  const [saved] = useState(() => drafts.get(depositId));
  const shiftTime = useShiftTime();
  const composer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusRequested) return;
    const frame = requestAnimationFrame(() => {
      composer.current?.querySelector<HTMLElement>(".tiptap")?.focus();
      onFocused();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequested, onFocused]);
  const [privateNote, setPrivateNote] = useState(saved?.private ?? true);
  const [editing, setEditing] = useState<Note | null>(() =>
    saved?.editingId
      ? (notes.find((n) => n.id === saved.editingId) ?? null)
      : null,
  );
  const draft = useRef<Draft | null>(saved?.original ?? null);
  const [rich, setRich] = useState<ComposerModule>();
  const [editor, setEditor] = useState<Editor>();
  const [hasText, setHasText] = useState(false);
  const [plain, setPlain] = useState(() => (saved ? draftText(saved) : ""));
  const typed = useRef(false);
  const [failed, setFailed] = useState(false);
  const pendingEdit = useRef<Note | null>(null);
  const intent = useRef<{ focus: boolean; action?: string }>({ focus: false });
  const composing = useRef(false);
  const activate = () => {
    loadComposer()
      .then((module) => {
        if (!composing.current) flushSync(() => setRich(module));
      })
      .catch(() => setFailed(true));
  };
  useEffect(() => {
    if (saved) activate();
  }, [saved]);
  useLayoutEffect(() => {
    if (editor && pendingEdit.current) {
      edit(pendingEdit.current);
      pendingEdit.current = null;
    }
  }, [editor]);
  function buffer(text: string) {
    typed.current = true;
    setPlain(text);
    if (text)
      drafts.set(depositId, { doc: plainDoc(text), private: privateNote });
    else drafts.delete(depositId);
  }
  useLayoutEffect(() => {
    if (!editor) return;
    const saveDraft = () => {
      setHasText(!!editor.getText().trim());
      if (!editing && editor.isEmpty) {
        drafts.delete(depositId);
        return;
      }
      drafts.set(depositId, {
        doc: editor.getJSON(),
        private: privateNote,
        editingId: editing?.id,
        original: draft.current ?? undefined,
      });
    };
    saveDraft();
    editor.on("update", saveDraft);
    return () => {
      editor.off("update", saveDraft);
    };
  }, [editor, privateNote, editing, drafts, depositId]);
  const list = useRef<HTMLDivElement>(null);
  function edit(note: Note) {
    if (editing || note.author !== currentOperator) return;
    if (!editor) {
      pendingEdit.current = note;
      activate();
      return;
    }
    draft.current = { doc: editor.getJSON(), private: privateNote };
    setEditing(note);
    setPrivateNote(note.private);
    editor.commands.setContent(
      note.doc
        ? editableNote(note.doc)
        : {
            type: "doc",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: note.text }],
              },
            ],
          },
    );
    editor.commands.focus("end");
  }
  function finishEditing() {
    if (!editor || !draft.current) return;
    editor.commands.setContent(draft.current.doc);
    setPrivateNote(draft.current.private);
    draft.current = null;
    setEditing(null);
  }
  function send() {
    if (saved && !editor && !typed.current) return;
    const text = (editor?.getText() ?? plain).trim();
    if (!text) return;
    const content = {
      text,
      doc: editor?.getJSON() ?? plainDoc(plain),
      private: privateNote,
    };
    if (editing) {
      change(
        notes.map((note) =>
          note === editing ? { ...note, ...content } : note,
        ),
      );
      finishEditing();
      return;
    }
    change([
      {
        id: crypto.randomUUID(),
        author: currentOperator,
        at: new Date().toISOString(),
        ...content,
      },
      ...notes,
    ]);
    if (editor) editor.commands.clearContent();
    else buffer("");
    list.current?.scrollTo({ top: 0 });
  }
  return (
    <div className="comments">
      <div className="new-comment" ref={composer}>
        <div className="flex flex-col gap-[10px] items-start relative shrink-0 w-full">
          {rich ? (
            <rich.Composer
              initial={!typed.current && saved ? saved.doc : plainDoc(plain)}
              ready={setEditor}
              send={send}
              editing={!!editing}
              {...intent.current}
            />
          ) : (
            <>
              <div
                className="note-toolbar"
                role="group"
                aria-label="Comment formatting"
                onPointerEnter={preloadComposer}
              >
                {controls.map(([name, Icon]) => (
                  <Button
                    type="text"
                    key={name}
                    className="note-tool"
                    title={name}
                    aria-label={name}
                    onClick={() => {
                      intent.current = { action: name, focus: true };
                      activate();
                    }}
                  >
                    <Icon size={19} />
                  </Button>
                ))}
              </div>
              <div className="w-full">
                <div className="comment-composer" data-empty={!plain}>
                  <Input.TextArea
                    className="tiptap w-full block resize-none"
                    aria-label="Comment"
                    value={plain}
                    onPointerEnter={preloadComposer}
                    onFocus={() => {
                      intent.current.focus = true;
                      activate();
                    }}
                    onBlur={() => {
                      intent.current.focus = false;
                    }}
                    onChange={(e) => buffer(e.target.value)}
                    onCompositionStart={() => {
                      composing.current = true;
                    }}
                    onCompositionEnd={() => {
                      composing.current = false;
                      activate();
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        send();
                      }
                    }}
                  />
                </div>
                <p className="px-4 py-1 text-[12px] leading-4">
                  {failed
                    ? "Formatting unavailable. Try again."
                    : "Press Enter to send"}
                </p>
              </div>
            </>
          )}
        </div>
        <div className="flex flex-col gap-[8px] items-start relative shrink-0 w-full">
          <div className="flex items-center h-[32px] w-full">
            <Checkbox
              checked={privateNote}
              onChange={(e) => setPrivateNote(e.target.checked)}
            >
              Team only
            </Checkbox>
            {editing && (
              <Button type="link" className="ml-auto" onClick={finishEditing}>
                Cancel
              </Button>
            )}
          </div>
          <Button
            type="primary"
            size="large"
            block
            disabled={
              editor ? !hasText : !plain.trim() || (!!saved && !typed.current)
            }
            onClick={send}
          >
            {editing ? "Save changes" : "Send"}
          </Button>
        </div>
      </div>
      <div className="note-list" ref={list} aria-live="polite">
        {!inDrawer && (
          <h2 className="panel-title">
            <MessageSquare size={20} />
            Comments <span>{notes.length}</span>
            {collapse && (
              <Button
                type="text"
                aria-label="Collapse comments"
                title="Collapse comments"
                className="ml-auto"
                onClick={collapse}
                icon={<PanelRightClose size={18} />}
              />
            )}
          </h2>
        )}
        {notes.map((n, i) => (
          <article
            key={n.id ?? n.at + i}
            data-editing={editing === n}
            className="w-full text-[14px] leading-[20px]"
          >
            <div className="flex justify-between items-start mb-2 text-[12px] leading-[16px]">
              <div>
                {n.author}
                <time className="block mt-1">{shiftTime(n.at)}</time>
              </div>
              <div className="flex items-center gap-1">
                {n.private && <Tag>Team</Tag>}
                {n.author === currentOperator &&
                  (n.id || n.at.endsWith("Z")) && (
                    <>
                      <Button
                        type="text"
                        size="small"
                        className="edit-note"
                        aria-label="Edit comment"
                        title="Edit comment"
                        disabled={!!editing}
                        onClick={() => edit(n)}
                      >
                        <Pencil size={14} />
                      </Button>
                      <Button
                        type="text"
                        size="small"
                        className="delete-note"
                        aria-label={"Delete comment by " + n.author}
                        title="Delete comment"
                        onClick={() => {
                          if (editing === n) finishEditing();
                          remove(i);
                        }}
                      >
                        <X size={16} />
                      </Button>
                    </>
                  )}
              </div>
            </div>
            {n.doc ? (
              <FormattedNote doc={n.doc} />
            ) : (
              <FormattedNote
                doc={{ content: [{ content: [{ text: n.text }] }] }}
              />
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
