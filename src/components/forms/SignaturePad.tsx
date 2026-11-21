import React, { useRef, useState, useEffect } from 'react';
import { Eraser, Check, Undo, PenTool, Download, Eye, RefreshCw, FileCode, CheckCircle2 } from 'lucide-react';

interface SignaturePadProps {
  value?: string;
  onChange: (dataUrl: string) => void;
  required?: boolean;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  value,
  onChange,
  required
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [hasSigned, setHasSigned] = useState<boolean>(!!value);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(!!value);
  const [penColor, setPenColor] = useState<string>('#1e1b4b'); // Default dark ink
  const [penWidth, setPenWidth] = useState<number>(2.5);
  const [history, setHistory] = useState<string[]>([]); // Data URL snapshots for Undo

  // Load existing signature image if provided
  useEffect(() => {
    if (value && canvasRef.current) {
      const img = new Image();
      img.src = value;
      img.onload = () => {
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            setHasSigned(true);
            setIsPreviewMode(true);
          }
        }
      };
    }
  }, [value]);

  // Save current canvas snapshot to history stack
  const saveSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    setHistory((prev) => [...prev, dataUrl]);
  };

  const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (isPreviewMode) return;
    setIsDrawing(true);
    saveSnapshot(); // Push pre-stroke state

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoordinates(e);

    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || isPreviewMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoordinates(e);

    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSigned(true);
  };

  const stopDrawing = () => {
    if (isDrawing && canvasRef.current) {
      setIsDrawing(false);
      const dataUrl = canvasRef.current.toDataURL('image/png');
      onChange(dataUrl);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const lastState = history[history.length - 1];
    setHistory((prev) => prev.slice(0, prev.length - 1));

    const img = new Image();
    img.src = lastState;
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (history.length === 1) {
        setHasSigned(false);
        onChange('');
      } else {
        onChange(canvas.toDataURL('image/png'));
      }
    };
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      setHasSigned(false);
      setIsPreviewMode(false);
      setHistory([]);
      onChange('');
    }
  };

  const redrawSignature = () => {
    setIsPreviewMode(false);
  };

  const savePng = () => {
    if (!canvasRef.current || !hasSigned) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    onChange(dataUrl);
    setIsPreviewMode(true);

    // Download PNG file
    const link = document.createElement('a');
    link.download = `signature_${Date.now()}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const saveSvg = () => {
    if (!canvasRef.current || !hasSigned) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    onChange(dataUrl);
    setIsPreviewMode(true);

    // Download basic SVG wrapping signature
    const svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="450" height="160" viewBox="0 0 450 160">
      <image href="${dataUrl}" x="0" y="0" width="450" height="160" />
    </svg>`;
    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `signature_${Date.now()}.svg`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-2.5">
      <div className="relative rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-inner overflow-hidden">
        
        {/* Canvas Element */}
        <canvas
          ref={canvasRef}
          width={450}
          height={160}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          className={`w-full h-40 touch-none block ${
            isPreviewMode ? 'cursor-default bg-slate-50/50 dark:bg-slate-900/50' : 'cursor-crosshair'
          }`}
        />

        {/* Signature Line Overlay */}
        <div className="absolute bottom-6 left-6 right-6 border-b border-dashed border-slate-300 dark:border-slate-700 pointer-events-none flex items-center justify-between">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-white dark:bg-slate-900 px-1">
            {isPreviewMode ? 'Saved Digital Signature' : 'Sign Above (Mouse or Touch)'}
          </span>
          <PenTool className="w-3.5 h-3.5 text-slate-300" />
        </div>

        {/* Ink & Width Controls (when in drawing mode) */}
        {!isPreviewMode && (
          <div className="absolute top-2 right-2 flex items-center gap-2 bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-sm p-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            {/* Color Swatches */}
            <div className="flex items-center gap-1">
              {['#1e1b4b', '#000000', '#1e3a8a', '#831843'].map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setPenColor(col)}
                  className={`w-4 h-4 rounded-full border transition-transform ${
                    penColor === col ? 'scale-125 ring-2 ring-purple-500' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: col }}
                  title={`Pen color: ${col}`}
                />
              ))}
            </div>

            <div className="w-px h-4 bg-slate-300 dark:bg-slate-700" />

            {/* Thickness selector */}
            <div className="flex items-center gap-1">
              {[2, 3.5, 5].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPenWidth(w)}
                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded ${
                    penWidth === w ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {w === 2 ? 'Thin' : w === 3.5 ? 'Mid' : 'Thick'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Saved Badge */}
        {isPreviewMode && (
          <div className="absolute top-2 right-2 bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-sm">
            <CheckCircle2 className="w-3.5 h-3.5" /> Signature Locked
          </div>
        )}
      </div>

      {/* Control Buttons Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        
        {/* Status Indicator */}
        <div className="flex items-center gap-1.5">
          {hasSigned ? (
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
              <Check className="w-3.5 h-3.5" /> Signature Captured
            </span>
          ) : (
            <span className="italic text-slate-400">
              {required ? '⚠️ Required: Please draw your signature' : 'Use finger or mouse to draw signature'}
            </span>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          
          {/* Undo */}
          {!isPreviewMode && (
            <button
              type="button"
              disabled={history.length === 0}
              onClick={handleUndo}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 font-semibold flex items-center gap-1 transition-colors disabled:opacity-40"
              title="Undo last stroke"
            >
              <Undo className="w-3.5 h-3.5" /> Undo
            </button>
          )}

          {/* Clear */}
          <button
            type="button"
            onClick={clearCanvas}
            className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-red-600 font-semibold flex items-center gap-1 transition-colors"
            title="Erase signature"
          >
            <Eraser className="w-3.5 h-3.5" /> Clear
          </button>

          {/* Redraw Mode toggle */}
          {isPreviewMode ? (
            <button
              type="button"
              onClick={redrawSignature}
              className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 font-semibold flex items-center gap-1 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Redraw
            </button>
          ) : (
            hasSigned && (
              <button
                type="button"
                onClick={() => setIsPreviewMode(true)}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 font-semibold flex items-center gap-1 transition-colors"
              >
                <Eye className="w-3.5 h-3.5" /> Preview
              </button>
            )
          )}

          {/* Download PNG */}
          {hasSigned && (
            <button
              type="button"
              onClick={savePng}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 transition-all shadow-sm"
              title="Save & Download PNG"
            >
              <Download className="w-3.5 h-3.5" /> Save PNG
            </button>
          )}

          {/* Download SVG */}
          {hasSigned && (
            <button
              type="button"
              onClick={saveSvg}
              className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 font-medium text-[11px] flex items-center gap-1 transition-colors"
              title="Download SVG vector file"
            >
              <FileCode className="w-3 h-3" /> SVG
            </button>
          )}

        </div>

      </div>
    </div>
  );
};
