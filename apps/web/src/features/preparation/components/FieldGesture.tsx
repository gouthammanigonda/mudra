import { useEffect, useRef, type ReactNode } from 'react';
import interact from 'interactjs';
import type { Rect } from '@mudra/pdf-geometry';

export type GesturePlacement = { id: string; pageId: string; view: Rect };
type Props = {
  id: string;
  pageId: string;
  native: Rect;
  view: Rect;
  selected: boolean;
  children: ReactNode;
  onSelect: () => void;
  onToggle?: () => void;
  onCommit: (placements: GesturePlacement[]) => void;
  onReject: () => void;
};

type Preview = {
  node: HTMLElement;
  box: DOMRect;
  width: string;
  height: string;
};

/** Transient DOM preview. Commit the whole validated selection once, or restore all fields. */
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
  const suppressPointerClick = useRef(false);
  const callbacks = useRef({ onSelect, onCommit, onReject });
  useEffect(() => {
    callbacks.current = { onSelect, onCommit, onReject };
  }, [onSelect, onCommit, onReject]);

  useEffect(() => {
    const element = node.current;
    const workspace = element?.closest<HTMLElement>('.mudra-local-editor');
    const scroller = workspace?.querySelector<HTMLElement>('.mudra-pdf-pages');
    if (!element || !workspace || !scroller) return;
    let previews: Preview[] = [];
    let kind: 'drag' | 'resize' | null = null;
    let dx = 0,
      dy = 0,
      dw = 0,
      dh = 0;
    let scrollStartX = 0,
      scrollStartY = 0;
    let point: { x: number; y: number } | null = null;
    let frame = 0;

    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      for (const item of previews) {
        item.node.style.transform = '';
        item.node.style.width = item.width;
        item.node.style.height = item.height;
        delete item.node.dataset.gesturing;
      }
      previews = [];
      kind = null;
      point = null;
    }

    function paint() {
      if (!kind) return;
      const sx = scroller!.scrollLeft - scrollStartX;
      const sy = scroller!.scrollTop - scrollStartY;
      for (const item of previews) {
        item.node.style.transform = 'translate(' + (dx + sx) + 'px, ' + (dy + sy) + 'px)';
        if (kind === 'resize') {
          item.node.style.width = Math.max(0, item.box.width + dw) + 'px';
          item.node.style.height = Math.max(0, item.box.height + dh) + 'px';
        }
      }
    }

    function autoScroll() {
      if (!kind || !point) return;
      const bounds = scroller!.getBoundingClientRect();
      if (
        point.x >= bounds.left &&
        point.x <= bounds.right &&
        point.y >= bounds.top &&
        point.y <= bounds.bottom
      ) {
        if (point.y < bounds.top + 36) scroller!.scrollTop -= 8;
        else if (point.y > bounds.bottom - 36) scroller!.scrollTop += 8;
      }
      paint();
      frame = requestAnimationFrame(autoScroll);
    }

    function start(action: 'drag' | 'resize', x: number, y: number) {
      reset();
      if (!element || !workspace || !scroller) return;
      const targets =
        element.dataset.selected === 'true'
          ? Array.from(
              workspace.querySelectorAll<HTMLElement>('[data-field-id][data-selected="true"]'),
            )
          : [element];
      if (!targets.includes(element)) return;
      suppressPointerClick.current = true;
      kind = action;
      dx = 0;
      dy = 0;
      dw = 0;
      dh = 0;
      scrollStartX = scroller.scrollLeft;
      scrollStartY = scroller.scrollTop;
      point = { x, y };
      previews = targets.map((target) => ({
        node: target,
        box: target.getBoundingClientRect(),
        width: target.style.width,
        height: target.style.height,
      }));
      for (const item of previews) item.node.dataset.gesturing = action;
      if (targets.length === 1) callbacks.current.onSelect();
      frame = requestAnimationFrame(autoScroll);
    }

    function finish() {
      if (!kind || !scroller) return;
      const changed =
        dx !== 0 ||
        dy !== 0 ||
        dw !== 0 ||
        dh !== 0 ||
        scroller.scrollTop !== scrollStartY ||
        scroller.scrollLeft !== scrollStartX;
      const pages = Array.from(scroller.querySelectorAll<HTMLElement>('[data-preparation-page]'));
      const placements: GesturePlacement[] = [];
      for (const item of previews) {
        const field = item.node.getBoundingClientRect();
        const source = item.node.closest<HTMLElement>('[data-preparation-page]');
        const candidates = kind === 'resize' ? (source ? [source] : []) : pages;
        const target = candidates.find((candidate) => {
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
        const fieldId = item.node.dataset.fieldId;
        if (!bounds || !targetId || !fieldId || field.width <= 0 || field.height <= 0) break;
        placements.push({
          id: fieldId,
          pageId: targetId,
          view: {
            x: ((field.left - bounds.left) / bounds.width) * 100,
            y: ((field.top - bounds.top) / bounds.height) * 100,
            width: (field.width / bounds.width) * 100,
            height: (field.height / bounds.height) * 100,
          },
        });
      }
      const complete = placements.length === previews.length;
      reset();
      if (!changed) return;
      if (!complete) callbacks.current.onReject();
      else callbacks.current.onCommit(placements);
    }

    const interaction = interact(element)
      .draggable({
        inertia: false,
        ignoreFrom: '.mudra-gesture-handle',
        listeners: {
          start(event) {
            start('drag', event.clientX, event.clientY);
          },
          move(event) {
            if (!kind) return;
            dx += event.dx;
            dy += event.dy;
            point = { x: event.clientX, y: event.clientY };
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
          start(event) {
            start('resize', event.clientX, event.clientY);
          },
          move(event) {
            if (!kind) return;
            dx += event.deltaRect.left;
            dy += event.deltaRect.top;
            dw += event.deltaRect.width;
            dh += event.deltaRect.height;
            point = { x: event.clientX, y: event.clientY };
            paint();
          },
          end: finish,
        },
      });
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape' && kind) {
        event.preventDefault();
        reset();
      }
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
      data-selected={selected}
      data-native-rect={JSON.stringify(native)}
      onPointerDownCapture={() => {
        suppressPointerClick.current = false;
      }}
      onClickCapture={(event) => {
        if (suppressPointerClick.current && event.detail !== 0) {
          suppressPointerClick.current = false;
          event.preventDefault();
          event.stopPropagation();
          return;
        }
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
