import React from 'react';
import type { Alert } from '../types.js';

interface AlertPanelProps {
  alerts: Alert[];
  onAcknowledge?: (alertId: string) => void;
  onDismiss?: (alertId: string) => void;
}

const severityStyles: Record<Alert['severity'], string> = {
  info: 'bg-blue-50 border-blue-200 text-blue-800',
  warning: 'bg-amber-50 border-amber-200 text-amber-800',
  critical: 'bg-red-50 border-red-200 text-red-800',
};

const typeLabels: Record<Alert['type'], string> = {
  loop_detected: 'Infinite Loop',
  cost_exceeded: 'Cost Overrun',
  step_budget_exceeded: 'Step Budget',
  timeout: 'Timeout',
  agent_crashed: 'Agent Crashed',
};

export function AlertPanel({ alerts, onAcknowledge, onDismiss }: AlertPanelProps) {
  const activeAlerts = alerts.filter((a) => !a.acknowledged);
  const acknowledgedAlerts = alerts.filter((a) => a.acknowledged);

  const renderAlert = (alert: Alert, isAcknowledged: boolean) => (
    <div
      key={alert.id}
      className={`
        p-3 rounded-lg border mb-2 transition-all
        ${severityStyles[alert.severity]}
        ${isAcknowledged ? 'opacity-50' : 'opacity-100'}
      `}
      data-testid={`alert-${alert.id}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span
              className="text-xs font-bold uppercase"
              data-testid="alert-severity"
            >
              {alert.severity}
            </span>
            <span
              className="text-xs font-medium"
              data-testid="alert-type"
            >
              {typeLabels[alert.type]}
            </span>
          </div>
          <p className="text-sm" data-testid="alert-message">
            {alert.message}
          </p>
          <div
            className="text-xs opacity-70 mt-1"
            data-testid="alert-time"
          >
            {new Date(alert.timestamp).toLocaleString()}
          </div>
        </div>

        <div className="flex items-center gap-1 ml-2">
          {isAcknowledged ? (
            <span className="text-xs" data-testid="ack-badge">
              ✓
            </span>
          ) : (
            <button
              className="text-xs px-2 py-1 bg-white rounded border hover:bg-gray-100"
              onClick={() => onAcknowledge?.(alert.id)}
              data-testid="ack-button"
            >
              Ack
            </button>
          )}
          <button
            className="text-xs px-2 py-1 bg-white rounded border hover:bg-gray-100"
            onClick={() => onDismiss?.(alert.id)}
            data-testid="dismiss-button"
          >
            ×
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full" data-testid="alert-panel">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Alerts</h2>
        {activeAlerts.length > 0 && (
          <span
            className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full"
            data-testid="alert-count"
          >
            {activeAlerts.length} active
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {activeAlerts.length === 0 && acknowledgedAlerts.length === 0 ? (
          <div className="text-center py-8 text-gray-400" data-testid="no-alerts">
            No alerts
          </div>
        ) : (
          <div>
            {activeAlerts.map((a) => renderAlert(a, false))}
            {acknowledgedAlerts.length > 0 && (
              <>
                <div
                  className="text-xs text-gray-500 mb-2"
                  data-testid="acknowledged-section"
                >
                  Acknowledged ({acknowledgedAlerts.length})
                </div>
                {acknowledgedAlerts.map((a) => renderAlert(a, true))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default AlertPanel;
