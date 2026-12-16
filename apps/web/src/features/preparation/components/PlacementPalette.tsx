import { useEffect, useRef } from 'react';
import interact from 'interactjs';
import { fieldTypes, type FieldType } from '../../../shared/pdf/PdfPatterns';
import { Button } from '../../../shared/ui';
import type { Rect } from '@mudra/pdf-geometry';

type Props = {
  selected: FieldType;
  disabled: boolean;
  onSelect: (type: FieldType) => void;
  onPlace: (type: FieldType, pageId: string, view: Rect) => void;
  onReject: () => void;
};

const initialWidth = 40;
const initialHeight = 12;

/** Palette dragging shares the editor's native coordinate commit path. No HTML drag payload. */
export function PlacementPalette({ selected, disabled, onSelect, onPlace, onReject }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onPlace, onReject });
  useEffect(() => {
    callbacks.current = { onPlace, onReject };
  }, [onPlace, onReject]);
  useEffect(() => {
    const element = root.current;
    if (!element || disabled) return;
    const editor = element.closest<HTMLElement>('.mudra-local-editor');
    const scroller = editor?.querySelector<HTMLElement>('.mudra-pdf-pages');
    if (!editor || !scroller) return;
    let ghost: HTMLDivElement | null = null;
    let point: { x: number; y: number } | null = null;
    let type: FieldType | null = null;
    let frame = 0;
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      ghost?.remove();
      ghost = null;
      point = null;
      type = null;
      delete editor!.dataset.paletteDragging;
    }
    function targetAt(x: number, y: number) {
      const visible = scroller!.getBoundingClientRect();
      if (x < visible.left || x > visible.right || y < visible.top || y > visible.bottom)
        return null;
      return (
        Array.from(scroller!.querySelectorAll<HTMLElement>('[data-preparation-page]')).find(
          (page) => {
            const bounds = page.getBoundingClientRect();
            return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
          },
        ) ?? null
      );
    }
    function paint() {
      if (!point || !ghost) return;
      const target = targetAt(point.x, point.y);
      const bounds = target?.getBoundingClientRect();
      const width = bounds ? (bounds.width * initialWidth) / 100 : 120;
      const height = bounds ? (bounds.height * initialHeight) / 100 : 32;
      ghost.style.width = width + 'px';
      ghost.style.height = height + 'px';
      ghost.style.left = point.x - width / 2 + 'px';
      ghost.style.top = point.y - height / 2 + 'px';
    }
    function scrollFrame() {
      if (!point || !ghost) return;
      const rect = scroller!.getBoundingClientRect();
      if (
        point.x >= rect.left &&
        point.x <= rect.right &&
        point.y >= rect.top &&
        point.y <= rect.bottom
      ) {
        const edge = 36;
        if (point.y < rect.top + edge) scroller!.scrollTop -= 8;
        else if (point.y > rect.bottom - edge) scroller!.scrollTop += 8;
      }
      paint();
      frame = requestAnimationFrame(scrollFrame);
    }
    const instances = Array.from(element.querySelectorAll<HTMLElement>('[data-palette-type]')).map(
      (tile) =>
        interact(tile).draggable({
          inertia: false,
          listeners: {
            start(event) {
              reset();
              type = fieldTypes.find((field) => field === tile.dataset.paletteType) ?? null;
              if (!type) return;
              editor.dataset.paletteDragging = 'true';
              point = { x: event.clientX, y: event.clientY };
              ghost = document.createElement('div');
              ghost.className = 'mudra-palette-ghost';
              ghost.setAttribute('aria-hidden', 'true');
              ghost.textContent = type;
              document.body.appendChild(ghost);
              paint();
              frame = requestAnimationFrame(scrollFrame);
            },
            move(event) {
              if (!ghost) return;
              point = { x: event.clientX, y: event.clientY };
              paint();
            },
            end(event) {
              if (!type || !ghost) return;
              const currentType = type;
              const target = targetAt(event.clientX, event.clientY);
              const bounds = target?.getBoundingClientRect();
              const id = target?.dataset.preparationPage;
              const view =
                bounds && bounds.width > 0 && bounds.height > 0
                  ? {
                      x: ((event.clientX - bounds.left) / bounds.width) * 100 - initialWidth / 2,
                      y: ((event.clientY - bounds.top) / bounds.height) * 100 - initialHeight / 2,
                      width: initialWidth,
                      height: initialHeight,
                    }
                  : null;
              reset();
              if (!id || !view) callbacks.current.onReject();
              else callbacks.current.onPlace(currentType, id, view);
            },
          },
        }),
    );
    function cancelKey(event: KeyboardEvent) {
      if (event.key === 'Escape') reset();
    }
    window.addEventListener('keydown', cancelKey, true);
    window.addEventListener('pointercancel', reset, true);
    window.addEventListener('blur', reset);
    return () => {
      reset();
      instances.forEach((instance) => instance.unset());
      window.removeEventListener('keydown', cancelKey, true);
      window.removeEventListener('pointercancel', reset, true);
      window.removeEventListener('blur', reset);
    };
  }, [disabled]);
  return (
    <div ref={root} className="mudra-field-palette" role="group" aria-label="Field types">
      {fieldTypes.map((type) => (
        <div key={type} data-palette-type={type}>
          <Button
            label={type}
            icon={type === 'Signature' ? 'pen' : type === 'Checkbox' ? 'check' : 'file'}
            variant="secondary"
            aria-pressed={selected === type}
            disabled={disabled}
            onClick={() => onSelect(type)}
          />
        </div>
      ))}
    </div>
  );
}
