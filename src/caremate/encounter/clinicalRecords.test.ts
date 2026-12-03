import { describe, expect, test } from 'vitest';
import {
  buildAllergy,
  buildCarePlan,
  buildDiagnosticReport,
  buildDocumentReference,
  buildImmunizationRecommendation,
  buildMedicationAdministration,
  buildMedicationRequest,
  buildMedicationStatement,
  buildProcedure,
  buildServiceRequest,
  recommendationSummary,
  sameEncounter,
  serviceRequestSummary,
} from './clinicalRecords';

const patient = { reference: 'Patient/patient-1' };
const encounter = { reference: 'Encounter/encounter-1' };
const author = { reference: 'Practitioner/practitioner-1' };

describe('clinical records', () => {
  test('records an allergy, medicines, an order and a result on the visit', () => {
    const allergy = buildAllergy({ patient, substance: ' Penicillin ', recordedDate: '2026-12-03' });
    const prescription = buildMedicationRequest({
      patient,
      encounter,
      requester: author,
      medicine: 'Amoxicillin',
      directions: '500 mg three times daily',
      authoredOn: '2026-12-03',
    });
    const taking = buildMedicationStatement({
      patient,
      encounter,
      medicine: 'Lisinopril',
      directions: '',
      effectiveDateTime: '2026-12-03T10:00:00.000Z',
    });
    const given = buildMedicationAdministration({
      patient,
      encounter,
      performer: author,
      medicine: 'Paracetamol',
      directions: '1 g',
      effectiveDateTime: '2026-12-03T10:00:00.000Z',
    });
    const order = buildServiceRequest({
      patient,
      encounter,
      requester: author,
      kind: 'laboratory',
      name: 'Malaria smear',
      authoredOn: '2026-12-03',
    });
    const result = buildDiagnosticReport({
      patient,
      encounter,
      name: 'Malaria smear',
      conclusion: 'Negative',
      issued: '2026-12-03T12:00:00.000Z',
      basedOn: { reference: 'ServiceRequest/order-1' },
    });

    expect(allergy.code).toEqual({ text: 'Penicillin' });
    expect(allergy.patient).toEqual(patient);
    expect(prescription.intent).toBe('order');
    expect(prescription.encounter).toEqual(encounter);
    expect(prescription.dosageInstruction?.[0]?.text).toBe('500 mg three times daily');
    expect(taking.dosage).toBeUndefined();
    expect(given.status).toBe('completed');
    expect(serviceRequestSummary(order)).toBe('Laboratory: Malaria smear');
    expect(result.basedOn).toEqual([{ reference: 'ServiceRequest/order-1' }]);
    expect(result.status).toBe('final');
  });

  test('records a procedure, a due vaccine, follow-up and a document without replacing the visit', () => {
    const procedure = buildProcedure({
      patient,
      encounter,
      performer: author,
      name: 'Wound dressing',
      performedDateTime: '2026-12-03T10:00:00.000Z',
    });
    const recommendation = buildImmunizationRecommendation({
      patient,
      vaccine: 'Tetanus toxoid',
      dueDate: '2027-06-01',
      date: '2026-12-03T10:00:00.000Z',
    });
    const followUp = buildCarePlan({
      patient,
      encounter,
      author,
      text: 'Review blood pressure in four weeks',
      created: '2026-12-03',
    });
    const document = buildDocumentReference({
      patient,
      encounter,
      author,
      title: 'Referral letter',
      attachment: { contentType: 'application/pdf', data: 'YQ==' },
      date: '2026-12-03T10:00:00.000Z',
    });

    expect(procedure.encounter).toEqual(encounter);
    expect(recommendationSummary(recommendation)).toBe('Tetanus toxoid due 2027-06-01');
    expect(followUp.description).toBe('Review blood pressure in four weeks');
    expect(document.context?.encounter).toEqual([encounter]);
    expect(document.content[0]?.attachment.title).toBe('Referral letter');
    expect(sameEncounter('Encounter/encounter-1', encounter)).toBe(true);
    expect(sameEncounter('Encounter/other', encounter)).toBe(false);
  });
});
