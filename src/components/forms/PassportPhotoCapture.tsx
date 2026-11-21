import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, RotateCw, Crop, Check, Trash2, RefreshCw, AlertCircle } from 'lucide-react';

interface PassportPhotoCaptureProps {
  value?: string; // Data URL or Image URL
  onChange: (dataUrl: string) => void;
  maxFileSizeMb?: number;
}

export const PassportPhotoCapture: React.FC<PassportPhotoCaptureProps> = ({
  value,
  onChange,
  maxFileSizeMb = 5
}) => {
  const [mode, setMode] = useState<'idle' | 'camera' | 'preview'>('idle');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [rotationAngle, setRotationAngle] = useState<number>(0);
  const [capturedImage, setCapturedImage] = useState<string>(value || '');
  const [error, setError] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const startCamera = async () => {
    setError('');
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      setStream(mediaStream);
      setMode('camera');
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err: any) {
      console.error('Camera access error:', err);
      setError('Unable to access camera. Please allow camera permissions or upload photo from gallery.');
    }
  };

  const stopCameraStream = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const captureFromCamera = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    // Square crop for passport format
    const size = Math.min(video.videoWidth, video.videoHeight) || 400;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      const startX = (video.videoWidth - size) / 2;
      const startY = (video.videoHeight - size) / 2;
      ctx.drawImage(video, startX, startY, size, size, 0, 0, size, size);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setCapturedImage(dataUrl);
      setRotationAngle(0);
      stopCameraStream();
      setMode('preview');
      onChange(dataUrl);
    }
  };

  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > maxFileSizeMb * 1024 * 1024) {
      setError(`File size exceeds maximum allowed limit of ${maxFileSizeMb}MB.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setCapturedImage(dataUrl);
        setRotationAngle(0);
        setMode('preview');
        onChange(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRotate = () => {
    const newAngle = (rotationAngle + 90) % 360;
    setRotationAngle(newAngle);

    const img = new Image();
    img.src = capturedImage;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      if (newAngle === 90 || newAngle === 270) {
        canvas.width = img.height;
        canvas.height = img.width;
      } else {
        canvas.width = img.width;
        canvas.height = img.height;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((newAngle * Math.PI) / 180);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        const rotatedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setCapturedImage(rotatedDataUrl);
        onChange(rotatedDataUrl);
      }
    };
  };

  const handleClear = () => {
    stopCameraStream();
    setCapturedImage('');
    setRotationAngle(0);
    setMode('idle');
    onChange('');
  };

  return (
    <div className="space-y-3">
      {error && (
        <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium border border-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleGalleryUpload}
        className="hidden"
      />

      {/* Hidden Canvas for processing */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Mode 1: Camera Active Stream */}
      {mode === 'camera' && (
        <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-700 max-w-sm mx-auto shadow-lg">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-64 object-cover"
          />
          
          {/* Oval Passport Face Guide Overlay */}
          <div className="absolute inset-0 border-2 border-dashed border-white/50 rounded-full my-6 mx-12 pointer-events-none flex items-center justify-center">
            <span className="text-[10px] font-bold text-white/80 bg-black/40 px-2 py-0.5 rounded-full backdrop-blur-sm">
              Align Face Inside Oval
            </span>
          </div>

          <div className="p-3 bg-slate-950/90 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                setMode('idle');
              }}
              className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={captureFromCamera}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md flex items-center gap-1.5"
            >
              <Camera className="w-4 h-4" /> Snap Photo
            </button>
          </div>
        </div>
      )}

      {/* Mode 2: Preview & Crop/Rotate Tools */}
      {(mode === 'preview' || capturedImage) && (
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 max-w-sm mx-auto space-y-3">
          <div className="relative w-40 h-48 mx-auto rounded-xl overflow-hidden shadow-md border-2 border-purple-500 bg-slate-200 dark:bg-slate-900">
            <img
              src={capturedImage}
              alt="Passport Preview"
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/60 text-white text-[9px] font-mono font-bold">
              35mm x 45mm
            </span>
          </div>

          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleRotate}
              className="p-2 rounded-xl bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-600 hover:bg-slate-100 flex items-center gap-1 shadow-sm"
              title="Rotate 90 degrees"
            >
              <RotateCw className="w-3.5 h-3.5" /> Rotate
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-xl bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-600 hover:bg-slate-100 flex items-center gap-1 shadow-sm"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Change
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="p-2 rounded-xl bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400 text-xs font-semibold border border-red-200 dark:border-red-800 hover:bg-red-100 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
          </div>
        </div>
      )}

      {/* Mode 3: Idle Choice */}
      {mode === 'idle' && !capturedImage && (
        <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
          <button
            type="button"
            onClick={startCamera}
            className="p-4 rounded-2xl border-2 border-dashed border-purple-300 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-950/20 hover:bg-purple-100/70 text-purple-900 dark:text-purple-300 transition-all flex flex-col items-center justify-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-purple-600 text-white shadow-md group-hover:scale-105 transition-transform">
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold">Use Camera</span>
            <span className="text-[10px] text-slate-500">Snap live photo</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-4 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 text-slate-800 dark:text-slate-200 transition-all flex flex-col items-center justify-center gap-2 group"
          >
            <div className="p-2.5 rounded-xl bg-slate-800 text-white shadow-md group-hover:scale-105 transition-transform">
              <Upload className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold">Upload Gallery</span>
            <span className="text-[10px] text-slate-500">Select file / photo</span>
          </button>
        </div>
      )}
    </div>
  );
};
