import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileImage, Play, UploadCloud } from 'lucide-react';
import { api } from '../lib/api';
import type { DataSourceType, Mission, UploadedFileRecord, UserRole } from '../types/disastera';
import type { AppView } from './TopNav';

interface UploadViewProps {
  mission: Mission;
  files: UploadedFileRecord[];
  onUploadComplete: () => Promise<void>;
  onNavigate: (view: AppView) => void;
  operatorRole?: UserRole;
}

export const UploadView: React.FC<UploadViewProps> = ({
  mission,
  files,
  onUploadComplete,
  onNavigate,
  operatorRole = 'Commander',
}) => {
  const isViewer = operatorRole === 'Viewer';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<DataSourceType>('uav_image');
  const [captureTimestamp, setCaptureTimestamp] = useState(
    new Date().toISOString().slice(0, 16)
  );
  const [uavLat, setUavLat] = useState('');
  const [uavLon, setUavLon] = useState('');
  const [uavAlt, setUavAlt] = useState('');
  const [yawDeg, setYawDeg] = useState('0');
  const [pitchDeg, setPitchDeg] = useState('-90');
  const [focalLengthMm, setFocalLengthMm] = useState('24');

  const [uploadPct, setUploadPct] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (file: File | null) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setSelectedFile(file);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (file && file.type.startsWith('image/')) {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!selectedFile) {
      setErrorMessage('Please select a file (JPG, PNG, TIFF, MP4, MOV, GeoJSON, or CSV).');
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('missionId', mission.id);
    formData.append('sourceType', sourceType);
    formData.append('captureTimestamp', new Date(captureTimestamp).toISOString());
    if (uavLat.trim()) formData.append('uavLat', uavLat.trim());
    if (uavLon.trim()) formData.append('uavLon', uavLon.trim());
    if (uavAlt.trim()) formData.append('uavAlt', uavAlt.trim());
    if (yawDeg.trim()) formData.append('yawDeg', yawDeg.trim());
    if (pitchDeg.trim()) formData.append('pitchDeg', pitchDeg.trim());
    if (focalLengthMm.trim()) formData.append('focalLengthMm', focalLengthMm.trim());

    setIsUploading(true);
    setUploadPct(0);
    try {
      const res = await api.uploadFileWithProgress(formData, setUploadPct);
      setStatusMessage(
        `Uploaded "${res.file.originalName}" (${res.file.metadataStatus === 'complete' ? 'GNSS metadata captured' : 'No GNSS coordinates supplied — detections will be marked unlocated'}).`
      );
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      await onUploadComplete();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleTriggerPipeline = async () => {
    setErrorMessage(null);
    setIsAnalyzing(true);
    try {
      await api.triggerAnalyze(mission.id);
      setStatusMessage('7-agent orchestrator started. Opening Multi-Agent Command Centre...');
      await onUploadComplete();
      onNavigate('agents');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to start analysis');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="lg:col-span-7 bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-5"
      >
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-amber-400" />
            Data Upload &amp; Ingestion
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Target Mission: <span className="text-slate-200 font-medium">{mission.name}</span> · Accepts JPG, JPEG, PNG, TIFF, MP4, MOV, GeoJSON, CSV (max 50 MB).
          </p>
        </div>

        {errorMessage && (
          <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2.5">
            {errorMessage}
          </div>
        )}

        {statusMessage && (
          <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2.5 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="upload-source-type" className="block text-xs font-medium text-slate-300">
              Data Source Type
            </label>
            <select
              id="upload-source-type"
              value={sourceType}
              onChange={(e) => setSourceType(e.target.value as DataSourceType)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            >
              <option value="uav_image">UAV / Drone Image</option>
              <option value="uav_video">UAV / Drone Video (MP4/MOV)</option>
              <option value="satellite_after">Satellite Post-Disaster Image</option>
              <option value="satellite_before">Satellite Pre-Disaster Baseline</option>
              <option value="geojson_dataset">GeoJSON Geographical Dataset</option>
              <option value="csv_dataset">CSV Telemetry / Ground Truth</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="upload-timestamp" className="block text-xs font-medium text-slate-300">
              Capture Date &amp; Time
            </label>
            <input
              id="upload-timestamp"
              type="datetime-local"
              value={captureTimestamp}
              onChange={(e) => setCaptureTimestamp(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* File Picker */}
        <div className="space-y-2">
          <label htmlFor="mission-file-input" className="block text-xs font-medium text-slate-300">
            Select Imagery or Geographical File
          </label>
          <input
            ref={fileInputRef}
            id="mission-file-input"
            type="file"
            accept=".jpg,.jpeg,.png,.tiff,.tif,.mp4,.mov,.geojson,.json,.csv"
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            className="block w-full text-xs text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-amber-300 hover:file:bg-slate-700 bg-slate-900 border border-slate-700 rounded-lg cursor-pointer"
          />
          {selectedFile && (
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              Selected: {selectedFile.name} · {(selectedFile.size / 1024).toFixed(1)} KB
            </div>
          )}
          {previewUrl && (
            <div className="mt-2 rounded-lg overflow-hidden border border-slate-800 bg-slate-950 max-h-56">
              <img src={previewUrl} alt="Selected upload preview" className="w-full h-52 object-contain" />
            </div>
          )}
        </div>

        {/* Optional UAV GNSS & Camera Metadata */}
        <div className="pt-2 border-t border-slate-800 space-y-3">
          <div>
            <p className="text-xs font-semibold text-slate-200">
              Optional UAV GNSS &amp; Camera Calibration Metadata
            </p>
            <p className="text-[11px] text-slate-400">
              Leave blank if unavailable—AIDRIX will never invent coordinates and will label detections unlocated.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="uav-lat" className="block text-[11px] text-slate-400 mb-1">
                UAV Latitude
              </label>
              <input
                id="uav-lat"
                type="number"
                step="any"
                placeholder="13.0382"
                value={uavLat}
                onChange={(e) => setUavLat(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="uav-lon" className="block text-[11px] text-slate-400 mb-1">
                UAV Longitude
              </label>
              <input
                id="uav-lon"
                type="number"
                step="any"
                placeholder="80.2335"
                value={uavLon}
                onChange={(e) => setUavLon(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="uav-alt" className="block text-[11px] text-slate-400 mb-1">
                Altitude (m AGL)
              </label>
              <input
                id="uav-alt"
                type="number"
                step="any"
                placeholder="68"
                value={uavAlt}
                onChange={(e) => setUavAlt(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="uav-yaw" className="block text-[11px] text-slate-400 mb-1">
                Heading / Yaw (°)
              </label>
              <input
                id="uav-yaw"
                type="number"
                step="any"
                value={yawDeg}
                onChange={(e) => setYawDeg(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="uav-pitch" className="block text-[11px] text-slate-400 mb-1">
                Gimbal Pitch (°)
              </label>
              <input
                id="uav-pitch"
                type="number"
                step="any"
                value={pitchDeg}
                onChange={(e) => setPitchDeg(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="uav-focal" className="block text-[11px] text-slate-400 mb-1">
                Focal Length (mm)
              </label>
              <input
                id="uav-focal"
                type="number"
                step="any"
                value={focalLengthMm}
                onChange={(e) => setFocalLengthMm(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-white"
              />
            </div>
          </div>
        </div>

        {isUploading && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-slate-300 font-mono tabular-nums">
              <span>Uploading to backend...</span>
              <span>{uploadPct}%</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${uploadPct}%` }} />
            </div>
          </div>
        )}

        {isViewer && (
          <p className="text-[11px] text-amber-300">
            Viewer mode is read-only. Switch to Analyst or Commander in Settings to upload files or run pipelines.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={isUploading || isViewer}
            className="px-4 py-2.5 text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            {isUploading ? 'Uploading...' : 'Upload & Validate File'}
          </button>

          <button
            type="button"
            onClick={handleTriggerPipeline}
            disabled={isAnalyzing || files.length === 0 || isViewer}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-50 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-amber-400" />
            {isAnalyzing ? 'Starting Pipeline...' : 'Run 7-Agent Analysis Pipeline'}
          </button>
        </div>
      </form>

      {/* Mission Ingested Files List */}
      <div className="lg:col-span-5 bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Ingested Mission Files ({files.length})</h2>
          <span className="text-xs text-slate-400 font-mono">{mission.status}</span>
        </div>

        {files.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-800 rounded-lg space-y-2">
            <FileImage className="w-6 h-6 text-slate-500 mx-auto" />
            <p className="text-xs text-slate-400">
              No files uploaded to this mission yet. Upload satellite, UAV, or GIS data to begin.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {files.map((f) => (
              <div key={f.id} className="p-3.5 rounded-lg bg-[#0B1222] border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-white truncate">{f.originalName}</span>
                  <span className="text-[11px] font-mono text-emerald-300 shrink-0">
                    {f.validationStatus}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                  <span>{f.sourceType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{(f.sizeBytes / 1024).toFixed(1)} KB</span>
                  <span aria-hidden="true">·</span>
                  <span>Georef: {f.metadataStatus}</span>
                  {f.isSimulated && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-400 font-semibold">SIMULATED</span>
                    </>
                  )}
                </div>
                <div className="text-[10px] font-mono text-slate-500 truncate">
                  SHA-256: {f.sha256}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
