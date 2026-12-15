import { useEffect, useRef } from 'react';
import SignaturePad from 'signature_pad';
import type { MarkInk } from '../../../shared/pdf/MarkCreation';

export const inkColor = (ink: MarkInk) => (ink === 'black' ? '#202020' : '#174A99');

function visiblePng(canvas: HTMLCanvasElement): string | null {
  const context = canvas.getContext('2d');
  if (!context) return null;
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height).data;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3]! > 0) {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < left || bottom < top) return null;
  const cropped = document.createElement('canvas');
  cropped.width = right - left + 1;
  cropped.height = bottom - top + 1;
  const target = cropped.getContext('2d');
  if (!target) return null;
  target.drawImage(
    canvas,
    left,
    top,
    cropped.width,
    cropped.height,
    0,
    0,
    cropped.width,
    cropped.height,
  );
  const image = cropped.toDataURL('image/png');
  cropped.width = 0;
  cropped.height = 0;
  return image.length <= 400_000 ? image : null;
}

function recolor(canvas: HTMLCanvasElement, color: string) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.save();
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.restore();
}

type Props = {
  ink: MarkInk;
  initialImage: string | null;
  onImage: (image: string | null) => void;
  onDrawing: (drawing: boolean) => void;
};

/** Bounded CSS-pixel drawing surface; temporary pixels and listeners stay inside the dialog. */
export function LocalDrawingPad({ ink, initialImage, onImage, onDrawing }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const instance = useRef<SignaturePad | null>(null);
  const initial = useRef(initialImage);
  const currentInk = useRef(ink);
  const initialInk = useRef(ink);
  const busy = useRef(false);
  const callbacks = useRef({ onImage, onDrawing });
  useEffect(() => {
    callbacks.current = { onImage, onDrawing };
  }, [onImage, onDrawing]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    // Modal opening may briefly report a transformed or zero-sized rectangle.
    // clientWidth measures the layout width used for canvas coordinates.
    element.width = Math.max(1, Math.min(480, element.clientWidth || 480));
    element.height = 150;
    const pad = new SignaturePad(element, {
      penColor: inkColor(currentInk.current),
      minWidth: 0.8,
      maxWidth: 2.5,
    });
    instance.current = pad;
    let disposed = false;
    let drawing = false;
    let restoring = false;
    function begin() {
      drawing = true;
      busy.current = true;
      callbacks.current.onDrawing(true);
    }
    function end() {
      drawing = false;
      busy.current = false;
      if (disposed || !element) return;
      try {
        // One selected ink per drawn draft, even if it changed during a gesture.
        recolor(element, inkColor(currentInk.current));
        callbacks.current.onImage(visiblePng(element));
        resize();
      } finally {
        callbacks.current.onDrawing(false);
      }
    }
    pad.addEventListener('beginStroke', begin);
    pad.addEventListener('endStroke', end);
    function resize() {
      if (disposed || drawing || restoring || !element) return;
      const width = Math.min(480, element.clientWidth);
      if (width < 1) return;
      if (width === element.width) return;
      const copy = document.createElement('canvas');
      copy.width = element.width;
      copy.height = element.height;
      copy.getContext('2d')?.drawImage(element, 0, 0);
      element.width = width;
      pad.clear();
      const scale = Math.min(1, width / copy.width);
      element.getContext('2d')?.drawImage(copy, 0, 0, copy.width * scale, copy.height * scale);
      copy.width = 0;
      copy.height = 0;
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    if (initial.current) {
      restoring = true;
      busy.current = true;
      callbacks.current.onDrawing(true);
      pad.off();
      const image = new Image();
      image.onload = () => {
        if (disposed) return;
        const scale = Math.min(1, element.width / image.width, element.height / image.height);
        element.getContext('2d')?.drawImage(image, 0, 0, image.width * scale, image.height * scale);
        restoring = false;
        busy.current = false;
        if (currentInk.current !== initialInk.current) {
          recolor(element, inkColor(currentInk.current));
          callbacks.current.onImage(visiblePng(element));
        }
        resize();
        pad.on();
        callbacks.current.onDrawing(false);
      };
      image.onerror = () => {
        if (disposed) return;
        restoring = false;
        busy.current = false;
        resize();
        callbacks.current.onImage(null);
        callbacks.current.onDrawing(false);
        pad.on();
      };
      image.src = initial.current;
    }
    return () => {
      disposed = true;
      busy.current = false;
      observer.disconnect();
      pad.removeEventListener('beginStroke', begin);
      pad.removeEventListener('endStroke', end);
      pad.off();
      instance.current = null;
      element.width = 0;
      element.height = 0;
    };
  }, []);

  useEffect(() => {
    if (currentInk.current === ink) return;
    currentInk.current = ink;
    if (instance.current) instance.current.penColor = inkColor(ink);
    const element = canvas.current;
    if (element && !busy.current) {
      recolor(element, inkColor(ink));
      callbacks.current.onImage(visiblePng(element));
    }
  }, [ink]);

  return (
    <canvas
      ref={canvas}
      aria-label="Draw your mark"
      style={{
        display: 'block',
        width: '100%',
        minWidth: 0,
        touchAction: 'none',
        maxWidth: 480,
        height: 150,
        background: '#fff',
        outline: '1px solid var(--control-border)',
      }}
    />
  );
}
