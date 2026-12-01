import { jsPDF } from 'jspdf';
import type { MissionBundle } from './api';

export function exportMissionReportPdf(bundle: MissionBundle): void {
  const { mission, files, detections, agentExecutions, recommendations, reports, accuracy } = bundle;
  const latestReport = reports[0];

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 48;
    }
  };

  const addHeading = (title: string) => {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, y);
    y += 6;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  const addBody = (text: string, fontSize = 9.5) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(14);
      doc.text(line, margin, y);
      y += 13;
    }
    y += 4;
  };

  // Header Banner
  doc.setFillColor(8, 13, 26);
  doc.rect(0, 0, pageWidth, 84, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(245, 158, 11);
  doc.text('AIDRIX (AI-DRIVEN DISASTER INTELLIGENCE) — ASSESSMENT REPORT', margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Mission: ${mission.name}  |  Category: ${mission.category}  |  ${mission.isSimulated ? 'SIMULATED DEMO DATA' : 'OPERATOR MISSION'}`,
    margin,
    56
  );
  doc.text(`Generated: ${new Date().toISOString()}`, margin, 70);

  y = 108;

  addHeading('1. Mission Overview & Executive Summary');
  addBody(`Location: ${mission.locationName}`);
  addBody(`Status: ${mission.status}  |  Severity: ${mission.severityLevel}  |  Analysis Mode: ${mission.analysisMode}`);
  addBody(
    latestReport?.executiveSummary ||
      mission.description
  );

  if (mission.cycloneTelemetry) {
    const ct = mission.cycloneTelemetry;
    addHeading('1B. Cyclone Meteorological Summary');
    addBody(
      `Cyclone: ${ct.cycloneName} (${ct.basin})  |  Warning: ${ct.warningStatus}\n` +
        `Position: ${ct.currentLat.toFixed(2)}, ${ct.currentLon.toFixed(2)}  |  ` +
        `Wind: ${ct.windSpeedKmh} km/h (${ct.windDirection})  |  Pressure: ${ct.pressureHpa ?? 'N/A'} hPa\n` +
        `Movement: ${ct.movementDirection} at ${ct.movementSpeedKmh} km/h  |  Rainfall: ${ct.rainfallEstimateMm}\n` +
        `Storm Surge Risk: ${ct.stormSurgeRisk}\n` +
        `Landfall Outlook: ${ct.estimatedLandfallInfo}\n` +
        `Coastal Regions: ${ct.affectedCoastalRegions.join(', ')}\n` +
        `Source: ${ct.dataSourceLabel}`
    );
  }

  if (mission.earthquakeTelemetry) {
    const et = mission.earthquakeTelemetry;
    addHeading('1B. Seismic Telemetry & Aftershock Sequence');
    addBody(
      `Event ID: ${et.eventId}  |  Magnitude: M${et.magnitude.toFixed(1)}  |  Depth: ${et.depthKm} km\n` +
        `Epicentre: ${et.epicenterName} (${et.latitude.toFixed(3)}, ${et.longitude.toFixed(3)})\n` +
        `Event Time: ${et.eventTimestamp}  |  Distance from ${et.selectedReferencePointName}: ${et.distanceFromSelectedKm} km\n` +
        `Est. Impact Area: ${et.estimatedImpactAreaSqKm} sq km  |  Status: ${et.seismicStatus}\n` +
        `Aftershocks Recorded: ${et.aftershocks.length} (${et.aftershocks.map((a) => `M${a.magnitude.toFixed(1)} @ ${a.depthKm}km`).join('; ')})\n` +
        `Source: ${et.dataSourceLabel}`
    );
  }

  addHeading('2. Data Sources & Georeferencing Accuracy');
  addBody(
    `Uploaded Files: ${files.length}  |  Total Detections: ${detections.length}  |  ` +
      `Located: ${detections.filter((d) => d.georeferencingStatus !== 'unlocated').length}  |  ` +
      `Unlocated: ${detections.filter((d) => d.georeferencingStatus === 'unlocated').length}`
  );
  if (accuracy.meanPositionalErrorMeters !== null) {
    addBody(
      `Ground-Truth Evaluation (${accuracy.evaluatedCount} reference pins): Mean Positional Error = ${accuracy.meanPositionalErrorMeters}m, ` +
        `RMSE = ${accuracy.rmseMeters}m, Target (<=10m) = ${accuracy.targetAchieved ? 'ACHIEVED' : 'NOT MET'}.`
    );
  } else {
    addBody('Ground-Truth Evaluation: No ground-truth reference coordinates supplied for this mission.');
  }

  addHeading('3. Object Detections & Damage Estimates');
  for (const det of detections.slice(0, 15)) {
    const coords =
      det.latitude !== null && det.longitude !== null
        ? `${det.latitude.toFixed(5)}, ${det.longitude.toFixed(5)}`
        : 'Unlocated';
    addBody(
      `• [${det.objectClass.toUpperCase()}] ${det.label} — Conf ${(det.confidence * 100).toFixed(0)}% | ` +
        `Damage: ${det.damageCategory} | Coords: ${coords} | Note: ${det.evidenceNote}`
    );
  }

  addHeading('4. Multi-Agent Findings');
  for (const ex of [...agentExecutions].sort((a, b) => a.order - b.order)) {
    addBody(
      `${ex.order}. ${ex.agentName} [${ex.status}${ex.durationMs ? `, ${ex.durationMs}ms` : ''}]: ${ex.outputSummary || ex.currentTask}`
    );
  }

  addHeading('5. Emergency Response Recommendations (Human-Supervised)');
  for (const rec of recommendations) {
    addBody(
      `[${rec.priority}] ${rec.identifiedProblem}\n` +
        `Location: ${rec.locationName}  |  Verification: ${rec.humanVerificationStatus}\n` +
        `Suggested Response: ${rec.suggestedResponse}\n` +
        `Resources: ${rec.requiredResources.join(', ')}\n` +
        `Uncertainty: ${rec.uncertaintyNotes}`
    );
  }

  addHeading('6. Uncertainty, Limitations & Operational Safeguards');
  addBody(
    latestReport?.uncertaintyAndLimitations ||
      'Automated CV detections and damage assessments are decision-support estimates only. All emergency actions remain under human commander supervision.'
  );

  doc.save(`${mission.id}-assessment-report.pdf`);
}
