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
import { type LocalTypedMark, type LocalMark, type MarkKind } from '../model/localTypedMark';
import { LocalDrawingPad, inkColor } from './LocalDrawingPad';

export function TypedMarkPreview({ mark }: { mark: LocalMark }) {
  if (mark.method === 'draw') {
    return (
      <img
        src={mark.image}
        alt={'Drawn ' + mark.kind}
        style={{
          display: 'block',
          maxWidth: '100%',
          maxHeight: '100%',
          objectFit: 'contain',
          background: '#fff',
        }}
      />
    );
  }
  return (
    <span
      style={{
        fontFamily: mark.style + ', cursive',
        fontWeight: mark.style === 'Allura' ? 400 : 600,
        color: inkColor(mark.ink),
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
  applied: LocalMark | null;
  reusable: LocalMark | null;
  onApply: (mark: LocalMark) => void;
  onCancel: () => void;
};

/** A fresh dialog draft cannot change applied fields until the user confirms. */
export function LocalTypedMarkEditor({ kind, applied, reusable, onApply, onCancel }: Props) {
  const [mode, setMode] = useState<MarkMode>(applied?.method ?? 'type');
  const [text, setText] = useState(applied?.method === 'type' ? applied.text : '');
  const [style, setStyle] = useState<MarkStyle>(
    applied?.method === 'type' ? applied.style : 'Allura',
  );
  const [ink, setInk] = useState<MarkInk>(applied?.ink ?? 'black');
  const [image, setImage] = useState<string | null>(
    applied?.method === 'draw' ? applied.image : null,
  );
  const [drawing, setDrawing] = useState(false);
  const [padKey, setPadKey] = useState(0);
  const typed: LocalTypedMark = { method: 'type', kind, text, style, ink };
  const mark: LocalMark | null =
    mode === 'type' && text.trim()
      ? typed
      : mode === 'draw' && image
        ? { method: 'draw', kind, ink, image }
        : null;
  const canApply = Boolean(mark) && !drawing;
  return (
    <MarkCreation
      kind={kind}
      mode={mode}
      text={text}
      style={style}
      ink={ink}
      drawSurface={
        <LocalDrawingPad
          key={padKey}
          ink={ink}
          initialImage={image}
          onImage={setImage}
          onDrawing={setDrawing}
        />
      }
      preview={mark ? <TypedMarkPreview mark={mark} /> : <span>No mark</span>}
      savedPreview={reusable ? <TypedMarkPreview mark={reusable} /> : undefined}
      {...(mode === 'upload'
        ? { error: 'Image upload is not available in this preview yet.' }
        : {})}
      canApply={canApply}
      onModeChange={(next) => {
        setDrawing(false);
        setMode(next);
      }}
      onTextChange={setText}
      onStyleChange={setStyle}
      onInkChange={setInk}
      onFiles={() => undefined}
      onClear={() => {
        if (mode === 'draw') {
          setImage(null);
          setDrawing(false);
          setPadKey((key) => key + 1);
        } else if (mode === 'type') setText('');
      }}
      onCancel={onCancel}
      onApply={() => {
        if (canApply && mark) onApply(mark);
      }}
      {...(reusable
        ? {
            onUseExisting: () => {
              // Reuse loads the draft; applying it still requires explicit confirmation.
              if (reusable.method === 'type') {
                setText(reusable.text);
                setStyle(reusable.style);
              } else {
                setImage(reusable.image);
                setPadKey((key) => key + 1);
              }
              setInk(reusable.ink);
              setDrawing(false);
              setMode(reusable.method);
            },
          }
        : {})}
    />
  );
}
