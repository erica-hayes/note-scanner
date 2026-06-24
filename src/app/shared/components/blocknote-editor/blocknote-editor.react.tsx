import * as React from 'react';
import { useEffect, useRef } from 'react';
import { PartialBlock } from '@blocknote/core';
import {
  useCreateBlockNote,
  FormattingToolbar,
  BlockTypeSelect,
  BasicTextStyleButton,
  TextAlignButton,
  NestBlockButton,
  UnnestBlockButton,
  ColorStyleButton,
  CreateLinkButton,
  SideMenuController,
  FilePanelController,
  TableHandlesController,
} from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';

export interface BlockNoteReactProps {
  initialContent: PartialBlock[];
  linedPaper: boolean;
  onChange: (blocks: unknown[]) => void;
}

export function BlockNoteReactEditor({ initialContent, linedPaper, onChange }: BlockNoteReactProps) {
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

  return (
    <BlockNoteView
      editor={editor}
      theme="light"
      formattingToolbar={false}
      data-lined-paper={linedPaper ? 'true' : undefined}
    >
      {/* Always-visible formatting toolbar pinned to top */}
      <div className="bn-static-toolbar-wrap">
        <FormattingToolbar>
          <BlockTypeSelect key="block-type" />
          <BasicTextStyleButton basicTextStyle="bold" key="bold" />
          <BasicTextStyleButton basicTextStyle="italic" key="italic" />
          <BasicTextStyleButton basicTextStyle="underline" key="underline" />
          <BasicTextStyleButton basicTextStyle="strike" key="strike" />
          <BasicTextStyleButton basicTextStyle="code" key="code" />
          <TextAlignButton textAlignment="left" key="align-left" />
          <TextAlignButton textAlignment="center" key="align-center" />
          <TextAlignButton textAlignment="right" key="align-right" />
          <NestBlockButton key="nest" />
          <UnnestBlockButton key="unnest" />
          <ColorStyleButton key="colors" />
          <CreateLinkButton key="link" />
        </FormattingToolbar>
      </div>

      {/* Block drag handles + add-block button on the left margin */}
      <SideMenuController />

      {/* File/image upload panel (opened by / menu image block) */}
      <FilePanelController />

      {/* Table column/row resize handles */}
      <TableHandlesController />
    </BlockNoteView>
  );
}
