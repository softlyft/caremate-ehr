import { describe, expect, test } from 'vitest';
import {
  AMBULATORY_CLASS,
  beginConsultation,
  buildDiagnosis,
  buildVisitNote,
  buildVitalObservations,
  buildWalkInEncounter,
  emptyVitalDraft,
  finalizeNote,
  finishVisit,
  noteDraftFromComposition,
  observationSummary,
  withDiagnosis,
  WORKFLOW_EXTENSION_URL,
  WORKFLOW_SYSTEM,
} from './visitModel';

const patient = { reference: 'Patient/patient-1' };
const encounterRef = { reference: 'Encounter/encounter-1' };
const author = { reference: 'Practitioner/practitioner-1' };
const startedAt = '2026-12-03T10:00:00.000Z';

describe('walk-in encounter', () => {
  test('opens an arrived ambulatory visit without using Encounter.type as the template', () => {
    const encounter = buildWalkInEncounter({
      patient,
      practitioner: author,
      reason: ' Fever ',
      startedAt,
    });

    expect(encounter.status).toBe('arrived');
    expect(encounter.class).toEqual(AMBULATORY_CLASS);
    expect(encounter.type).toBeUndefined();
    expect(encounter.subject).toEqual(patient);
    expect(encounter.reasonCode).toEqual([{ text: 'Fever' }]);
    expect(encounter.participant).toEqual([{ individual: author }]);
    expect(encounter.extension?.[0]).toMatchObject({
      url: WORKFLOW_EXTENSION_URL,
      valueCodeableConcept: { coding: [{ system: WORKFLOW_SYSTEM, code: 'general' }] },
    });
  });

  test('moves an arrived visit into consultation and finishes it without dropping the start', () => {
    const arrived = buildWalkInEncounter({ patient, reason: '', startedAt });
    const consulting = beginConsultation(arrived);
    const finished = finishVisit(consulting, '2026-12-03T10:30:00.000Z');

    expect(consulting.status).toBe('in-progress');
    expect(finished.status).toBe('finished');
    expect(finished.period).toEqual({ start: startedAt, end: '2026-12-03T10:30:00.000Z' });
    expect(finishVisit(finished, '2026-12-03T11:00:00.000Z')).toBe(finished);
  });
});

describe('visit clinical resources', () => {
  test('records blood pressure as one observation and skips blank vital signs', () => {
    const observations = buildVitalObservations({
      patient,
      encounter: encounterRef,
      performer: author,
      effectiveDateTime: startedAt,
      draft: { ...emptyVitalDraft, systolic: '120', diastolic: '80', glucose: '110' },
    });

    expect(observations).toHaveLength(2);
    expect(observations[0]?.code?.coding?.[0]?.code).toBe('85354-9');
    expect(observations[0]?.component?.map((component) => component.valueQuantity?.value)).toEqual([120, 80]);
    expect(observations[1]).toMatchObject({
      code: { text: 'Random blood glucose' },
      valueQuantity: { value: 110, system: 'http://unitsofmeasure.org', code: 'mg/dL' },
      encounter: encounterRef,
    });
    expect(observationSummary(observations[0]!)).toBe('Blood pressure 120 mmHg / 80 mmHg');
  });

  test('rejects a vital sign that is not a number', () => {
    expect(() =>
      buildVitalObservations({
        patient,
        encounter: encounterRef,
        effectiveDateTime: startedAt,
        draft: { ...emptyVitalDraft, pulse: 'fast' },
      })
    ).toThrow('Enter vital signs as numbers.');
  });

  test('links an ongoing diagnosis to the visit and the problem list', () => {
    const condition = buildDiagnosis({
      patient,
      encounter: encounterRef,
      recorder: author,
      text: ' Malaria ',
      ongoing: true,
      recordedDate: '2026-12-03',
    });
    const encounter = withDiagnosis(buildWalkInEncounter({ patient, reason: 'Fever', startedAt }), 'condition-1');

    expect(condition.code).toEqual({ text: 'Malaria' });
    expect(condition.category?.map((item) => item.coding?.[0]?.code)).toEqual([
      'encounter-diagnosis',
      'problem-list-item',
    ]);
    expect(encounter.diagnosis).toEqual([{ condition: { reference: 'Condition/condition-1' } }]);
    expect(withDiagnosis(encounter, 'condition-1').diagnosis).toHaveLength(1);
  });

  test('stores the visit note as a progress-note composition and keeps the text', () => {
    const note = buildVisitNote({
      patient,
      encounter: encounterRef,
      author,
      date: startedAt,
      draft: {
        history: 'Fever for 2 days',
        examination: 'Temp < 38',
        assessment: '',
        plan: 'Observe & review',
      },
    });

    expect(note.type?.coding?.[0]?.code).toBe('11506-3');
    expect(note.status).toBe('preliminary');
    expect(note.section?.map((section) => section.title)).toEqual(['History', 'Examination', 'Plan']);
    expect(note.section?.[1]?.text?.div).toContain('Temp &lt; 38');
    expect(noteDraftFromComposition(note).examination).toBe('Temp < 38');
    expect(finalizeNote(note).status).toBe('final');
  });
});
