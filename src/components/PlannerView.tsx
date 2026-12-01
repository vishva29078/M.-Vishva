import React, { useState } from 'react';
import { Check, Hospital, Route, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api';
import { haversineDistanceMeters } from '../lib/georeferencing';
import type {
  EmergencyRecommendation,
  GeospatialRecord,
  Mission,
  UserRole,
  VerificationStatus,
} from '../types/disastera';

interface PlannerViewProps {
  mission: Mission;
  recommendations: EmergencyRecommendation[];
  geospatialRecords: GeospatialRecord[];
  onRefreshMission: () => Promise<void>;
  operatorRole?: UserRole;
}

export const PlannerView: React.FC<PlannerViewProps> = ({
  mission,
  recommendations,
  geospatialRecords,
  onRefreshMission,
  operatorRole = 'Commander',
}) => {
  const canVerify = operatorRole === 'Commander';
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hospitals = geospatialRecords.filter((g) => g.recordType === 'hospital');
  const shelters = geospatialRecords.filter((g) => g.recordType === 'shelter');
  const roads = geospatialRecords.filter((g) => g.recordType === 'road_segment');

  const handleVerify = async (recId: string, status: VerificationStatus) => {
    setError(null);
    setUpdatingId(recId);
    try {
      await api.verifyRecommendation(recId, status);
      await onRefreshMission();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update verification status');
    } finally {
      setUpdatingId(null);
    }
  };

  const formatDist = (lat: number, lon: number) => {
    if (mission.centerLat === null || mission.centerLon === null) return '—';
    const m = haversineDistanceMeters(mission.centerLat, mission.centerLon, lat, lon);
    return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            Emergency Response Planner (Human-Supervised)
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {mission.name} · Explainable assessment sequencing under mandatory human commander verification
          </p>
        </div>
        {mission.isSimulated && (
          <span className="text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded">
            SIMULATED DEMONSTRATION PLAN
          </span>
        )}
      </div>

      {/* Human Oversight Banner */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-slate-300">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <span>
          <strong className="text-white">Human Command Authority:</strong> AIDRIX (AI-DRIVEN DISASTER INTELLIGENCE) provides evidence-backed
          prioritization only. The platform never automatically dispatches rescue teams or certifies shelter
          capacity without trusted ground verification.
          {mission.category === 'Cyclone' && (
            <> Official evacuation orders and storm-surge advisories remain strictly under IMD/NDMA civil authority.</>
          )}
          {mission.category === 'Earthquake' && (
            <> USAR entry and structural safety tagging require certified engineering verification and live aftershock monitoring.</>
          )}
        </span>
      </div>

      {error && (
        <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Prioritized Explainable Recommendations */}
        <div className="lg:col-span-8 space-y-4">
          <h2 className="text-sm font-semibold text-white">
            Prioritized Assessment Sequence ({recommendations.length})
          </h2>

          {recommendations.length === 0 ? (
            <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400">
              No recommendations generated for this mission yet. Run the 7-agent orchestrator first.
            </div>
          ) : (
            recommendations.map((rec, idx) => (
              <div
                key={rec.id}
                className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono text-amber-400">Priority #{idx + 1}</span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span
                        className={`font-semibold ${
                          rec.priority === 'Critical'
                            ? 'text-red-400'
                            : rec.priority === 'High'
                              ? 'text-orange-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {rec.priority}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        Conf {(rec.confidenceLevel * 100).toFixed(0)}%
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-white">{rec.identifiedProblem}</h3>
                  </div>

                  <span
                    className={`text-xs font-semibold px-2.5 py-1 rounded ${
                      rec.humanVerificationStatus === 'approved'
                        ? 'text-emerald-300 bg-emerald-500/15'
                        : rec.humanVerificationStatus === 'escalated'
                          ? 'text-red-300 bg-red-500/15'
                          : rec.humanVerificationStatus === 'dismissed'
                            ? 'text-slate-400 bg-slate-800'
                            : 'text-amber-300 bg-amber-500/15'
                    }`}
                  >
                    {rec.humanVerificationStatus.replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800/80 space-y-1">
                    <p className="text-slate-400 font-medium">Supporting Evidence</p>
                    <p className="text-slate-200 leading-relaxed">{rec.supportingEvidence}</p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#0B1222] border border-slate-800/80 space-y-1">
                    <p className="text-slate-400 font-medium">Suggested Response &amp; Route</p>
                    <p className="text-slate-200 leading-relaxed">{rec.suggestedResponse}</p>
                    {rec.alternateRoute && (
                      <p className="text-sky-300 pt-1">Route: {rec.alternateRoute}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
                  <div>
                    <span className="text-slate-400">Location:</span> {rec.locationName}
                  </div>
                  <div>
                    <span className="text-slate-400">Resources:</span> {rec.requiredResources.join(' · ')}
                  </div>
                </div>

                <p className="text-[11px] text-amber-200/80">
                  Uncertainty &amp; Limitations: {rec.uncertaintyNotes}
                </p>

                <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-400">
                    {rec.verifiedBy
                      ? `Verified by ${rec.verifiedBy} at ${new Date(rec.verifiedAt!).toLocaleTimeString()}`
                      : 'Awaiting human commander verification'}
                  </span>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={updatingId === rec.id || !canVerify}
                      title={!canVerify ? 'Commander role required to approve assessments' : undefined}
                      onClick={() => handleVerify(rec.id, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-45 border border-emerald-500/40 rounded-md cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve Assessment
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === rec.id || !canVerify}
                      title={!canVerify ? 'Commander role required to escalate assessments' : undefined}
                      onClick={() => handleVerify(rec.id, 'escalated')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 disabled:opacity-45 border border-amber-500/40 rounded-md cursor-pointer"
                    >
                      Escalate
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === rec.id || !canVerify}
                      title={!canVerify ? 'Commander role required to dismiss assessments' : undefined}
                      onClick={() => handleVerify(rec.id, 'dismissed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-45 border border-slate-700 rounded-md cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Right: Nearby Hospitals, Shelters & Road Accessibility */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Hospital className="w-4 h-4 text-emerald-400" />
              Nearby Hospitals &amp; Shelters
            </h2>
            {hospitals.length + shelters.length === 0 ? (
              <p className="text-xs text-slate-400">
                No trusted hospital or shelter dataset linked to this mission region.
              </p>
            ) : (
              <div className="space-y-2.5">
                {[...hospitals, ...shelters].map((fac) => (
                  <div key={fac.id} className="p-3 rounded-lg bg-[#0B1222] border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{fac.name}</span>
                      <span className="font-mono tabular-nums text-amber-300 shrink-0">
                        {formatDist(fac.latitude, fac.longitude)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {fac.recordType} · Access: {fac.accessibilityStatus.replace('_', ' ')}
                    </p>
                    {fac.capacityInfo && (
                      <p className="text-[11px] text-slate-300">{fac.capacityInfo}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Route className="w-4 h-4 text-sky-400" />
              Road Network Accessibility
            </h2>
            {roads.length === 0 ? (
              <p className="text-xs text-slate-400">No road accessibility segments recorded.</p>
            ) : (
              <div className="space-y-2.5">
                {roads.map((rd) => (
                  <div key={rd.id} className="p-3 rounded-lg bg-[#0B1222] border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{rd.name}</span>
                      <span
                        className={`text-[11px] font-semibold ${
                          rd.accessibilityStatus === 'accessible' ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {rd.accessibilityStatus.replace('_', ' ')}
                      </span>
                    </div>
                    {rd.capacityInfo && <p className="text-[11px] text-slate-400">{rd.capacityInfo}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
