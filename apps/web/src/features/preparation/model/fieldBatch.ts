import type { Rect } from '@mudra/pdf-geometry';
import { fromViewPercent, toViewPercent } from '../../../shared/pdf/pageGeometry';
import { geometryForPage, type LocalField, type LocalFile } from './localDraft';

type Delta = { dx: number; dy: number; dw?: number; dh?: number };

/** All-or-nothing batch. A rejected rectangle leaves every original field untouched. */
export function moveFieldBatch(
  fields: readonly LocalField[],
  files: readonly LocalFile[],
  delta: Delta,
): LocalField[] | null {
  const next: LocalField[] = [];
  for (const field of fields) {
    const geometry = geometryForPage(files, field.pageId);
    if (!geometry) return null;
    const view = toViewPercent(field, geometry);
    const rectangle = fromViewPercent(
      {
        x: view.x + delta.dx,
        y: view.y + delta.dy,
        width: view.width + (delta.dw ?? 0),
        height: view.height + (delta.dh ?? 0),
      },
      geometry,
    );
    if (!rectangle) return null;
    next.push({ ...field, ...rectangle });
  }
  return next;
}

/** Copy only configuration. Each new field receives a distinct identity. */
export function duplicateFieldBatch(
  fields: readonly LocalField[],
  files: readonly LocalFile[],
  createId: () => string,
  targetPage?: string,
): LocalField[] | null {
  const copies: LocalField[] = [];
  for (const field of fields) {
    const source = geometryForPage(files, field.pageId);
    const pageId = targetPage ?? field.pageId;
    const target = geometryForPage(files, pageId);
    if (!source || !target) return null;
    const view: Rect = toViewPercent(field, source);
    const rectangle = fromViewPercent({ ...view, x: view.x + 3, y: view.y + 3 }, target);
    if (!rectangle) return null;
    copies.push({ ...field, ...rectangle, pageId, id: createId() });
  }
  return copies;
}
