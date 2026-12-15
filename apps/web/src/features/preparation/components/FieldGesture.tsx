import { useEffect, useRef, type ReactNode } from 'react';
import interact from 'interactjs';
import type { Rect } from '@mudra/pdf-geometry';

type Props = {
  id: string;
  pageId: string;
  native: Rect;
  view: Rect;
  selected: boolean;
  children: ReactNode;
  onSelect: () => void;
  onToggle?: () => void;
  onCommit: (pageId: string, view: Rect) => void;
  onReject: () => void;
};

/** DOM-only gesture preview. Only a validated end event mutates the draft. */
export function FieldGesture({
  id,
  pageId,
  native,
  view,
  selected,
  children,
  onSelect,
  onToggle,
  onCommit,
  onReject,
}: Props) {
  const node = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onSelect, onCommit, onReject });
  useEffect(() => {
    callbacks.current = { onSelect, onCommit, onReject };
  }, [onSelect, onCommit, onReject]);

  useEffect(() => {
    const element = node.current;
    if (!element) return;
    let gesture: {
      kind: 'drag' | 'resize';
      x: number;
      y: number;
      width: number;
      height: number;
      originalWidth: string;
      originalHeight: string;
    } | null = null;
    function reset() {
      if (!gesture || !element) return;
      element.style.transform = '';
      element.style.width = gesture.originalWidth;
      element.style.height = gesture.originalHeight;
      delete element.dataset.gesturing;
      gesture = null;
    }
    function start(kind: 'drag' | 'resize') {
      if (!element) return;
      reset();
      const box = element.getBoundingClientRect();
      gesture = {
        kind,
        x: 0,
        y: 0,
        width: box.width,
        height: box.height,
        originalWidth: element.style.width,
        originalHeight: element.style.height,
      };
      element.dataset.gesturing = kind;
      callbacks.current.onSelect();
    }
    function paint() {
      if (!element || !gesture) return;
      element.style.transform = 'translate(' + gesture.x + 'px, ' + gesture.y + 'px)';
      if (gesture.kind === 'resize') {
        element.style.width = Math.max(0, gesture.width) + 'px';
        element.style.height = Math.max(0, gesture.height) + 'px';
      }
    }
    function finish() {
      if (!element || !gesture) return;
      const kind = gesture.kind;
      const field = element.getBoundingClientRect();
      const source = element.closest<HTMLElement>('[data-preparation-page]');
      const workspace = element.closest('.mudra-local-editor');
      const targets =
        kind === 'resize'
          ? source
            ? [source]
            : []
          : Array.from(workspace?.querySelectorAll<HTMLElement>('[data-preparation-page]') ?? []);
      const target = targets.find((candidate) => {
        const bounds = candidate.getBoundingClientRect();
        const cx = field.left + field.width / 2;
        const cy = field.top + field.height / 2;
        return (
          bounds.width > 0 &&
          bounds.height > 0 &&
          cx >= bounds.left &&
          cx <= bounds.right &&
          cy >= bounds.top &&
          cy <= bounds.bottom
        );
      });
      const bounds = target?.getBoundingClientRect();
      const targetId = target?.dataset.preparationPage;
      const next = bounds
        ? {
            x: ((field.left - bounds.left) / bounds.width) * 100,
            y: ((field.top - bounds.top) / bounds.height) * 100,
            width: (field.width / bounds.width) * 100,
            height: (field.height / bounds.height) * 100,
          }
        : null;
      const changed = gesture.x !== 0 || gesture.y !== 0 || kind === 'resize';
      reset();
      if (!changed) return;
      if (!targetId || !next || next.width <= 0 || next.height <= 0) {
        callbacks.current.onReject();
        return;
      }
      callbacks.current.onCommit(targetId, next);
    }
    const interaction = interact(element)
      .draggable({
        inertia: false,
        ignoreFrom: '.mudra-gesture-handle',
        listeners: {
          start: () => start('drag'),
          move(event) {
            if (!gesture) return;
            gesture.x += event.dx;
            gesture.y += event.dy;
            paint();
          },
          end: finish,
        },
      })
      .resizable({
        inertia: false,
        edges: {
          left: '.mudra-gesture-nw, .mudra-gesture-sw',
          right: '.mudra-gesture-ne, .mudra-gesture-se',
          top: '.mudra-gesture-nw, .mudra-gesture-ne',
          bottom: '.mudra-gesture-sw, .mudra-gesture-se',
        },
        listeners: {
          start: () => start('resize'),
          move(event) {
            if (!gesture) return;
            gesture.x += event.deltaRect.left;
            gesture.y += event.deltaRect.top;
            gesture.width = event.rect.width;
            gesture.height = event.rect.height;
            paint();
          },
          end: finish,
        },
      });
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape' && gesture) reset();
    }
    window.addEventListener('pointercancel', reset, true);
    window.addEventListener('blur', reset);
    window.addEventListener('keydown', key, true);
    return () => {
      reset();
      interaction.unset();
      window.removeEventListener('pointercancel', reset, true);
      window.removeEventListener('blur', reset);
      window.removeEventListener('keydown', key, true);
    };
  }, [pageId, view.x, view.y, view.width, view.height]);

  return (
    <div
      ref={node}
      className="mudra-local-field"
      data-field-id={id}
      data-native-rect={JSON.stringify(native)}
      onClickCapture={(event) => {
        if (onToggle && (event.shiftKey || event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          event.stopPropagation();
          onToggle();
        }
      }}
      style={{
        left: view.x + '%',
        top: view.y + '%',
        width: view.width + '%',
        height: view.height + '%',
      }}
    >
      {children}
      {selected &&
        ['nw', 'ne', 'sw', 'se'].map((corner) => (
          <span
            key={corner}
            aria-hidden="true"
            className={'mudra-gesture-handle mudra-gesture-' + corner}
          />
        ))}
    </div>
  );
}
