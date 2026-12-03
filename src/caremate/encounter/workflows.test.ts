import { describe, expect, test } from 'vitest';
import { buildWalkInEncounter } from './visitModel';
import { buildAntenatalObservations, buildGoal, buildImmunization, immunizationSummary } from './workflowResources';
import { visitWorkflow, withWorkflow, workflowCode } from './workflows';

const patient = { reference: 'Patient/patient-1' };
const encounterRef = { reference: 'Encounter/encounter-1' };
const author = { reference: 'Practitioner/practitioner-1' };

describe('visit workflows', () => {
  test('keeps a changed template off Encounter.type and leaves the clinical record in place', () => {
    const encounter = buildWalkInEncounter({
      patient,
      reason: 'Fever',
      startedAt: '2026-12-03T10:00:00.000Z',
    });
    const consultation = withWorkflow(encounter, 'consultation');

    expect(workflowCode(consultation)).toBe('consultation');
    expect(consultation.type).toBeUndefined();
    expect(consultation.reasonCode).toEqual([{ text: 'Fever' }]);
    expect(consultation.status).toBe('arrived');
    expect(visitWorkflow('consultation').guidance).toContain('assessment');
  });

  test('records a vaccine, pregnancy findings and a review goal as their own resources', () => {
    const immunization = buildImmunization({
      patient,
      encounter: encounterRef,
      performer: author,
      vaccine: ' Tetanus toxoid ',
      dose: '2',
      nextDose: '2027-06-01',
      occurrence: '2026-12-03T10:00:00.000Z',
    });
    const findings = buildAntenatalObservations({
      patient,
      encounter: encounterRef,
      draft: { gestationalAge: '28', fundalHeight: '', fetalHeart: '148' },
      effectiveDateTime: '2026-12-03T10:00:00.000Z',
    });
    const goal = buildGoal({
      patient,
      expressedBy: author,
      text: ' Blood pressure below 140/90 ',
      startDate: '2026-12-03',
    });

    expect(immunization.vaccineCode).toEqual({ text: 'Tetanus toxoid' });
    expect(immunization.protocolApplied?.[0]?.doseNumberPositiveInt).toBe(2);
    expect(immunizationSummary(immunization)).toContain('Next dose 2027-06-01');
    expect(findings.map((finding) => finding.code?.coding?.[0]?.code)).toEqual(['18185-9', '55283-6']);
    expect(goal.description).toEqual({ text: 'Blood pressure below 140/90' });
    expect(goal.subject).toEqual(patient);
  });
});
