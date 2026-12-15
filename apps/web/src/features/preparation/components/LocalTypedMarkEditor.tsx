import { useState } from 'react';
import '@fontsource/allura/400.css';
import '@fontsource/dancing-script/600.css';
import '@fontsource/caveat/600.css';
import {
  MarkCreation,
  type MarkInk,
  type MarkMode,
  type MarkStyle,
} from '../../../shared/pdf/MarkCreation';
import { type LocalTypedMark, type MarkKind } from '../model/localTypedMark';

export function TypedMarkPreview({ mark }: { mark: LocalTypedMark }) {
  return (
    <span
      style={{
        fontFamily: mark.style + ', cursive',
        fontWeight: mark.style === 'Allura' ? 400 : 600,
        color: mark.ink === 'black' ? '#202020' : '#174A99',
        fontSize: '1.5em',
        overflowWrap: 'anywhere',
      }}
    >
      {mark.text}
    </span>
  );
}

type Props = {
  kind: MarkKind;
  applied: LocalTypedMark | null;
  reusable: LocalTypedMark | null;
  onApply: (mark: LocalTypedMark) => void;
  onCancel: () => void;
};

/** A fresh dialog draft cannot change applied fields until the user confirms. */
export function LocalTypedMarkEditor({ kind, applied, reusable, onApply, onCancel }: Props) {
  const [mode, setMode] = useState<MarkMode>('type');
  const [text, setText] = useState(applied?.text ?? '');
  const [style, setStyle] = useState<MarkStyle>(applied?.style ?? 'Allura');
  const [ink, setInk] = useState<MarkInk>(applied?.ink ?? 'black');
  const mark: LocalTypedMark = { method: 'type', kind, text, style, ink };
  const canApply = mode === 'type' && Boolean(text.trim());
  return (
    <MarkCreation
      kind={kind}
      mode={mode}
      text={text}
      style={style}
      ink={ink}
      drawSurface={<p>Drawing is not available in this preview yet.</p>}
      preview={
        mode === 'type' && text.trim() ? <TypedMarkPreview mark={mark} /> : <span>No mark</span>
      }
      savedPreview={reusable ? <TypedMarkPreview mark={reusable} /> : undefined}
      {...(mode === 'upload'
        ? { error: 'Image upload is not available in this preview yet.' }
        : {})}
      canApply={canApply}
      onModeChange={setMode}
      onTextChange={setText}
      onStyleChange={setStyle}
      onInkChange={setInk}
      onFiles={() => undefined}
      onClear={() => setText('')}
      onCancel={onCancel}
      onApply={() => {
        if (canApply) onApply(mark);
      }}
      {...(reusable
        ? {
            onUseExisting: () => {
              // Reuse loads the draft; applying it still requires explicit confirmation.
              setText(reusable.text);
              setStyle(reusable.style);
              setInk(reusable.ink);
              setMode('type');
            },
          }
        : {})}
    />
  );
}
