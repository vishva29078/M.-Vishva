import React, { useEffect, useState } from 'react';
import { ArrowRight, Bot, CheckCircle2, Clock, Play, RefreshCw, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import type {
  AIAgentDefinition,
  AgentExecutionRecord,
  AgentHandoffEvent,
  Mission,
  UserRole,
} from '../types/disastera';

interface AgentsViewProps {
  mission: Mission;
  executions: AgentExecutionRecord[];
  handoffEvents: AgentHandoffEvent[];
  onRefreshMission: () => Promise<void>;
  operatorRole?: UserRole;
}

export const AgentsView: React.FC<AgentsViewProps> = ({
  mission,
  executions,
  handoffEvents,
  onRefreshMission,
  operatorRole = 'Commander',
}) => {
  const isViewer = operatorRole === 'Viewer';
  const [definitions, setDefinitions] = useState<AIAgentDefinition[]>([]);
  const [liveExecutions, setLiveExecutions] = useState<AgentExecutionRecord[]>(executions);
  const [liveHandoffs, setLiveHandoffs] = useState<AgentHandoffEvent[]>(handoffEvents);
  const [isRunning, setIsRunning] = useState(
    mission.status === 'Analyzing' || executions.some((e) => e.status === 'Running')
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLiveExecutions(executions);
    setLiveHandoffs(handoffEvents);
    setIsRunning(mission.status === 'Analyzing' || executions.some((e) => e.status === 'Running'));
  }, [mission.id, mission.status, executions, handoffEvents]);

  useEffect(() => {
    api
      .getAgentsStatus()
      .then((res) => setDefinitions(res.definitions))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(async () => {
      try {
        const status = await api.getAnalyzeStatus(mission.id);
        setLiveExecutions(status.executions);
        setLiveHandoffs(status.handoffEvents);
        if (!status.isRunning) {
          setIsRunning(false);
          await onRefreshMission();
        }
      } catch {
        setIsRunning(false);
      }
    }, 450);
    return () => clearInterval(interval);
  }, [isRunning, mission.id, onRefreshMission]);

  const handleRunOrchestrator = async () => {
    setError(null);
    try {
      await api.triggerAnalyze(mission.id);
      setIsRunning(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initiate orchestrator');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Bot className="w-5 h-5 text-amber-400" />
            Multi-Agent AI Command Centre
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Central AI Orchestrator · {mission.name} · Connected to live backend workflow execution events
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunOrchestrator}
          disabled={isRunning || isViewer}
          title={isViewer ? 'Viewer role cannot execute AI pipelines' : undefined}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
        >
          {isRunning ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          {isRunning ? 'Orchestrator Running...' : 'Execute 7-Agent Pipeline'}
        </button>
      </div>

      {error && (
        <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-2.5">
          {error}
        </div>
      )}

      {/* 7 Specialized Agent Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {definitions.map((def) => {
          const exec = liveExecutions.find((e) => e.agentId === def.id);
          const status = exec?.status ?? 'Idle';

          return (
            <div
              key={def.id}
              data-testid={`agent-card-${def.id}`}
              className="bg-[#0F172A] border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-amber-400">Agent 0{def.order}</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded ${
                      status === 'Completed'
                        ? 'text-emerald-300 bg-emerald-500/10'
                        : status === 'Running'
                          ? 'text-amber-300 bg-amber-500/15'
                          : status === 'Failed'
                            ? 'text-red-300 bg-red-500/15'
                            : 'text-slate-400 bg-slate-800'
                    }`}
                  >
                    {status === 'Completed' && <CheckCircle2 className="w-3 h-3" />}
                    {status === 'Running' && <RefreshCw className="w-3 h-3 animate-spin" />}
                    {status === 'Failed' && <XCircle className="w-3 h-3" />}
                    {status === 'Idle' && <Clock className="w-3 h-3" />}
                    {status}
                  </span>
                </div>

                <h2 className="text-sm font-semibold text-white">{def.name}</h2>
                <p className="text-[11px] text-slate-400">{def.roleTitle}</p>

                <p className="text-xs text-slate-200 pt-1">
                  {exec?.currentTask || def.responsibilities[0]}
                </p>

                {exec?.outputSummary && (
                  <p className="text-[11px] text-slate-300 bg-[#0B1222] border border-slate-800/80 rounded-lg p-2.5 leading-relaxed">
                    {exec.outputSummary}
                  </p>
                )}

                {exec?.errorMessage && (
                  <p className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg p-2">
                    {exec.errorMessage}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>{exec?.mode ?? 'READY'}</span>
                <span>{exec?.durationMs !== null && exec?.durationMs !== undefined ? `${exec.durationMs} ms` : '—'}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Agent-to-Agent Handoff Communication Timeline */}
      <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">
          Inter-Agent Communication &amp; Handoff Timeline
        </h2>

        {liveHandoffs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            Trigger the pipeline above to observe structured agent-to-agent handoffs from the backend orchestrator.
          </p>
        ) : (
          <div className="space-y-3">
            {liveHandoffs.map((hf) => (
              <div
                key={hf.id}
                className="p-3.5 rounded-lg bg-[#0B1222] border border-slate-800 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white">
                    <span className="text-amber-300">{hf.fromAgent}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-sky-300">{hf.toAgent}</span>
                  </div>
                  <p className="text-xs text-slate-300">{hf.message}</p>
                </div>
                <div className="text-right text-[11px] font-mono tabular-nums text-slate-400">
                  <p>{hf.payloadSummary}</p>
                  <p className="text-slate-500">{new Date(hf.timestamp).toLocaleTimeString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
