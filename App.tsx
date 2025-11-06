
import React, { useState, useRef, useCallback, useEffect } from 'react';
import jsQR from 'jsqr';
import { detectMacAddresses } from './services/geminiService';
import { CameraIcon, UploadIcon, QrCodeIcon, ChipIcon, ArrowLeftIcon, SpinnerIcon } from './components/Icons';

type ViewMode = 'start' | 'camera' | 'processing' | 'result';

const App: React.FC = () => {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [qrCodeData, setQrCodeData] = useState<string | null>(null);
  const [macAddresses, setMacAddresses] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('start');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    try {
      // First, try to get the environment-facing camera
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setViewMode('camera');
    } catch (err) {
      console.warn("Failed to get environment camera, trying default.", err);
      // If that fails, try to get any camera
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setViewMode('camera');
      } catch (finalError) {
        console.error("Error accessing camera:", finalError);
        let message = "Could not access the camera. Please check permissions.";
        if (finalError instanceof DOMException) {
            if (finalError.name === "NotFoundError") {
                message = "No camera found on this device.";
            } else if (finalError.name === "NotAllowedError") {
                message = "Camera access denied. Please enable it in your browser settings.";
            }
        }
        setError(message);
        setViewMode('start');
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const processImage = useCallback(async (imageDataUrl: string) => {
    setViewMode('processing');
    setImageSrc(imageDataUrl);
    setError(null);
    setQrCodeData(null);
    setMacAddresses([]);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !ctx) {
      setError("Canvas not available for processing.");
      setViewMode('start');
      return;
    }

    const image = new Image();
    image.onload = async () => {
      canvas.width = image.width;
      canvas.height = image.height;
      ctx.drawImage(image, 0, 0, image.width, image.height);
      const imageData = ctx.getImageData(0, 0, image.width, image.height);
      
      // 1. Scan for QR Code
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (code) {
        setQrCodeData(code.data);
      }

      // 2. Scan for MAC Addresses using Gemini
      try {
        const base64Data = imageDataUrl.split(',')[1];
        const macs = await detectMacAddresses(base64Data);
        setMacAddresses(macs);
      } catch (geminiError) {
        console.error("Gemini API error:", geminiError);
        setError("AI could not detect MAC addresses. Please try a clearer image.");
      } finally {
        setViewMode('result');
      }
    };
    image.onerror = () => {
      setError("Failed to load image for processing.");
      setViewMode('start');
    };
    image.src = imageDataUrl;
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        processImage(result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg');
        stopCamera();
        processImage(dataUrl);
      }
    }
  };

  const handleReset = () => {
    stopCamera();
    setImageSrc(null);
    setQrCodeData(null);
    setMacAddresses([]);
    setError(null);
    setViewMode('start');
    if(fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };
  
  const renderStartView = () => (
    <div className="text-center">
      <h1 className="text-4xl md:text-5xl font-bold text-white mb-2">QR & MAC Scanner</h1>
      <p className="text-lg text-gray-400 mb-8">Use your camera or upload an image to detect QR codes and MAC addresses.</p>
      <div className="flex flex-col md:flex-row gap-4 justify-center">
        <button onClick={startCamera} className="flex items-center justify-center gap-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-6 rounded-lg transition-transform transform hover:scale-105 shadow-lg">
          <CameraIcon />
          Use Camera
        </button>
        <button onClick={() => fileInputRef.current?.click()} className="flex items-center justify-center gap-3 bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 px-6 rounded-lg transition-transform transform hover:scale-105 shadow-lg">
          <UploadIcon />
          Upload Image
        </button>
        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
      </div>
       {error && <p className="mt-6 text-red-400 bg-red-900/50 p-3 rounded-md">{error}</p>}
    </div>
  );

  const renderCameraView = () => (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center">
       <div className="relative w-full rounded-lg overflow-hidden border-4 border-gray-700 shadow-2xl">
        <video ref={videoRef} autoPlay playsInline className="w-full h-auto" />
        <div className="absolute inset-0 border-8 border-indigo-500/50 pointer-events-none" />
      </div>
      <div className="mt-6 flex gap-4">
        <button onClick={handleReset} className="flex items-center justify-center gap-2 bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 px-5 rounded-lg transition-transform transform hover:scale-105">
          <ArrowLeftIcon /> Back
        </button>
        <button onClick={handleCapture} className="flex items-center justify-center gap-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-6 rounded-lg transition-transform transform hover:scale-105 text-lg">
          <CameraIcon /> Capture
        </button>
      </div>
    </div>
  );

  const renderProcessingView = () => (
    <div className="text-center">
      <SpinnerIcon />
      <h2 className="text-2xl font-semibold text-white mt-4">Processing Image...</h2>
      <p className="text-gray-400">Scanning for QR code and using AI to find MAC addresses.</p>
    </div>
  );

  const renderResultView = () => (
    <div className="w-full max-w-4xl mx-auto flex flex-col lg:flex-row gap-8 items-start">
      <div className="w-full lg:w-1/2">
        <h2 className="text-2xl font-bold text-white mb-4">Scanned Image</h2>
        <img src={imageSrc || ''} alt="Scanned content" className="rounded-lg shadow-2xl border-2 border-gray-700" />
      </div>
      <div className="w-full lg:w-1/2">
        <h2 className="text-2xl font-bold text-white mb-4">Detection Results</h2>
        <div className="bg-gray-800 p-6 rounded-lg shadow-inner space-y-6">
          <div>
            <h3 className="flex items-center gap-3 text-lg font-semibold text-indigo-400 mb-2">
              <QrCodeIcon />
              QR Code Data
            </h3>
            {qrCodeData ? (
              <p className="text-white bg-gray-700 p-3 rounded-md break-words">{qrCodeData}</p>
            ) : (
              <p className="text-gray-400">No QR code detected.</p>
            )}
          </div>
          <div>
            <h3 className="flex items-center gap-3 text-lg font-semibold text-indigo-400 mb-2">
              <ChipIcon />
              MAC Addresses
            </h3>
            {macAddresses.length > 0 ? (
              <ul className="space-y-2">
                {macAddresses.map((mac, index) => (
                  <li key={index} className="text-white bg-gray-700 p-3 rounded-md font-mono">{mac}</li>
                ))}
              </ul>
            ) : (
              <p className="text-gray-400">No MAC addresses found by AI.</p>
            )}
          </div>
        </div>
        {error && <p className="mt-4 text-red-400 bg-red-900/50 p-3 rounded-md">{error}</p>}
        <button onClick={handleReset} className="mt-8 w-full bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-6 rounded-lg transition-transform transform hover:scale-105">
          Scan Another
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-6xl mx-auto">
        {viewMode === 'start' && renderStartView()}
        {viewMode === 'camera' && renderCameraView()}
        {viewMode === 'processing' && renderProcessingView()}
        {viewMode === 'result' && renderResultView()}
      </div>
      <canvas ref={canvasRef} className="hidden"></canvas>
    </div>
  );
};

export default App;
