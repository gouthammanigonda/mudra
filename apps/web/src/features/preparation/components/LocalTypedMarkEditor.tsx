import { useEffect, useRef, useState } from 'react';
import '@fontsource/allura/400.css';
import '@fontsource/dancing-script/600.css';
import '@fontsource/caveat/600.css';
import {
  MarkCreation,
  type MarkInk,
  type MarkMode,
  type MarkStyle,
} from '../../../shared/pdf/MarkCreation';
import {
  type LocalTypedMark,
  type LocalUploadedMark,
  type LocalMark,
  type MarkKind,
} from '../model/localTypedMark';
import { readLocalMarkUpload, markUploadLimitLabel } from '../model/localMarkUpload';
import { Button, Notice } from '../../../shared/ui';
import { LocalDrawingPad, inkColor } from './LocalDrawingPad';

export function TypedMarkPreview({ mark }: { mark: LocalMark }) {
  if (mark.method !== 'type') {
    return (
      <img
        src={mark.image}
        alt={(mark.method === 'draw' ? 'Drawn ' : 'Uploaded ') + mark.kind}
        style={{
          display: 'block',
          maxWidth: '100%',
          maxHeight: '100%',
          objectFit: 'contain',
          height: 'auto',
          width: 'auto',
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
  maxUploadedMarkBytes: number | null;
  applied: LocalMark | null;
  reusable: LocalMark | null;
  onApply: (mark: LocalMark) => void;
  emptyMatchingIds: readonly string[];
  onApplyAll: (mark: LocalMark, ids: readonly string[]) => boolean;
  onCancel: () => void;
};

/** A fresh dialog draft cannot change applied fields until the user confirms. */
export function LocalTypedMarkEditor({
  kind,
  maxUploadedMarkBytes,
  applied,
  reusable,
  onApply,
  emptyMatchingIds,
  onApplyAll,
  onCancel,
}: Props) {
  const uploadLimitLabel = markUploadLimitLabel(maxUploadedMarkBytes);
  const [mode, setMode] = useState<MarkMode>(applied?.method ?? 'type');
  const [text, setText] = useState(applied?.method === 'type' ? applied.text : '');
  const [style, setStyle] = useState<MarkStyle>(
    applied?.method === 'type' ? applied.style : 'Allura',
  );
  const [ink, setInk] = useState<MarkInk>(applied?.method === 'type' ? applied.ink : 'black');
  const [drawInk, setDrawInk] = useState<MarkInk>(
    applied?.method === 'draw' ? applied.ink : 'black',
  );
  const [image, setImage] = useState<string | null>(
    applied?.method === 'draw' ? applied.image : null,
  );
  const [drawing, setDrawing] = useState(false);
  const [uploaded, setUploaded] = useState<LocalUploadedMark | null>(
    applied?.method === 'upload' ? applied : null,
  );
  const [uploadError, setUploadError] = useState('');
  const [checking, setChecking] = useState(false);
  const uploadGeneration = useRef(0);
  useEffect(
    () => () => {
      uploadGeneration.current += 1;
    },
    [],
  );
  function stopUpload() {
    uploadGeneration.current += 1;
    setChecking(false);
    setUploadError('');
  }
  async function selectUpload(files: File[]) {
    const generation = ++uploadGeneration.current;
    setUploaded(null);
    setUploadError('');
    if (files.length !== 1 || !files[0]) {
      setUploadError('Choose one mark image.');
      setChecking(false);
      return;
    }
    setChecking(true);
    try {
      const result = await readLocalMarkUpload(files[0], maxUploadedMarkBytes);
      if (generation === uploadGeneration.current)
        setUploaded({ method: 'upload', kind, ...result });
    } catch (error) {
      if (generation === uploadGeneration.current) {
        setUploadError(error instanceof Error ? error.message : 'Image could not be opened.');
      }
    } finally {
      if (generation === uploadGeneration.current) setChecking(false);
    }
  }
  const [padKey, setPadKey] = useState(0);
  const [confirmation, setConfirmation] = useState<{ mark: LocalMark; ids: string[] } | null>(null);
  const [bulkError, setBulkError] = useState('');
  const typed: LocalTypedMark = { method: 'type', kind, text, style, ink };
  const mark: LocalMark | null =
    mode === 'type' && text.trim()
      ? typed
      : mode === 'draw' && image
        ? { method: 'draw', kind, ink: drawInk, image }
        : mode === 'upload'
          ? uploaded
          : null;
  const canApply =
    Boolean(mark) &&
    !drawing &&
    !checking &&
    (mode !== 'upload' || (!uploadError && Boolean(uploadLimitLabel)));
  if (confirmation) {
    return (
      <section className="mudra-signing-panel" aria-label="Confirm bulk application">
        <Notice
          title="Confirm bulk application"
          tone="info"
          message={`Apply this ${kind} to ${confirmation.ids.length} empty matching fields? Existing marks and other field types will stay unchanged.`}
        />
        <div className="mudra-mark-preview">
          <TypedMarkPreview mark={confirmation.mark} />
        </div>
        {bulkError && <p role="alert">{bulkError}</p>}
        <div className="mudra-signing-actions">
          <Button
            label="Back to mark"
            variant="secondary"
            onClick={() => {
              setConfirmation(null);
              setBulkError('');
            }}
          />
          <Button
            label="Confirm bulk apply"
            onClick={() => {
              if (!onApplyAll(confirmation.mark, confirmation.ids)) {
                setBulkError(
                  'Matching fields changed. Go back and review the updated field count.',
                );
              }
            }}
          />
        </div>
      </section>
    );
  }
  return (
    <MarkCreation
      kind={kind}
      uploadDescription={
        uploadLimitLabel
          ? 'PNG or JPEG · maximum ' + uploadLimitLabel
          : 'Mark upload configuration unavailable.'
      }
      uploadDisabled={!uploadLimitLabel}
      mode={mode}
      text={text}
      style={style}
      ink={mode === 'draw' ? drawInk : ink}
      drawSurface={
        <div className="mudra-signing-panel">
          <p>Draw with your mouse or finger. Use Type or Upload if drawing is difficult.</p>
          <LocalDrawingPad
            key={padKey}
            ink={drawInk}
            initialImage={image}
            onImage={setImage}
            onDrawing={setDrawing}
          />
        </div>
      }
      preview={
        checking && mode === 'upload' ? (
          <span role="status">Checking image…</span>
        ) : mark ? (
          <TypedMarkPreview mark={mark} />
        ) : (
          <span>No mark</span>
        )
      }
      savedPreview={reusable ? <TypedMarkPreview mark={reusable} /> : undefined}
      {...(mode === 'upload' && uploadError ? { error: uploadError } : {})}
      canApply={canApply}
      emptyMatchingCount={emptyMatchingIds.length}
      onApplyAllRequest={() => {
        if (canApply && mark && emptyMatchingIds.length) {
          setBulkError('');
          setConfirmation({ mark, ids: [...emptyMatchingIds] });
        }
      }}
      onModeChange={(next) => {
        setDrawing(false);
        if (next !== 'upload') stopUpload();
        setMode(next);
      }}
      onTextChange={setText}
      onStyleChange={setStyle}
      onInkChange={mode === 'draw' ? setDrawInk : setInk}
      onFiles={(files) => {
        void selectUpload(files);
      }}
      onClear={() => {
        if (mode === 'draw') {
          setImage(null);
          setDrawing(false);
          setPadKey((key) => key + 1);
        } else if (mode === 'type') setText('');
        else {
          stopUpload();
          setUploaded(null);
        }
      }}
      onCancel={() => {
        stopUpload();
        onCancel();
      }}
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
              } else if (reusable.method === 'draw') {
                setImage(reusable.image);
                setPadKey((key) => key + 1);
              } else {
                setUploaded(reusable);
              }
              stopUpload();
              if (reusable.method === 'type') setInk(reusable.ink);
              if (reusable.method === 'draw') setDrawInk(reusable.ink);
              setDrawing(false);
              setMode(reusable.method);
            },
          }
        : {})}
    />
  );
}
