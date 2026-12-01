import React, { useState } from 'react';
import { FolderKanban, Play, Plus } from 'lucide-react';
import type { DisasterCategory, Mission, PriorityLevel, UserRole } from '../types/disastera';
import type { AppView } from './TopNav';

interface MissionsViewProps {
  missions: Mission[];
  activeMissionId: string;
  onSelectMission: (id: string) => void;
  onCreateMission: (payload: {
    name: string;
    description: string;
    locationName: string;
    category: DisasterCategory;
    severityLevel: PriorityLevel;
  }) => Promise<void>;
  onLaunchDemo: () => void;
  isDemoLaunching: boolean;
  onNavigate: (view: AppView) => void;
  operatorRole?: UserRole;
}

export const MissionsView: React.FC<MissionsViewProps> = ({
  missions,
  activeMissionId,
  onSelectMission,
  onCreateMission,
  onLaunchDemo,
  isDemoLaunching,
  onNavigate,
  operatorRole = 'Commander',
}) => {
  const isViewer = operatorRole === 'Viewer';
  const [name, setName] = useState('');
  const [locationName, setLocationName] = useState('');
  const [category, setCategory] = useState<DisasterCategory>('Flood');
  const [severityLevel, setSeverityLevel] = useState<PriorityLevel>('High');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !locationName.trim() || !description.trim()) {
      setError('Mission name, location, and description are required.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateMission({
        name: name.trim(),
        locationName: locationName.trim(),
        category,
        severityLevel,
        description: description.trim(),
      });
      setName('');
      setLocationName('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create mission');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Mission List */}
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-white flex items-center gap-2">
              <FolderKanban className="w-5 h-5 text-amber-400" />
              Disaster Missions
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Select a mission to inspect detections, multi-agent runs, and GIS maps.
            </p>
          </div>
          <button
            type="button"
            onClick={onLaunchDemo}
            disabled={isDemoLaunching || isViewer}
            title={isViewer ? 'Viewer role has read-only access' : undefined}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {isDemoLaunching ? 'Running Demo...' : 'Launch Chennai Flood Demo'}
          </button>
        </div>

        <div className="space-y-3">
          {missions.map((m) => {
            const isSelected = m.id === activeMissionId;
            return (
              <div
                key={m.id}
                className={`rounded-xl p-5 border transition-colors ${
                  isSelected
                    ? 'bg-slate-900 border-amber-400/70'
                    : 'bg-[#0F172A] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{m.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{m.locationName}</span>
                      {m.isSimulated && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-400 font-semibold">SIMULATED</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base font-semibold text-white">{m.name}</h2>
                    <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">{m.description}</p>
                  </div>
                  <div className="text-right space-y-2 shrink-0">
                    <span className="block text-xs font-mono text-slate-300">{m.status}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMission(m.id);
                          onNavigate('dashboard');
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-md cursor-pointer"
                      >
                        {isSelected ? 'Open Dashboard' : 'Select Mission'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMission(m.id);
                          onNavigate('upload');
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        Add Data
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Create New Mission Form */}
      <div className="lg:col-span-5">
        <form
          onSubmit={handleSubmit}
          className="bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-amber-400" />
            <h2 className="text-base font-semibold text-white">Create New Assessment Mission</h2>
          </div>

          {error && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="mission-name" className="block text-xs font-medium text-slate-300">
              Mission Name
            </label>
            <input
              id="mission-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Coastal Cyclone Sector 2 Assessment"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="mission-location" className="block text-xs font-medium text-slate-300">
              Disaster Location
            </label>
            <input
              id="mission-location"
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="e.g., Nagapattinam District, Tamil Nadu"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="mission-category" className="block text-xs font-medium text-slate-300">
                Disaster Category
              </label>
              <select
                id="mission-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DisasterCategory)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="Flood">Flood</option>
                <option value="Earthquake">Earthquake</option>
                <option value="Cyclone">Cyclone</option>
                <option value="Landslide">Landslide</option>
                <option value="Wildfire">Wildfire</option>
                <option value="Urban Collapse">Urban Collapse</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mission-severity" className="block text-xs font-medium text-slate-300">
                Initial Severity
              </label>
              <select
                id="mission-severity"
                value={severityLevel}
                onChange={(e) => setSeverityLevel(e.target.value as PriorityLevel)}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="mission-desc" className="block text-xs font-medium text-slate-300">
              Operational Description
            </label>
            <textarea
              id="mission-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize satellite/UAV coverage goals and known hazards..."
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          {isViewer && (
            <p className="text-[11px] text-amber-300">
              Read-only Viewer mode active — switch to Commander in Settings to create missions.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || isViewer}
            className="w-full py-2.5 px-4 text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? 'Creating Mission...' : 'Create Mission & Continue to Upload'}
          </button>
        </form>
      </div>
    </div>
  );
};
