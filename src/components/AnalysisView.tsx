import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Eye, Film, Layers, ScanSearch, SplitSquareHorizontal } from 'lucide-react';
import type {
  DetectionRecord,
  Mission,
  ObjectClass,
  UploadedFileRecord,
} from '../types/disastera';

interface AnalysisViewProps {
  mission: Mission;
  files: UploadedFileRecord[];
  detections: DetectionRecord[];
}

const BOX_COLORS: Record<ObjectClass, string> = {
  person: '#F59E0B',
  vehicle: '#38BDF8',
  building: '#F97316',
  road: '#EF4444',
  flood_region: '#0EA5E9',
};

export const AnalysisView: React.FC<AnalysisViewProps> = React.memo(({ mission, files, detections }) => {
  const imageFiles = useMemo(
    () =>
      files.filter((f) =>
        ['satellite_after', 'satellite_before', 'uav_image', 'uav_video'].includes(f.sourceType)
      ),
    [files]
  );

  const defaultFileId = useMemo(
    () => imageFiles.find((f) => f.sourceType === 'uav_image')?.id ?? imageFiles[0]?.id ?? '',
    [imageFiles]
  );

  const [selectedFileId, setSelectedFileId] = useState<string>(defaultFileId);
  const [showOverlay, setShowOverlay] = useState(true);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSplitPct, setCompareSplitPct] = useState(50);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setSelectedFileId(defaultFileId);
    setFrameIndex(0);
    setSelectedDetectionId(null);
    setCompareMode(false);
  }, [mission.id, defaultFileId]);

  const activeFile =
    imageFiles.find((f) => f.id === selectedFileId) ?? imageFiles[0] ?? null;

  const beforeFile = files.find((f) => f.sourceType === 'satellite_before') ?? null;
  const afterFile = files.find((f) => f.sourceType === 'satellite_after') ?? null;

  const fileDetections = useMemo(
    () =>
      detections.filter(
        (d) =>
          (!activeFile || d.fileId === activeFile.id) &&
          (activeFile?.sourceType !== 'uav_video' || d.frameIndex === frameIndex)
      ),
    [detections, activeFile, frameIndex]
  );

  const videoFramesSummary = useMemo(() => {
    if (!activeFile || activeFile.sourceType !== 'uav_video') return [];
    const videoDets = detections.filter((d) => d.fileId === activeFile.id);
    const frameMap = new Map<number, number>();
    for (const d of videoDets) {
      frameMap.set(d.frameIndex, (frameMap.get(d.frameIndex) ?? 0) + 1);
    }
    return Array.from(frameMap.entries()).sort((a, b) => a[0] - b[0]);
  }, [activeFile, detections]);

  const handleJumpToFrame = (targetFrame: number) => {
    setFrameIndex(targetFrame);
    setSelectedDetectionId(null);
    if (videoRef.current && Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0) {
      const totalFrames = Math.max(1, (activeFile?.frameCount ?? 10) - 1);
      videoRef.current.currentTime = (targetFrame / totalFrames) * videoRef.current.duration;
    } else if (videoRef.current) {
      videoRef.current.currentTime = targetFrame * 0.5;
    }
  };

  const selectedDetection =
    fileDetections.find((d) => d.id === selectedDetectionId) ?? fileDetections[0] ?? null;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Header & Safeguard Notice */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ScanSearch className="w-5 h-5 text-amber-400" />
            AI Image &amp; Video Analysis Workspace
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {mission.name} · Mode: {mission.analysisMode} · {detections.length} total detection(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOverlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              showOverlay
                ? 'bg-amber-400 text-slate-950 border-amber-400 font-semibold'
                : 'bg-slate-900 text-slate-200 border-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {showOverlay ? 'Bounding Boxes: ON' : 'Original Preview'}
          </button>

          {beforeFile && afterFile && (
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                compareMode
                  ? 'bg-sky-400 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-slate-900 text-slate-200 border-slate-700'
              }`}
            >
              <SplitSquareHorizontal className="w-3.5 h-3.5" />
              {compareMode ? 'Exit Before/After' : 'Before / After Compare'}
            </button>
          )}
        </div>
      </div>

      {/* Explicit Ethical & Safety Disclaimer */}
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-amber-200">
        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Decision-Support Safeguard:</span> Automated object detections and
          damage categories are preliminary AI visual estimates only. Never interpret a bounding box as proof of a
          person needing rescue or as a verified structural safety assessment.
          {mission.category === 'Cyclone' && (
            <span className="ml-1.5 text-sky-200">
              Cyclone paths and landfall forecasts rely strictly on official meteorological agencies (IMD/WMO/GDACS).
            </span>
          )}
          {mission.category === 'Earthquake' && (
            <span className="ml-1.5 text-orange-200">
              Preliminary seismic damage assessment requires licensed structural inspection before entry.
            </span>
          )}
          {mission.isSimulated && (
            <span className="ml-2 font-semibold text-amber-300">[SIMULATED DEMONSTRATION MODE]</span>
          )}
        </div>
      </div>

      {/* Asset Selector Tabs */}
      {imageFiles.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {imageFiles.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setSelectedFileId(f.id);
                setFrameIndex(0);
                setCompareMode(false);
                setSelectedDetectionId(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                activeFile?.id === f.id && !compareMode
                  ? 'bg-slate-800 text-amber-300 border-amber-400/60'
                  : 'bg-[#0F172A] text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {f.originalName} ({f.sourceType.replace('_', ' ')})
            </button>
          ))}
        </div>
      )}

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Visual Viewport */}
        <div className="lg:col-span-8 bg-[#0F172A] border border-slate-800 rounded-xl p-4 space-y-3">
          {compareMode && beforeFile && afterFile ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Pre-Event: {beforeFile.originalName}</span>
                <span>Post-Event: {afterFile.originalName}</span>
              </div>
              <div className="relative w-full aspect-[4/3] rounded-lg overflow-hidden border border-slate-800 bg-slate-950 select-none">
                <img
                  src={afterFile.fileUrl}
                  alt="Post-disaster satellite imagery"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - compareSplitPct}% 0 0)` }}
                >
                  <img
                    src={beforeFile.fileUrl}
                    alt="Pre-disaster baseline satellite imagery"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400"
                  style={{ left: `${compareSplitPct}%` }}
                />
              </div>
              <div className="flex items-center gap-3">
                <label htmlFor="compare-slider" className="text-xs text-slate-400 shrink-0">
                  Comparison Split ({compareSplitPct}%)
                </label>
                <input
                  id="compare-slider"
                  type="range"
                  min={5}
                  max={95}
                  value={compareSplitPct}
                  onChange={(e) => setCompareSplitPct(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          ) : activeFile ? (
            <div className="space-y-3">
              {activeFile.sourceType === 'uav_video' ? (
                <div className="space-y-3">
                  <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
                    <video
                      ref={videoRef}
                      src={activeFile.fileUrl}
                      controls
                      preload="metadata"
                      className="w-full max-h-[480px]"
                    />
                    {showOverlay && fileDetections.length > 0 && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-[calc(100%-44px)] pointer-events-none"
                      >
                        {fileDetections.map((det) => {
                          const color = BOX_COLORS[det.objectClass] ?? '#F59E0B';
                          const isSelected = selectedDetection?.id === det.id;
                          return (
                            <g
                              key={det.id}
                              onClick={() => setSelectedDetectionId(det.id)}
                              className="pointer-events-auto cursor-pointer"
                            >
                              <rect
                                x={det.bbox.x * 100}
                                y={det.bbox.y * 100}
                                width={det.bbox.w * 100}
                                height={det.bbox.h * 100}
                                fill={isSelected ? `${color}30` : 'transparent'}
                                stroke={color}
                                strokeWidth={isSelected ? 0.65 : 0.4}
                              />
                            </g>
                          );
                        })}
                      </svg>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-300">
                    <label htmlFor="frame-scrubber" className="shrink-0 font-mono">
                      Frame #{frameIndex}
                    </label>
                    <input
                      id="frame-scrubber"
                      type="range"
                      min={0}
                      max={Math.max(0, (activeFile.frameCount ?? 1) - 1)}
                      value={frameIndex}
                      onChange={(e) => handleJumpToFrame(Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </div>
                  {videoFramesSummary.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Film className="w-3.5 h-3.5 text-amber-400" />
                        Keyframes:
                      </span>
                      {videoFramesSummary.map(([fNum, count]) => (
                        <button
                          key={fNum}
                          type="button"
                          onClick={() => handleJumpToFrame(fNum)}
                          className={`px-2.5 py-1 rounded border text-[11px] font-mono cursor-pointer ${
                            frameIndex === fNum
                              ? 'bg-amber-400 text-slate-950 border-amber-400 font-semibold'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          Frame #{fNum} ({count})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative w-full aspect-[4/3] rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
                  <img
                    src={activeFile.fileUrl}
                    alt={`Aerial analysis source: ${activeFile.originalName}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                  {showOverlay && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full"
                    >
                      {[...fileDetections]
                        .sort((a, b) => b.bbox.w * b.bbox.h - a.bbox.w * a.bbox.h)
                        .map((det) => {
                          const color = BOX_COLORS[det.objectClass] ?? '#F59E0B';
                          const isSelected = selectedDetection?.id === det.id;
                          const tagText = `${det.objectClass} ${(det.confidence * 100).toFixed(0)}%`;
                          const tagWidth = Math.max(12, tagText.length * 1.15 + 1.8);
                          const alignRight = det.objectClass === 'building';
                          const tagX = alignRight
                            ? Math.max(0, (det.bbox.x + det.bbox.w) * 100 - tagWidth)
                            : det.bbox.x * 100;
                          const labelY = Math.max(0, det.bbox.y * 100 - 3.3);
                          return (
                            <g
                              key={det.id}
                              onClick={() => setSelectedDetectionId(det.id)}
                              className="cursor-pointer"
                            >
                              <rect
                                x={det.bbox.x * 100}
                                y={det.bbox.y * 100}
                                width={det.bbox.w * 100}
                                height={det.bbox.h * 100}
                                fill={isSelected ? `${color}30` : 'transparent'}
                                stroke={color}
                                strokeWidth={isSelected ? 0.65 : 0.4}
                              />
                              <rect
                                x={tagX}
                                y={labelY}
                                width={tagWidth}
                                height={3.3}
                                fill={color}
                              />
                              <text
                                x={tagX + 0.8}
                                y={labelY + 2.35}
                                fontSize="2.0"
                                fontWeight="700"
                                fill="#080D1A"
                              >
                                {tagText}
                              </text>
                            </g>
                          );
                        })}
                    </svg>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  File: {activeFile.originalName} · Metadata: {activeFile.metadataStatus}
                </span>
                <span className="font-mono tabular-nums">
                  {fileDetections.length} detection(s) in frame
                </span>
              </div>
            </div>
          ) : (
            <div className="py-20 text-center text-xs text-slate-400">
              No imagery assets uploaded for this mission yet. Go to Data Upload to ingest satellite or UAV imagery.
            </div>
          )}
        </div>

        {/* Right: Detection List & Detailed Inspector */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-400" />
              Detection Inspector
            </h2>

            {selectedDetection ? (
              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-amber-300">{selectedDetection.label}</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {(selectedDetection.confidence * 100).toFixed(0)}% conf
                    </span>
                  </div>
                  <p className="text-slate-300">
                    Class: <span className="font-medium text-white">{selectedDetection.objectClass}</span>
                  </p>
                  <p className="text-slate-300">
                    Damage Estimate:{' '}
                    <span className="font-semibold text-orange-300">
                      {selectedDetection.damageCategory}
                    </span>{' '}
                    <span className="font-mono text-slate-400">
                      ({(selectedDetection.damageConfidence * 100).toFixed(0)}%)
                    </span>
                  </p>
                  <p className="text-slate-300 font-mono tabular-nums">
                    Coordinates:{' '}
                    {selectedDetection.latitude !== null && selectedDetection.longitude !== null
                      ? `${selectedDetection.latitude.toFixed(5)}, ${selectedDetection.longitude.toFixed(5)}`
                      : 'Unlocated (missing GNSS/GeoTransform)'}
                  </p>
                  {selectedDetection.estimatedPositionalErrorMeters !== null && (
                    <p className="text-slate-400 font-mono tabular-nums">
                      Est. Positional Error: ±{selectedDetection.estimatedPositionalErrorMeters}m
                    </p>
                  )}
                  <p className="text-slate-400 leading-relaxed pt-1">{selectedDetection.evidenceNote}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Select a bounding box or list item to inspect details.</p>
            )}
          </div>

          <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-4 space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">
              All Frame Detections ({fileDetections.length})
            </h3>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-800">
              {fileDetections.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No detections found for this asset or frame.
                </p>
              ) : (
                fileDetections.map((det) => (
                  <button
                    key={det.id}
                    type="button"
                    onClick={() => setSelectedDetectionId(det.id)}
                    className={`w-full text-left py-2.5 px-2 rounded transition-colors cursor-pointer ${
                      selectedDetection?.id === det.id ? 'bg-slate-800/80' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white truncate">{det.label}</span>
                      <span className="font-mono tabular-nums text-amber-300 shrink-0 ml-2">
                        {(det.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 flex items-center justify-between">
                      <span>{det.damageCategory}</span>
                      <span className="font-mono">
                        {det.georeferencingStatus === 'unlocated' ? 'unlocated' : 'located'}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
AnalysisView.displayName = 'AnalysisView';

