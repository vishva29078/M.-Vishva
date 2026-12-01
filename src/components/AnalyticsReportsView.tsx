import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Globe, RefreshCw, Target } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, type MissionBundle } from '../lib/api';
import {
  computeAgentPerformance,
  computeConfidenceHistogram,
  computeDamageDistribution,
  computeObjectDistribution,
} from '../lib/analytics';
import { exportMissionReportPdf } from '../lib/pdfExport';
import type { UserRole } from '../types/disastera';

interface AnalyticsReportsViewProps {
  bundle: MissionBundle;
  onRefreshMission: () => Promise<void>;
  operatorRole?: UserRole;
}

const PIE_COLORS = ['#EF4444', '#F97316', '#F59E0B', '#10B981', '#64748B'];

export const AnalyticsReportsView: React.FC<AnalyticsReportsViewProps> = React.memo(({
  bundle,
  onRefreshMission,
  operatorRole = 'Commander',
}) => {
  const { mission, detections, agentExecutions, reports, accuracy } = bundle;
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isViewer = operatorRole === 'Viewer';

  const objectDist = useMemo(() => computeObjectDistribution(detections), [detections]);
  const damageDist = useMemo(() => computeDamageDistribution(detections), [detections]);
  const nonZeroDamage = useMemo(() => damageDist.filter((d) => d.count > 0), [damageDist]);
  const confHist = useMemo(() => computeConfidenceHistogram(detections), [detections]);
  const agentPerf = useMemo(() => computeAgentPerformance(agentExecutions), [agentExecutions]);
  const latestReport = reports[0];

  const handleGenerateReport = async () => {
    setGenerating(true);
    setError(null);
    try {
      await api.generateReport(mission.id);
      await onRefreshMission();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate mission report');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header + Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white">Analytics &amp; Mission Reports</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {mission.name} · {detections.length} detections · {mission.affectedAreaSqKm.toFixed(2)} km²
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={generating || isViewer}
            title={isViewer ? 'Viewer role cannot regenerate server reports' : undefined}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white border border-slate-700 rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
            {generating ? 'Generating...' : 'Regenerate Report'}
          </button>

          <button
            type="button"
            onClick={() => exportMissionReportPdf(bundle)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>

          <a
            href={`/api/reports/${mission.id}/export/csv`}
            download={`${mission.id}-detections.csv`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-700 rounded-lg"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            Export CSV
          </a>

          <a
            href={`/api/reports/${mission.id}/export/geojson`}
            download={`${mission.id}-detections.geojson`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-100 border border-slate-700 rounded-lg"
          >
            <Globe className="w-3.5 h-3.5 text-sky-400" />
            Export GeoJSON
          </a>
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}

      {/* Georeferencing Accuracy Evaluation Module */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-amber-400" />
              Georeferencing Positional Accuracy Audit (Target: &le; 10.0m Mean Error)
            </h2>
            <p className="text-xs text-slate-400">
              {accuracy.evaluatedCount > 0
                ? `Measured against ${accuracy.evaluatedCount} ground-truth reference coordinate(s).`
                : 'No ground-truth reference coordinates supplied for this mission; target compliance cannot be claimed.'}
            </p>
          </div>
          {accuracy.meanPositionalErrorMeters !== null && (
            <div className="flex items-center gap-6 text-right font-mono tabular-nums">
              <div>
                <p className="text-[11px] text-slate-400">Mean Error</p>
                <p className="text-lg font-bold text-amber-300">{accuracy.meanPositionalErrorMeters} m</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">RMSE</p>
                <p className="text-lg font-bold text-white">{accuracy.rmseMeters} m</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Target (&le;10m)</p>
                <p className={`text-sm font-bold ${accuracy.targetAchieved ? 'text-emerald-400' : 'text-red-400'}`}>
                  {accuracy.targetAchieved ? 'ACHIEVED' : 'NOT MET'}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 4 Recharts Analytics Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Object Class Distribution</h3>
          <div className="h-60 flex items-center justify-center">
            {detections.length === 0 ? (
              <p className="text-xs text-slate-400">No detections recorded for this mission yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={objectDist}>
                  <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0B1222', border: '1px solid #334155', fontSize: '12px' }} />
                  <Bar dataKey="count" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Estimated Damage Breakdown</h3>
          <div className="h-60 flex items-center justify-center">
            {nonZeroDamage.length === 0 ? (
              <p className="text-xs text-slate-400">No damage assessments generated yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={nonZeroDamage}
                    dataKey="count"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {nonZeroDamage.map((entry, idx) => (
                      <Cell key={entry.category} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#0B1222', border: '1px solid #334155', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Detection Confidence Distribution</h3>
          <div className="h-60 flex items-center justify-center">
            {detections.length === 0 ? (
              <p className="text-xs text-slate-400">Run the AI Vision pipeline to populate confidence scores.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={confHist}>
                  <XAxis dataKey="bucket" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0B1222', border: '1px solid #334155', fontSize: '12px' }} />
                  <Area type="monotone" dataKey="count" stroke="#38BDF8" fill="#0284C7" fillOpacity={0.35} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Multi-Agent Processing Duration (ms)</h3>
          <div className="h-60 flex items-center justify-center">
            {agentPerf.length === 0 ? (
              <p className="text-xs text-slate-400">No multi-agent execution telemetry available yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={agentPerf}>
                  <XAxis dataKey="agentName" tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#0B1222', border: '1px solid #334155', fontSize: '12px' }} />
                  <Bar dataKey="durationMs" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Latest Report Preview */}
      {latestReport && (
        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-400" />
              {latestReport.title}
            </h2>
            <span className="text-xs font-mono text-slate-400">
              Generated {new Date(latestReport.generatedAt).toLocaleString()}
            </span>
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">{latestReport.executiveSummary}</p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-800 text-xs font-mono tabular-nums">
            <div>
              <span className="text-slate-400 block font-sans">Total Detections</span>
              <span className="text-base font-bold text-white">{latestReport.totalDetections}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-sans">Located</span>
              <span className="text-base font-bold text-emerald-400">{latestReport.locatedDetections}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-sans">Unlocated</span>
              <span className="text-base font-bold text-amber-300">{latestReport.unlocatedDetections}</span>
            </div>
            <div>
              <span className="text-slate-400 block font-sans">Affected Buildings</span>
              <span className="text-base font-bold text-orange-400">
                {latestReport.estimatedAffectedBuildings}
              </span>
            </div>
          </div>

          <p className="text-xs text-amber-200/80 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
            {latestReport.uncertaintyAndLimitations}
          </p>
        </div>
      )}
    </div>
  );
});
AnalyticsReportsView.displayName = 'AnalyticsReportsView';

