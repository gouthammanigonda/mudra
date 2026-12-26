import { useEffect, useRef, useState } from 'react';
import type { RuntimeLimits } from '../../../api/configuration';
import type { OpenedLocalPdf } from '../../../shared/pdf/localPdfEngine';
import { checkFiles, fileSelectionError, totals, type LocalFile } from './localDraft';

export function useLocalPdfImport() {
  const documents = useRef(new Map<string, OpenedLocalPdf>());
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [duplicateName, setDuplicateName] = useState<string | null>(null);
  const duplicateDecision = useRef<((allow: boolean) => void) | null>(null);

  function decideDuplicate(allow: boolean) {
    duplicateDecision.current?.(allow);
  }

  function confirmDuplicate(name: string, controller: AbortController): Promise<boolean> {
    if (controller.signal.aborted) return Promise.resolve(false);
    return new Promise((resolve) => {
      function finish(allow: boolean) {
        controller.signal.removeEventListener('abort', abort);
        if (duplicateDecision.current === finish) duplicateDecision.current = null;
        if (active.current === controller) setDuplicateName(null);
        resolve(allow && !controller.signal.aborted);
      }
      function abort() {
        finish(false);
      }
      duplicateDecision.current = finish;
      controller.signal.addEventListener('abort', abort, { once: true });
      setDuplicateName(name);
    });
  }

  function remove(id: string) {
    const resource = documents.current.get(id);
    documents.current.delete(id);
    if (resource) void resource.close().catch(() => undefined);
  }

  function dispose() {
    const controller = active.current;
    active.current = null;
    controller?.abort();
    setDuplicateName(null);
    for (const id of documents.current.keys()) remove(id);
  }

  useEffect(
    () => () => {
      const controller = active.current;
      active.current = null;
      controller?.abort();
      for (const resource of documents.current.values()) {
        void resource.close().catch(() => undefined);
      }
      documents.current.clear();
    },
    [],
  );

  async function admit(
    files: readonly File[],
    existing: readonly LocalFile[],
    limits: RuntimeLimits | null,
    onAccepted: (file: LocalFile, allowDuplicate: boolean, source: File) => void,
    onNotice: (message: string) => void,
  ) {
    if (active.current) return;
    const invalid = fileSelectionError(existing, files, limits);
    if (invalid || !limits) {
      onNotice(invalid || 'Configuration unavailable.');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    onNotice('');
    const accepted = [...existing];
    const failures: string[] = [];
    try {
      const { openLocalPdf } = await import('../../../shared/pdf/localPdfEngine');
      for (const file of files) {
        if (controller.signal.aborted) break;
        let resource: OpenedLocalPdf | undefined;
        try {
          resource = await openLocalPdf(
            file,
            limits.maxPdfPagesPerRequest - totals(accepted).pages,
            controller.signal,
          );
          if (controller.signal.aborted) {
            await resource.close();
            break;
          }
          const row = {
            id: crypto.randomUUID(),
            name: file.name,
            bytes: file.size,
            pages: resource.document.numPages,
            geometry: resource.pages,
          };
          const error = checkFiles([...accepted, row], limits);
          if (error) throw new Error(error);
          // Identical bytes may be separate ordered file instances, but only with consent.
          let allowDuplicate = false;
          if ([...documents.current.values()].some((old) => old.digest === resource?.digest)) {
            const allow = await confirmDuplicate(file.name, controller);
            if (!allow || controller.signal.aborted) {
              await resource.close();
              continue;
            }
            allowDuplicate = true;
          }
          documents.current.set(row.id, resource);
          accepted.push(row);
          onAccepted(row, allowDuplicate, file);
        } catch {
          if (resource) await resource.close().catch(() => undefined);
          if (!controller.signal.aborted)
            failures.push('A PDF was rejected or could not be opened.');
        }
      }
      if (active.current !== controller) return;
      if (controller.signal.aborted) onNotice('Local file inspection cancelled.');
      else if (failures.length) onNotice(failures.join(' '));
    } catch {
      if (active.current === controller) onNotice('Local PDF engine unavailable.');
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return {
    busy,
    duplicateName,
    decideDuplicate,
    admit,
    remove,
    clear: () => {
      dispose();
      setBusy(false);
    },
    cancel: () => active.current?.abort(),
    document: (id: string) => documents.current.get(id)?.document,
  };
}
