import { Button, Input } from "antd";

import { useLayoutEffect, useEffect, useRef, useState } from "react";
import {
  useEditor,
  EditorContent,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import { Extension, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import Bold from "@tiptap/extension-bold";
import Link from "@tiptap/extension-link";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import {
  mentionRanges,
  colors,
  webAddress,
  controls,
  operators,
} from "./FormattedNote";

const mentionHighlight = Extension.create({
  name: "mentionHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          decorations({ doc }) {
            const highlights: Decoration[] = [];
            doc.descendants((node, pos) => {
              if (!node.isTextblock) return;
              for (const { start, end } of mentionRanges(node.textContent)) {
                highlights.push(
                  Decoration.inline(pos + 1 + start, pos + 1 + end, {
                    class: "operator-mention",
                  }),
                );
              }
              return false;
            });
            return DecorationSet.create(doc, highlights);
          },
        },
      }),
    ];
  },
});

export const commentExtensions = [
  mentionHighlight,
  Document,
  Paragraph,
  Text,
  Bold,
  TextStyle,
  Color,
  Link.configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    isAllowedUri: (value) => Boolean(webAddress(value)),
  }),
];

function mentionAtCursor(editor: Editor) {
  const { empty, $from } = editor.state.selection;
  if (!empty) return null;
  const before = $from.parent.textBetween(0, $from.parentOffset);
  const match = before.match(/(?:^|[\s(\[{])@([\p{L}\p{N}_.-]*)$/u);
  if (!match) return null;
  return {
    query: match[1].toLowerCase(),
    from: $from.pos - match[1].length - 1,
    to: $from.pos,
  };
}
type Control = (typeof controls)[number][0];

export function CommentEditor({
  editor,
  initialAction,
  send,
  editing,
}: {
  editor: Editor;
  initialAction?: string;
  send: () => void;
  editing: boolean;
}) {
  const initial = useRef(initialAction);
  useEffect(() => {
    const name = controls.find(([name]) => name === initial.current)?.[0];
    initial.current = undefined;
    if (name) activate(name);
  }, []);
  const [menu, show] = useState<Control | null>(null);
  const [active, setActive] = useState(0);
  const mention = mentionAtCursor(editor);
  const matches = operators.filter(({ name, handle }) => {
    const query = mention?.query ?? "";
    return name.toLowerCase().includes(query) || handle.includes(query);
  });
  useEffect(() => {
    function update() {
      const token = mentionAtCursor(editor);
      setActive(0);
      show((current) =>
        token
          ? "Mention operator"
          : current === "Mention operator"
            ? null
            : current,
      );
    }
    editor.on("update", update);
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("update", update);
      editor.off("selectionUpdate", update);
    };
  }, [editor]);
  function insertMention(handle: string) {
    // Restore the selection before inserting from the toolbar between comments.
    editor.view.focus();
    const token = mentionAtCursor(editor);
    const { from, to, $from } = editor.state.selection;
    const before = $from.nodeBefore?.text ?? "";
    const prefix = !token && before && !/\s$/.test(before) ? " " : "";
    editor
      .chain()
      .insertContentAt(
        token ? { from: token.from, to: token.to } : { from, to },
        prefix + handle + " ",
      )
      .run();
    show(null);
  }
  const [address, setAddress] = useState("");
  const [error, setError] = useState(false);
  const toolbar = useRef<HTMLDivElement>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      link: e.isActive("link"),
      color: e.getAttributes("textStyle").color,
      empty: e.isEmpty,
    }),
  });
  useEffect(() => {
    if (!menu) return;
    function dismiss(e: PointerEvent) {
      if (!toolbar.current?.contains(e.target as Node)) show(null);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        show(null);
        editor.commands.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [menu, editor]);
  function activate(name: Control) {
    if (name === "Bold") {
      editor.chain().focus().toggleBold().run();
      show(null);
      return;
    }
    if (name === "Insert link") {
      setAddress(editor.getAttributes("link").href ?? "");
      setError(false);
    }
    show(menu === name ? null : name);
  }
  function addLink() {
    const raw = address.trim();
    const href = webAddress(
      /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : "https://" + raw,
    );
    if (!href) {
      setError(true);
      return;
    }
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !state.link) {
      chain
        .insertContent({
          type: "text",
          text: raw,
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else chain.extendMarkRange("link").setLink({ href }).run();
    show(null);
  }
  return (
    <>
      <div
        className="note-toolbar"
        ref={toolbar}
        role="group"
        aria-label="Comment formatting"
      >
        {controls.map(([name, Icon]) => (
          <Button
            type="text"
            className="note-tool"
            key={name}
            title={name}
            aria-label={name}
            aria-expanded={name === "Bold" ? undefined : menu === name}
            aria-pressed={name === "Bold" ? state.bold : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => activate(name)}
          >
            <Icon size={19} />
            {name === "Text color" && state.color && (
              <i style={{ background: state.color }} />
            )}
          </Button>
        ))}
        {menu && (
          <div className="note-popover">
            {menu === "Mention operator" && (
              <>
                {matches.length === 0 && (
                  <p role="status" className="p-2">
                    No matching operators
                  </p>
                )}
                {matches.map(({ name, handle }, index) => (
                  <Button
                    type="text"
                    className="operator-option"
                    key={handle}
                    data-active={index === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertMention(handle)}
                  >
                    <span>{name}</span>
                    <span>{handle}</span>
                  </Button>
                ))}
              </>
            )}
            {menu === "Text color" && (
              <div className="note-palette">
                {Object.entries(colors).map(([name, color]) => (
                  <Button
                    type="text"
                    key={name}
                    title={name}
                    aria-label={name}
                    style={{ background: color }}
                    onClick={() => {
                      const chain = editor.chain().focus();
                      if (name === "Default") chain.unsetColor().run();
                      else chain.setColor(color).run();
                      show(null);
                    }}
                  />
                ))}
              </div>
            )}
            {menu === "Insert link" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addLink();
                }}
              >
                <Input
                  aria-label="Link URL"
                  autoFocus
                  placeholder="https://example.com"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setError(false);
                  }}
                />
                {error && (
                  <p role="alert">Enter a valid HTTP or HTTPS address.</p>
                )}
                <div>
                  {state.link && (
                    <Button
                      type="text"
                      onClick={() => {
                        editor
                          .chain()
                          .focus()
                          .extendMarkRange("link")
                          .unsetLink()
                          .run();
                        show(null);
                      }}
                    >
                      Remove link
                    </Button>
                  )}
                  <Button
                    htmlType="submit"
                    type="link"
                    disabled={!address.trim()}
                  >
                    Apply
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
      <div className="w-full">
        <EditorContent
          editor={editor}
          className="comment-composer"
          data-empty={state.empty}
          onKeyDownCapture={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (menu === "Mention operator" && !e.shiftKey) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                e.stopPropagation();
                const step = e.key === "ArrowDown" ? 1 : -1;
                if (matches.length)
                  setActive(
                    (i) => (i + step + matches.length) % matches.length,
                  );
                return;
              }
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                if (matches[active]) insertMention(matches[active].handle);
                return;
              }
            }
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.stopPropagation();
              show(null);
              send();
            }
          }}
        />
        <p className="px-4 py-1 text-[12px] leading-4 text-[#676773]">
          {menu === "Mention operator"
            ? "↑ ↓ Select · Enter to insert · Esc to close"
            : editing
              ? "Press Enter to save"
              : "Press Enter to send"}
        </p>
      </div>
    </>
  );
}
export function Composer({
  initial,
  ready,
  send,
  editing,
  focus,
  action,
}: {
  initial?: JSONContent;
  ready: (editor: Editor) => void;
  send: () => void;
  editing: boolean;
  focus: boolean;
  action?: string;
}) {
  const editor = useEditor({
    content: initial,
    extensions: commentExtensions,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "Comment",
        "aria-multiline": "true",
      },
    },
  });
  const activated = useRef(false);
  useLayoutEffect(() => {
    if (!editor || activated.current) return;
    activated.current = true;
    ready(editor);
    // commands.focus schedules a frame. A fast typist can lose keystrokes
    // between removing the plain input and that frame.
    if (focus) {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
      editor.view.focus();
    }
  }, [editor, ready, focus]);
  return (
    editor && (
      <CommentEditor
        editor={editor}
        editing={editing}
        send={send}
        initialAction={action}
      />
    )
  );
}
