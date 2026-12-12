import { useEffect, useRef, useState } from 'react';
import Modal from '../../../components/UI/Modal';

function getPoint(event) {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
    y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
  };
}

export default function PhotoCropModal({ photo, onApply, onClose }) {
  const previewRef = useRef(null);
  const drag = useRef(null);
  const [area, setArea] = useState(null);
  const aspect = photo.width / photo.height;

  useEffect(() => {
    const preview = previewRef.current;
    preview.getContext('2d').drawImage(
      photo.getElement(), photo.cropX, photo.cropY, photo.width, photo.height,
      0, 0, preview.width, preview.height
    );
  }, [photo]);

  const updateArea = (event) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    const start = drag.current.start;
    const end = getPoint(event);
    setArea({
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x),
      height: Math.abs(start.y - end.y),
    });
  };
  const canCrop = area && area.width >= 0.02 && area.height >= 0.02;

  return (
    <Modal title="Crop Photo" onClose={onClose} size="max-w-2xl">
      <p className="mb-3 text-sm text-gray-600">Drag a box around the part of the photo you want to keep.</p>
      <div
        className="relative mx-auto cursor-crosshair touch-none select-none overflow-hidden bg-gray-100"
        style={{ width: `min(100%, 580px, ${aspect * 50}vh)`, aspectRatio: aspect }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointerId: event.pointerId, start: getPoint(event) };
          updateArea(event);
        }}
        onPointerMove={updateArea}
        onPointerUp={(event) => {
          updateArea(event);
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
          setArea(null);
        }}
      >
        <canvas
          ref={previewRef}
          width={Math.max(1, Math.round(Math.min(1160, 1160 * aspect)))}
          height={Math.max(1, Math.round(Math.min(1160, 1160 / aspect)))}
          className="block h-full w-full"
          aria-label="Photo crop preview"
        />
        {area && (
          <div
            className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]"
            style={{ left: `${area.x * 100}%`, top: `${area.y * 100}%`, width: `${area.width * 100}%`, height: `${area.height * 100}%` }}
          />
        )}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-primary" disabled={!canCrop} onClick={() => onApply(area)}>
          Crop &amp; Zoom
        </button>
      </div>
    </Modal>
  );
}
