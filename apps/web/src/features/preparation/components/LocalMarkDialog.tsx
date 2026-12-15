import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import SignaturePad from 'signature_pad';
import '@fontsource/allura/400.css';
import '@fontsource/dancing-script/400.css';
import '@fontsource/caveat/400.css';
import {
  MarkCreation,
  type MarkMode,
  type MarkInk,
  type MarkStyle,
} from '../../../shared/pdf/MarkCreation';
import { Button, Dialog, Notice } from '../../../shared/ui';
import {
  decodeMarkImage,
  inkColor,
  nonblankPixels,
  typedMarkImage,
  type LocalMark,
  type MarkKind,
} from '../model/localMarks';

type Drawing = ReturnType<SignaturePad['toData']>;
function DrawSurface({
  ink,
  data,
  revision,
  onImage,
}: {
  ink: MarkInk;
  data: MutableRefObject<Drawing>;
  revision: number;
  onImage: (image: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const callback = useRef(onImage);
  useEffect(() => {
    callback.current = onImage;
  }, [onImage]);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let pad: SignaturePad | undefined;
    let width = 0;
    let height = 0;
    let drawing = false;
    function publish() {
      if (!pad || !element) return;
      data.current = pad.toData();
      const context = element.getContext('2d');
      const valid = context && !pad.isEmpty() &&
        nonblankPixels(context.getImageData(0, 0, element.width, element.height).data);
      callback.current(valid ? pad.toDataURL('image/png') : '');
    }
    function begin() { drawing = true; }
    function end() {
      drawing = false;
      publish();
      resize();
    }
    function resize() {
      if (!element || drawing) return;
      const nextWidth = Math.round(element.clientWidth);
      const nextHeight = Math.round(element.clientHeight);
      if (nextWidth < 2 || nextHeight < 2 || (pad && nextWidth === width && nextHeight === height)) return;
      const previous = data.current.map((group) => ({
        ...group,
        penColor: inkColor(ink),
        points: group.points.map((point) => ({ ...point,
          x: width ? point.x * nextWidth / width : point.x,
          y: height ? point.y * nextHeight / height : point.y,
        })),
      }));
      pad?.removeEventListener('beginStroke', begin);
      pad?.removeEventListener('endStroke', end);
      pad?.off();
      width = nextWidth;
      height = nextHeight;
      element.width = width;
      element.height = height;
      pad = new SignaturePad(element, { penColor: inkColor(ink), minWidth: 1, maxWidth: 2.5 });
      if (previous.length) pad.fromData(previous);
      pad.addEventListener('beginStroke', begin);
      pad.addEventListener('endStroke', end);
      element.dataset.drawReady = 'true';
      publish();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => {
      observer.disconnect();
      delete element.dataset.drawReady;
      pad?.removeEventListener('beginStroke', begin);
      pad?.removeEventListener('endStroke', end);
      pad?.off();
    };
  }, [ink, data, revision]);
  return <canvas ref={canvas} className="mudra-mark-draw" aria-label="Draw your mark" />;
}

export function LocalMarkPreview({ mark }: { mark: LocalMark }) {
  return <img className="mudra-local-mark-image" src={mark.image} alt={mark.kind + ' preview'} />;
}

type Props = {
  kind: MarkKind;
  existing?: LocalMark;
  emptyCount: number;
  maxBytes: number;
  onClose: () => void;
  onApply: (mark: LocalMark, bulk: boolean) => void;
};

export function LocalMarkDialog({ kind, existing, emptyCount, maxBytes, onClose, onApply }: Props) {
  const [mode, setMode] = useState<MarkMode>('type');
  const [text, setText] = useState('');
  const [style, setStyle] = useState<MarkStyle>('Allura');
  const [ink, setInk] = useState<MarkInk>('black');
  const [typed, setTyped] = useState({ key: '', image: '', error: '' });
  const [drawn, setDrawn] = useState('');
  const [uploaded, setUploaded] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [bulk, setBulk] = useState<LocalMark | null>(null);
  const [revision, setRevision] = useState(0);
  const data = useRef<Drawing>([]);
  const epoch = useRef(0);
  const key = JSON.stringify([text, style, ink]);
  useEffect(() => {
    let live = true;
    void typedMarkImage(text, style, ink)
      .then((image) => {
        if (live) setTyped({ key, image, error: '' });
      })
      .catch(() => {
        if (live)
          setTyped({ key, image: '', error: 'Unable to render this mark with the selected font.' });
      });
    return () => {
      live = false;
    };
  }, [key, text, style, ink]);
  useEffect(
    () => () => {
      epoch.current++;
    },
    [],
  );

  const image =
    mode === 'type' ? (typed.key === key ? typed.image : '') : mode === 'draw' ? drawn : uploaded;
  const mark: LocalMark | null = image
    ? {
        kind,
        mode,
        image,
        ...(mode === 'type' ? { text, style, ink } : mode === 'draw' ? { ink } : {}),
      }
    : null;
  const error =
    mode === 'upload' ? uploadError : mode === 'type' && typed.key === key ? typed.error : '';

  function changeMode(next: MarkMode) {
    epoch.current++;
    setUploading(false);
    setMode(next);
    setBulk(null);
  }
  function clear() {
    epoch.current++;
    setUploading(false);
    setBulk(null);
    if (mode === 'type') setText('');
    else if (mode === 'draw') {
      data.current = [];
      setDrawn('');
      setRevision((old) => old + 1);
    } else {
      setUploaded('');
      setUploadError('');
    }
  }
  async function files(selected: File[]) {
    const id = ++epoch.current;
    setUploaded('');
    setUploadError('');
    setUploading(false);
    setBulk(null);
    if (selected.length !== 1 || !selected[0] || maxBytes <= 0) {
      setUploadError('Choose one PNG or JPEG with available configuration.');
      return;
    }
    setUploading(true);
    try {
      const decoded = await decodeMarkImage(selected[0], Math.min(2_000_000, maxBytes));
      if (id === epoch.current) setUploaded(decoded);
    } catch (error) {
      if (id === epoch.current)
        setUploadError(error instanceof Error ? error.message : 'Invalid mark image.');
    } finally {
      if (id === epoch.current) setUploading(false);
    }
  }

  return (
    <Dialog title={'Create ' + kind.toLowerCase()} open wide onClose={onClose}>
      {bulk ? (
        <section className="mudra-local-panel" aria-label="Confirm bulk mark">
          <Notice
            tone="info"
            title="Apply to empty matching fields"
            message={
              'Apply this ' +
              kind.toLowerCase() +
              ' to ' +
              emptyCount +
              ' empty matching fields? Existing marks will not change.'
            }
          />
          <LocalMarkPreview mark={bulk} />
          <div className="mudra-local-tools">
            <Button label="Back to mark" variant="secondary" onClick={() => setBulk(null)} />
            <Button
              label="Confirm apply to empty fields"
              disabled={emptyCount < 1}
              onClick={() => onApply(bulk, true)}
            />
          </div>
        </section>
      ) : (
        <MarkCreation
          kind={kind === 'Signature' ? 'signature' : 'initials'}
          mode={mode}
          text={text}
          style={style}
          ink={ink}
          drawSurface={<DrawSurface ink={ink} data={data} revision={revision} onImage={setDrawn} />}
          preview={
            mark ? (
              <LocalMarkPreview mark={mark} />
            ) : (
              <p>{uploading ? 'Inspecting image…' : 'No mark selected'}</p>
            )
          }
          {...(existing
            ? {
                savedPreview: <LocalMarkPreview mark={existing} />,
                onUseExisting: () => onApply(existing, false),
              }
            : {})}
          {...(error ? { error } : {})}
          canApply={Boolean(mark) && !uploading}
          emptyMatchingCount={emptyCount}
          onModeChange={changeMode}
          onTextChange={setText}
          onStyleChange={setStyle}
          onInkChange={setInk}
          onFiles={(selected) => {
            void files(selected);
          }}
          onClear={clear}
          onCancel={onClose}
          onApply={() => {
            if (mark && !uploading) onApply(mark, false);
          }}
          onApplyAllRequest={() => {
            if (mark && !uploading) setBulk(mark);
          }}
        />
      )}
    </Dialog>
  );
}
