import React, { useEffect, useState } from 'react';
import { Shield, UserCheck } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { AuditLogRecord, UserRole } from '../types/disastera';

interface SettingsViewProps {
  operator: { name: string; email: string; role: UserRole; isDemoSession: boolean };
  geminiConfigured: boolean;
  onSessionUpdated: (op: { name: string; email: string; role: UserRole; isDemoSession: boolean }) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  operator,
  geminiConfigured,
  onSessionUpdated,
}) => {
  const [name, setName] = useState(operator.name);
  const [email, setEmail] = useState(operator.email);
  const [role, setRole] = useState<UserRole>(operator.role);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getAuditLogs()
      .then((res) => setAuditLogs(res.auditLogs))
      .catch(() => {});
  }, [operator]);

  const handleUpdateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      const res = await api.login({ name: name.trim(), email: email.trim(), role });
      setAuthToken(res.token);
      onSessionUpdated(res.operator);
      setMessage(`Active operator session switched to ${res.operator.role} (${res.operator.email}).`);
      const logs = await api.getAuditLogs();
      setAuditLogs(logs.auditLogs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update session');
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Role-Based Operator Session & Engine Status */}
      <div className="lg:col-span-5 space-y-6">
        <form
          onSubmit={handleUpdateSession}
          className="bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h1 className="text-lg font-bold text-white flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-amber-400" />
            Operator Session &amp; Role Access
          </h1>
          <p className="text-xs text-slate-400">
            Test Role-Based Access Control across Commander (approve/escalate/create), Analyst (upload/analyze), and
            Viewer (read-only) permissions.
          </p>

          {message && (
            <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
              {message}
            </div>
          )}
          {error && (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="op-name" className="block text-xs font-medium text-slate-300">
              Operator Name
            </label>
            <input
              id="op-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="op-email" className="block text-xs font-medium text-slate-300">
              Operator Email
            </label>
            <input
              id="op-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="op-role" className="block text-xs font-medium text-slate-300">
              RBAC Role
            </label>
            <select
              id="op-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="Commander">Commander (Full Access + Approval)</option>
              <option value="Analyst">Analyst (Upload + Run Pipeline)</option>
              <option value="Viewer">Viewer (Read-Only Monitoring)</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full py-2 px-4 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg cursor-pointer"
          >
            Update Active Session
          </button>
        </form>

        <div className="bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-2 text-xs">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-400" />
            AI Inference Runtime Mode
          </h2>
          <p className="text-slate-300">
            Server-side Gemini Vision &amp; Reasoning:{' '}
            <span className={geminiConfigured ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'}>
              {geminiConfigured ? 'Configured (Live Multimodal Active)' : 'Demonstration Fallback Mode'}
            </span>
          </p>
          <p className="text-slate-400">
            The Chennai Urban Flood Assessment demonstration runs deterministically without external API keys.
          </p>
        </div>
      </div>

      {/* Right: Audit Logs */}
      <div className="lg:col-span-7 bg-[#0F172A] border border-slate-800 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">Security &amp; Operations Audit Log</h2>
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3 font-medium">Timestamp</th>
                <th className="py-2 pr-3 font-medium">Actor</th>
                <th className="py-2 pr-3 font-medium">Action</th>
                <th className="py-2 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-300">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-3 font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <span className="text-white">{log.actorEmail}</span>
                    <span className="block text-[10px] text-slate-400">{log.actorRole}</span>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-amber-300 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-2.5 text-slate-300">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
