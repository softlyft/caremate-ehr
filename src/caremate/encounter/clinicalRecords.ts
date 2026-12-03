import type {
  AllergyIntolerance,
  Attachment,
  CarePlan,
  CodeableConcept,
  DiagnosticReport,
  DocumentReference,
  Encounter,
  ImmunizationRecommendation,
  MedicationAdministration,
  MedicationRequest,
  MedicationStatement,
  Patient,
  Practitioner,
  Procedure,
  Reference,
  ServiceRequest,
} from '@medplum/fhirtypes';

const ALLERGY_CLINICAL = 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical';
const ALLERGY_VERIFICATION = 'http://terminology.hl7.org/CodeSystem/allergyintolerance-verification';
const SERVICE_CATEGORY = 'http://terminology.hl7.org/CodeSystem/servicerequest-category';
const LOINC = 'http://loinc.org';

export type OrderKind = 'laboratory' | 'imaging';

export function buildAllergy(input: {
  patient: Reference<Patient>;
  recorder?: Reference<Practitioner>;
  substance: string;
  recordedDate: string;
}): AllergyIntolerance {
  return {
    resourceType: 'AllergyIntolerance',
    clinicalStatus: { coding: [{ system: ALLERGY_CLINICAL, code: 'active', display: 'Active' }] },
    verificationStatus: { coding: [{ system: ALLERGY_VERIFICATION, code: 'confirmed', display: 'Confirmed' }] },
    code: { text: requiredText(input.substance, 'Enter the allergy.') },
    patient: input.patient,
    recordedDate: input.recordedDate,
    recorder: input.recorder,
  };
}

export function buildMedicationRequest(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  requester?: Reference<Practitioner>;
  medicine: string;
  directions: string;
  authoredOn: string;
}): MedicationRequest {
  return {
    resourceType: 'MedicationRequest',
    status: 'active',
    intent: 'order',
    medicationCodeableConcept: { text: requiredText(input.medicine, 'Enter the medicine.') },
    subject: input.patient,
    encounter: input.encounter,
    requester: input.requester,
    authoredOn: input.authoredOn,
    dosageInstruction: optionalText(input.directions) ? [{ text: input.directions.trim() }] : undefined,
  };
}

export function buildMedicationStatement(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  medicine: string;
  directions: string;
  effectiveDateTime: string;
}): MedicationStatement {
  return {
    resourceType: 'MedicationStatement',
    status: 'active',
    medicationCodeableConcept: { text: requiredText(input.medicine, 'Enter the medicine.') },
    subject: input.patient,
    context: input.encounter,
    effectiveDateTime: input.effectiveDateTime,
    dosage: optionalText(input.directions) ? [{ text: input.directions.trim() }] : undefined,
  };
}

export function buildMedicationAdministration(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  performer?: Reference<Practitioner>;
  medicine: string;
  directions: string;
  effectiveDateTime: string;
}): MedicationAdministration {
  return {
    resourceType: 'MedicationAdministration',
    status: 'completed',
    medicationCodeableConcept: { text: requiredText(input.medicine, 'Enter the medicine.') },
    subject: input.patient,
    context: input.encounter,
    effectiveDateTime: input.effectiveDateTime,
    performer: input.performer ? [{ actor: input.performer }] : undefined,
    dosage: optionalText(input.directions) ? { text: input.directions.trim() } : undefined,
  };
}

export function buildServiceRequest(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  requester?: Reference<Practitioner>;
  kind: OrderKind;
  name: string;
  authoredOn: string;
}): ServiceRequest {
  const category = input.kind === 'imaging' ? imagingCategory : laboratoryCategory;
  return {
    resourceType: 'ServiceRequest',
    status: 'active',
    intent: 'order',
    category: [category],
    code: { text: requiredText(input.name, 'Enter the order.') },
    subject: input.patient,
    encounter: input.encounter,
    requester: input.requester,
    authoredOn: input.authoredOn,
  };
}

export function buildDiagnosticReport(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  performer?: Reference<Practitioner>;
  name: string;
  conclusion: string;
  issued: string;
  basedOn?: Reference<ServiceRequest>;
}): DiagnosticReport {
  return {
    resourceType: 'DiagnosticReport',
    status: 'final',
    code: { text: requiredText(input.name, 'Enter the result.') },
    subject: input.patient,
    encounter: input.encounter,
    performer: input.performer ? [input.performer] : undefined,
    issued: input.issued,
    conclusion: requiredText(input.conclusion, 'Enter the conclusion.'),
    basedOn: input.basedOn ? [input.basedOn] : undefined,
  };
}

export function buildProcedure(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  performer?: Reference<Practitioner>;
  name: string;
  performedDateTime: string;
}): Procedure {
  return {
    resourceType: 'Procedure',
    status: 'completed',
    code: { text: requiredText(input.name, 'Enter the procedure.') },
    subject: input.patient,
    encounter: input.encounter,
    performedDateTime: input.performedDateTime,
    performer: input.performer ? [{ actor: input.performer }] : undefined,
  };
}

export function buildImmunizationRecommendation(input: {
  patient: Reference<Patient>;
  vaccine: string;
  dueDate: string;
  date: string;
}): ImmunizationRecommendation {
  const due = input.dueDate.trim();
  return {
    resourceType: 'ImmunizationRecommendation',
    patient: input.patient,
    date: input.date,
    recommendation: [
      {
        forecastStatus: {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/immunization-recommendation-status',
              code: 'due',
              display: 'Due',
            },
          ],
        },
        vaccineCode: [{ text: requiredText(input.vaccine, 'Enter the vaccine.') }],
        dateCriterion: due
          ? [
              {
                code: {
                  coding: [{ system: LOINC, code: '30980-7', display: 'Date vaccine due' }],
                  text: 'Date vaccine due',
                },
                value: `${due}T00:00:00.000Z`,
              },
            ]
          : undefined,
      },
    ],
  };
}

export function buildCarePlan(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  author?: Reference<Practitioner>;
  text: string;
  created: string;
}): CarePlan {
  return {
    resourceType: 'CarePlan',
    status: 'active',
    intent: 'plan',
    subject: input.patient,
    encounter: input.encounter,
    author: input.author,
    created: input.created,
    description: requiredText(input.text, 'Enter the follow-up.'),
  };
}

export function buildDocumentReference(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  author?: Reference<Practitioner>;
  title: string;
  attachment: Attachment;
  date: string;
}): DocumentReference {
  const title = requiredText(input.title, 'Enter a title for the document.');
  return {
    resourceType: 'DocumentReference',
    status: 'current',
    subject: input.patient,
    date: input.date,
    author: input.author ? [input.author] : undefined,
    description: title,
    context: { encounter: [input.encounter] },
    content: [{ attachment: { ...input.attachment, title: input.attachment.title || title } }],
  };
}

export function allergySummary(allergy: AllergyIntolerance): string {
  return codeText(allergy.code) || 'Allergy';
}

export function medicationRequestSummary(request: MedicationRequest): string {
  return medicineLine(codeText(request.medicationCodeableConcept), request.dosageInstruction?.[0]?.text);
}

export function medicationStatementSummary(statement: MedicationStatement): string {
  return medicineLine(codeText(statement.medicationCodeableConcept), statement.dosage?.[0]?.text);
}

export function medicationAdministrationSummary(administration: MedicationAdministration): string {
  return medicineLine(codeText(administration.medicationCodeableConcept), administration.dosage?.text);
}

export function serviceRequestSummary(request: ServiceRequest): string {
  const kind = request.category?.[0]?.coding?.[0]?.code === 'imaging' ? 'Imaging' : 'Laboratory';
  return `${kind}: ${codeText(request.code) || 'Order'}`;
}

export function diagnosticReportSummary(report: DiagnosticReport): string {
  const name = codeText(report.code) || 'Result';
  return report.conclusion ? `${name}: ${report.conclusion}` : name;
}

export function procedureSummary(procedure: Procedure): string {
  return codeText(procedure.code) || 'Procedure';
}

export function recommendationSummary(recommendation: ImmunizationRecommendation): string {
  const item = recommendation.recommendation?.[0];
  const vaccine = codeText(item?.vaccineCode?.[0]) || 'Vaccine';
  const due = item?.dateCriterion?.[0]?.value?.slice(0, 10);
  return due ? `${vaccine} due ${due}` : vaccine;
}

export function carePlanSummary(plan: CarePlan): string {
  return plan.description || plan.title || 'Follow-up';
}

export function documentSummary(document: DocumentReference): string {
  return document.description || document.content?.[0]?.attachment?.title || 'Document';
}

export function sameEncounter(reference: string | undefined, encounter: Reference<Encounter>): boolean {
  const expected = encounter.reference;
  if (!reference || !expected) {
    return false;
  }
  return reference === expected || reference.endsWith(`/${expected}`);
}

const laboratoryCategory: CodeableConcept = {
  coding: [{ system: SERVICE_CATEGORY, code: 'laboratory', display: 'Laboratory procedure' }],
};

const imagingCategory: CodeableConcept = {
  coding: [{ system: SERVICE_CATEGORY, code: 'imaging', display: 'Imaging' }],
};

function medicineLine(name: string, directions: string | undefined): string {
  const label = name || 'Medicine';
  return directions?.trim() ? `${label} — ${directions.trim()}` : label;
}

function codeText(code: CodeableConcept | undefined): string {
  return code?.text || code?.coding?.[0]?.display || '';
}

function requiredText(value: string, message: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(message);
  }
  return trimmed;
}

function optionalText(value: string): boolean {
  return value.trim().length > 0;
}
