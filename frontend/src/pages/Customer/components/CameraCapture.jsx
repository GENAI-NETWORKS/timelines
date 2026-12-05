import { useRef, useState, useEffect } from 'react';
import { Camera, Check, RefreshCcw, Upload, AlertCircle } from 'lucide-react';
import Modal from '../../../components/UI/Modal';
import toast from 'react-hot-toast';

export default function CameraCapture({ onCapture, onClose }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const [photo, setPhoto] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    let active = true;
    startCamera(active);
    return () => {
      active = false;
      stopCamera();
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const startCamera = async (isActive = true) => {
    setStarting(true);
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (isActive) {
        setCameraError(
          !window.isSecureContext
            ? 'Live browser camera is blocked on non-HTTPS LAN addresses. Use "Take Photo / Upload" below to open your device camera or choose an image.'
            : 'Camera API is not supported in this browser. Use "Take Photo / Upload" below.'
        );
        setStarting(false);
      }
      return;
    }

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      if (!isActive) {
        mediaStream.getTracks().forEach(t => t.stop());
        return;
      }
      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      if (!isActive) return;
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setCameraError('Camera permission was denied. Please allow camera access in your browser or use "Take Photo / Upload" below.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setCameraError('No camera device found. Use "Take Photo / Upload" below to choose an image.');
      } else {
        setCameraError('Could not start live camera. Use "Take Photo / Upload" below.');
      }
    } finally {
      if (isActive) setStarting(false);
    }
  };

  const takePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) {
      toast.error('Camera is still loading, please wait a moment.');
      return;
    }
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setPhoto(dataUrl);
    stopCamera();
  };

  const handleFileFallback = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setPhoto(event.target.result);
      stopCamera();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const retakePhoto = () => {
    setPhoto(null);
    startCamera(true);
  };

  const confirmPhoto = () => {
    onCapture(photo);
    onClose();
  };

  return (
    <Modal title="Take Photo" onClose={onClose} size="max-w-2xl">
      <div className="flex flex-col gap-4 items-center">
        {!photo ? (
          cameraError ? (
            <div className="w-full rounded-xl border border-amber-200 bg-amber-50 p-6 flex flex-col items-center text-center gap-3">
              <AlertCircle className="w-10 h-10 text-amber-500" />
              <p className="text-sm text-amber-900 font-medium max-w-md">{cameraError}</p>
              <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-primary flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" /> Take Photo / Upload
                </button>
                <button
                  type="button"
                  onClick={() => startCamera(true)}
                  className="btn btn-secondary flex items-center gap-2"
                >
                  <RefreshCcw className="w-4 h-4" /> Retry Camera
                </button>
              </div>
            </div>
          ) : (
            <div className="relative rounded-lg overflow-hidden bg-black w-full aspect-video flex items-center justify-center">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-contain" />
              {starting && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-white text-sm">
                  Starting camera…
                </div>
              )}
            </div>
          )
        ) : (
          <div className="relative rounded-lg overflow-hidden bg-black w-full aspect-video flex items-center justify-center">
            <img src={photo} alt="Captured" className="w-full h-full object-contain" />
          </div>
        )}

        {/* Hidden canvas & native camera/file input */}
        <canvas ref={canvasRef} className="hidden" />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileFallback}
        />

        <div className="flex flex-wrap justify-center gap-3 mt-1">
          {!photo ? (
            !cameraError && (
              <>
                <button type="button" onClick={takePhoto} className="btn btn-primary flex items-center gap-2">
                  <Camera className="w-5 h-5" /> Capture
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn btn-secondary flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" /> Upload / Device Camera
                </button>
              </>
            )
          ) : (
            <>
              <button type="button" onClick={retakePhoto} className="btn btn-secondary flex items-center gap-2">
                <RefreshCcw className="w-4 h-4" /> Retake
              </button>
              <button type="button" onClick={confirmPhoto} className="btn btn-primary flex items-center gap-2">
                <Check className="w-4 h-4" /> Use Photo
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
