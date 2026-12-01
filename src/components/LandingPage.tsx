import React from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  Database,
  FileText,
  Layers,
  MapPin,
  Play,
  Radar,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import type { AppView } from './TopNav';

interface LandingPageProps {
  onNavigate: (view: AppView) => void;
  onLaunchDemo: () => void;
  isDemoLaunching: boolean;
}

const SEVEN_AGENTS = [
  {
    num: '01',
    name: 'Data Collection Agent',
    summary: 'Validates satellite orthophotos, UAV footage, GeoJSON, and CSV files while extracting GNSS and camera intrinsics.',
  },
  {
    num: '02',
    name: 'Computer Vision Agent',
    summary: 'Detects people, vehicles, buildings, roads, and flood-inundated zones with calibrated confidence scores.',
  },
  {
    num: '03',
    name: 'Damage Assessment Agent',
    summary: 'Compares pre-event and post-event imagery to estimate structural and flood severity tiers with evidence notes.',
  },
  {
    num: '04',
    name: 'Georeferencing Agent',
    summary: 'Projects pixel detections to WGS84 coordinates via pinhole orientation math; marks absent-GNSS items unlocated.',
  },
  {
    num: '05',
    name: 'Geospatial Intelligence Agent',
    summary: 'Correlates flood footprints against hospitals, emergency shelters, and passable arterial corridors.',
  },
  {
    num: '06',
    name: 'Emergency Response Agent',
    summary: 'Synthesizes explainable field assessment priorities, resource lists, and alternate routes under human supervision.',
  },
  {
    num: '07',
    name: 'Report Generation Agent',
    summary: 'Compiles mission summaries, accuracy audits, and downloadable PDF, CSV, and RFC 7946 GeoJSON reports.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = React.memo(({
  onNavigate,
  onLaunchDemo,
  isDemoLaunching,
}) => {
  return (
    <div className="bg-[#080D1A] text-slate-100">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="flex items-center gap-2 text-xs text-amber-400 font-medium tracking-wide">
              <span>Satellite &amp; UAV Intelligence</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Seven-Agent Coordination</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Human-Supervised Action</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1] max-w-2xl [text-wrap:balance]">
              Intelligence That Saves Time. Decisions That Save Lives.
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              AIDRIX (AI-DRIVEN DISASTER INTELLIGENCE) transforms raw satellite imagery, UAV aerial reconnaissance, and GIS datasets into
              georeferenced damage estimates and explainable emergency response plans.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Disaster Analysis
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onLaunchDemo}
                disabled={isDemoLaunching}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-slate-900 text-slate-100 border border-slate-700 hover:border-amber-400/70 hover:text-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 text-amber-400" />
                {isDemoLaunching ? 'Launching Chennai Demo...' : 'Launch Chennai Flood Demo'}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-1.5 px-3 py-3 text-sm font-medium text-slate-300 hover:text-white underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Platform
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
              <img
                src="/src/assets/images/hero_satellite_flood_1796097862228.jpg"
                alt="High-resolution satellite Earth observation view of coastal metropolitan river delta flooding"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080D1A]/90 via-[#080D1A]/25 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-5 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-amber-400">
                    From Disaster Data to Intelligent Emergency Action
                  </p>
                  <p className="text-sm font-semibold text-white mt-0.5">
                    Chennai Urban Flood Assessment — Simulated Demonstration Scenario Ready
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-300 bg-slate-950/80 border border-slate-700 px-2.5 py-1 rounded">
                  13.0355° N, 80.2337° E
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-Column Impact & Capability Strip below Hero Split */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-400">Multi-Agent Architecture</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">1 + 7 Agents</p>
              <p className="text-xs text-slate-400 mt-1.5">Central orchestrator coordinating specialized vision, GIS, and planning agents.</p>
            </div>
            <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-400">Georeferencing Target</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">&le; 10.0 m MPE</p>
              <p className="text-xs text-slate-400 mt-1.5">Camera pinhole projection verified against ground-truth reference coordinates.</p>
            </div>
            <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-400">Decision Safeguard</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">100% Human-Led</p>
              <p className="text-xs text-slate-400 mt-1.5">Every priority action includes evidence, uncertainty bounds, and commander sign-off.</p>
            </div>
            <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-5">
              <p className="text-xs text-slate-400">Standardized Exports</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">PDF · CSV · GeoJSON</p>
              <p className="text-xs text-slate-400 mt-1.5">Immediate field-ready briefings and RFC 7946 vector layers per mission.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Asymmetric Bento */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 py-14 border-b border-slate-800/80">
        <div className="mb-8">
          <p className="text-xs font-medium text-amber-400">Platform Capabilities</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
            End-to-End Aerial Intelligence &amp; Geospatial Triage
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-[#0F172A] border border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-amber-400 text-sm font-semibold">
                <Radar className="w-4 h-4" />
                <span>01. Satellite Before/After &amp; UAV Object Detection</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                Compare pre-disaster baseline orthophotos against post-event satellite and low-altitude drone imagery.
                Identify people, stranded vehicles, damaged structures, submerged roads, and flood polygons with
                transparent confidence intervals.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
                <img
                  src="/src/assets/images/demo_satellite_before_1796097863717.jpg"
                  alt="Pre-flood satellite baseline imagery of Chennai urban neighborhood"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-cover"
                />
                <div className="px-3 py-2 text-xs text-slate-400">Pre-Event Baseline (Simulated)</div>
              </div>
              <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
                <img
                  src="/src/assets/images/demo_satellite_after_1796097862960.jpg"
                  alt="Post-flood satellite imagery showing urban street submergence"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-cover"
                />
                <div className="px-3 py-2 text-xs text-amber-300">Post-Flood Change Detection (Simulated)</div>
              </div>
            </div>
          </div>

          <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-amber-400 text-sm font-semibold">
                <Compass className="w-4 h-4" />
                <span>02. Precision Camera Georeferencing</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Projects UAV detections onto WGS84 coordinates using gimbal pitch, roll, yaw, altitude, and camera
                focal geometry. Refuses to fabricate coordinates when GNSS metadata is missing.
              </p>
            </div>
            <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-950">
              <img
                src="/src/assets/images/demo_drone_uav_1796097863130.jpg"
                alt="UAV drone oblique view of flooded urban street with stranded vehicles"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-36 object-cover"
              />
              <div className="px-3 py-2 text-xs text-slate-400">UAV Oblique Projection (Simulated)</div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 py-14 border-b border-slate-800/80">
        <div className="mb-8">
          <p className="text-xs font-medium text-amber-400">Operational Workflow</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">How AIDRIX Operates</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              step: '01',
              icon: UploadCloud,
              title: 'Ingest Multi-Source Data',
              desc: 'Upload satellite orthophotos, UAV frames/video, GeoJSON layers, and GNSS telemetry with strict format validation.',
            },
            {
              step: '02',
              icon: Bot,
              title: 'Coordinate Seven Agents',
              desc: 'Central orchestrator routes structured payloads across collection, vision, damage, georef, and GIS agents.',
            },
            {
              step: '03',
              icon: MapPin,
              title: 'Map & Assess Accessibility',
              desc: 'Plot located objects alongside hospitals, shelters, and flooded road segments on an interactive map.',
            },
            {
              step: '04',
              icon: ShieldCheck,
              title: 'Human Review & Export',
              desc: 'Commanders verify priority recommendations, inspect uncertainty notes, and export PDF/CSV/GeoJSON briefings.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                  <span>Stage {item.step}</span>
                  <Icon className="w-4 h-4 text-amber-400" />
                </div>
                <h3 className="text-base font-semibold text-white">{item.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Multi-Agent Architecture Explanation */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 py-14 border-b border-slate-800/80">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-medium text-amber-400">Multi-Agent Architecture</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
              Central Orchestrator &amp; Seven Specialized Agents
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('agents')}
            className="text-xs font-semibold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            Inspect Live Agent Command Centre
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {SEVEN_AGENTS.map((ag) => (
            <div key={ag.num} className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 space-y-2">
              <div className="text-xs font-mono tabular-nums text-amber-400">{ag.num}</div>
              <h3 className="text-sm font-semibold text-white">{ag.name}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{ag.summary}</p>
            </div>
          ))}
          <div className="bg-slate-900/70 border border-amber-500/30 rounded-xl p-5 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-amber-400">Central AI Orchestrator</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Tracks task states, validates inter-agent handoffs, halts on missing metadata, and preserves an auditable execution trail.
              </p>
            </div>
            <button
              type="button"
              onClick={onLaunchDemo}
              disabled={isDemoLaunching}
              className="w-full py-2 px-3 text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {isDemoLaunching ? 'Launching Demo...' : 'Run Demo Pipeline'}
            </button>
          </div>
        </div>
      </section>

      {/* Technology Stack & Expected Impact */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Cpu className="w-4 h-4 text-amber-400" />
              <span>Core Technology Stack</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <p className="text-slate-400 font-medium">Frontend &amp; Visualization</p>
                <p className="text-slate-200">React 19 · TypeScript · Tailwind CSS · Leaflet · Recharts</p>
              </div>
              <div className="space-y-1.5">
                <p className="text-slate-400 font-medium">AI &amp; Computer Vision</p>
                <p className="text-slate-200">Gemini Vision Multimodal · Structured Bounding Boxes · Multi-Agent DAG</p>
              </div>
              <div className="space-y-1.5">
                <p className="text-slate-400 font-medium">Geospatial Engine</p>
                <p className="text-slate-200">Pinhole Camera Projection · GeoTransform · Haversine GIS · GeoJSON</p>
              </div>
              <div className="space-y-1.5">
                <p className="text-slate-400 font-medium">Backend &amp; Reliability</p>
                <p className="text-slate-200">Express API · Multer Ingestion · RBAC Sessions · PDF/CSV Exports</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <CheckCircle2 className="w-4 h-4 text-amber-400" />
              <span>Operational Impact &amp; Verification Safeguards</span>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <Layers className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Accelerates aerial damage triage from hours of manual image scrubbing to structured geospatial queues.</span>
              </li>
              <li className="flex items-start gap-2">
                <Database className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Separates verified ground-truth coordinates from unlocated detections—never fabricating map pins.</span>
              </li>
              <li className="flex items-start gap-2">
                <FileText className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>Preserves human command accountability with mandatory verification states and audit logging.</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800/80 py-6">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <span>AIDRIX (AI-DRIVEN DISASTER INTELLIGENCE) — Agentic Disaster Assessment &amp; Emergency Response Platform</span>
          <span>Human-in-the-loop decision support · Never replaces licensed field verification</span>
        </div>
      </footer>
    </div>
  );
});
LandingPage.displayName = 'LandingPage';

