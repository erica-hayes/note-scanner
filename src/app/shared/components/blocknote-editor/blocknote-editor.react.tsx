import * as React from 'react';
import { useEffect, useRef } from 'react';
import { PartialBlock } from '@blocknote/core';
import {
  BasicTextStyleButton,
  BlockNoteViewEditor,
  BlockNoteViewRaw,
  BlockTypeSelect,
  ColorStyleButton,
  CreateLinkButton,
  NestBlockButton,
  TextAlignButton,
  UnnestBlockButton,
  useCreateBlockNote,
} from '@blocknote/react';

export interface BlockNoteReactProps {
  initialContent: PartialBlock[];
  onChange: (blocks: unknown[]) => void;
}

export function BlockNoteReactEditor({ initialContent, onChange }: BlockNoteReactProps) {
  const editor = useCreateBlockNote({
    initialContent: initialContent.length
      ? initialContent
      : [{ type: 'paragraph' } as PartialBlock],
  });

  // Stable ref so the onChange listener is never re-registered on re-renders
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    return editor.onChange(() => {
      onChangeRef.current(JSON.parse(JSON.stringify(editor.document)));
    });
  }, [editor]);

  // BlockNoteViewRaw with renderEditor={false} sets up all the context providers
  // (slash menu, selection state, etc.) without rendering the contentEditable
  // itself. We then place the static toolbar and BlockNoteViewEditor manually
  // so the toolbar buttons live inside the context and layout is ours to control.
  return (
    <BlockNoteViewRaw
      editor={editor}
      formattingToolbar={false}
      renderEditor={false}
      theme="dark"
    >
      <div className="bn-with-static-toolbar">
        <div className="bn-static-toolbar">
          <BlockTypeSelect />
          <div className="bn-toolbar-separator" />
          <BasicTextStyleButton basicTextStyle="bold" />
          <BasicTextStyleButton basicTextStyle="italic" />
          <BasicTextStyleButton basicTextStyle="underline" />
          <BasicTextStyleButton basicTextStyle="strike" />
          <BasicTextStyleButton basicTextStyle="code" />
          <div className="bn-toolbar-separator" />
          <TextAlignButton textAlignment="left" />
          <TextAlignButton textAlignment="center" />
          <TextAlignButton textAlignment="right" />
          <div className="bn-toolbar-separator" />
          <NestBlockButton />
          <UnnestBlockButton />
          <div className="bn-toolbar-separator" />
          <ColorStyleButton />
          <CreateLinkButton />
        </div>
        <BlockNoteViewEditor />
      </div>
    </BlockNoteViewRaw>
  );
}
