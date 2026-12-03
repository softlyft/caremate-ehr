import type {
  CodeableConcept,
  Composition,
  Condition,
  Encounter,
  Observation,
  ObservationComponent,
  Patient,
  Practitioner,
  Reference,
  Resource,
} from '@medplum/fhirtypes';
import { workflowExtension, type WorkflowCode } from './workflows';

/**
 * General outpatient visit for a walk-in clinic.
 * Encounter.status is only the clinical visit: arrived, in-progress, finished.
 * A reception queue is a later Task workflow and is not stored on the Encounter.
 * The selected template is the encounter-workflow extension, never Encounter.type.
 */
export { WORKFLOW_EXTENSION_URL, WORKFLOW_SYSTEM } from './workflows';

const LOINC = 'http://loinc.org';
const UCUM = 'http://unitsofmeasure.org';
const CONDITION_CLINICAL = 'http://terminology.hl7.org/CodeSystem/condition-clinical';
const CONDITION_VERIFICATION = 'http://terminology.hl7.org/CodeSystem/condition-ver-status';
const CONDITION_CATEGORY = 'http://terminology.hl7.org/CodeSystem/condition-category';

export const AMBULATORY_CLASS = {
  system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
  code: 'AMB',
  display: 'ambulatory',
} as const;

const VITAL_SIGNS: CodeableConcept = {
  coding: [
    {
      system: 'http://terminology.hl7.org/CodeSystem/observation-category',
      code: 'vital-signs',
      display: 'Vital Signs',
    },
  ],
};

export interface VitalDraft {
  systolic: string;
  diastolic: string;
  pulse: string;
  temperature: string;
  weight: string;
  height: string;
  oxygen: string;
  glucose: string;
}

export const emptyVitalDraft: VitalDraft = {
  systolic: '',
  diastolic: '',
  pulse: '',
  temperature: '',
  weight: '',
  height: '',
  oxygen: '',
  glucose: '',
};

export interface NoteDraft {
  history: string;
  examination: string;
  assessment: string;
  plan: string;
}

export const emptyNoteDraft: NoteDraft = {
  history: '',
  examination: '',
  assessment: '',
  plan: '',
};

const NOTE_SECTIONS: { key: keyof NoteDraft; title: string; code: string; display: string }[] = [
  { key: 'history', title: 'History', code: '10164-2', display: 'History of present illness' },
  { key: 'examination', title: 'Examination', code: '29545-1', display: 'Physical findings' },
  { key: 'assessment', title: 'Assessment', code: '51848-0', display: 'Evaluation note' },
  { key: 'plan', title: 'Plan', code: '18776-5', display: 'Plan of care' },
];

interface Measurement {
  label: string;
  loinc: string;
  unit: string;
  displayUnit: string;
}

const SINGLE_VITALS: { key: keyof VitalDraft; measurement: Measurement }[] = [
  { key: 'pulse', measurement: { label: 'Pulse', loinc: '8867-4', unit: '/min', displayUnit: 'bpm' } },
  {
    key: 'temperature',
    measurement: { label: 'Temperature', loinc: '8310-5', unit: 'Cel', displayUnit: '°C' },
  },
  { key: 'weight', measurement: { label: 'Weight', loinc: '29463-7', unit: 'kg', displayUnit: 'kg' } },
  { key: 'height', measurement: { label: 'Height', loinc: '8302-2', unit: 'cm', displayUnit: 'cm' } },
  {
    key: 'oxygen',
    measurement: { label: 'Oxygen saturation', loinc: '2708-6', unit: '%', displayUnit: '%' },
  },
  {
    key: 'glucose',
    measurement: { label: 'Random blood glucose', loinc: '2339-0', unit: 'mg/dL', displayUnit: 'mg/dL' },
  },
];

export function practitionerReference(profile: Resource | undefined): Reference<Practitioner> | undefined {
  if (profile?.resourceType !== 'Practitioner' || !profile.id) {
    return undefined;
  }
  return { reference: `Practitioner/${profile.id}` };
}

export function buildWalkInEncounter(input: {
  patient: Reference<Patient>;
  practitioner?: Reference<Practitioner>;
  reason: string;
  startedAt: string;
  workflow?: WorkflowCode;
}): Encounter {
  const reason = input.reason.trim();
  return {
    resourceType: 'Encounter',
    status: 'arrived',
    class: AMBULATORY_CLASS,
    subject: input.patient,
    period: { start: input.startedAt },
    participant: input.practitioner ? [{ individual: input.practitioner }] : undefined,
    reasonCode: reason ? [{ text: reason }] : undefined,
    extension: [workflowExtension(input.workflow ?? 'general')],
  };
}

export function withReason(encounter: Encounter, reason: string): Encounter {
  const text = reason.trim();
  return { ...encounter, reasonCode: text ? [{ text }] : undefined };
}

export function reasonText(encounter: Encounter): string {
  return encounter.reasonCode?.find((reason) => reason.text)?.text ?? '';
}

export function visitIsOpen(encounter: Encounter): boolean {
  return encounter.status === 'arrived' || encounter.status === 'triaged' || encounter.status === 'in-progress';
}

export function beginConsultation(encounter: Encounter): Encounter {
  if (encounter.status !== 'arrived' && encounter.status !== 'triaged') {
    return encounter;
  }
  return { ...encounter, status: 'in-progress' };
}

export function finishVisit(encounter: Encounter, endedAt: string): Encounter {
  if (!visitIsOpen(encounter)) {
    return encounter;
  }
  return {
    ...encounter,
    status: 'finished',
    period: { start: encounter.period?.start, end: endedAt },
  };
}

export function withDiagnosis(encounter: Encounter, conditionId: string): Encounter {
  const reference = `Condition/${conditionId}`;
  if (encounter.diagnosis?.some((item) => item.condition.reference === reference)) {
    return encounter;
  }
  return {
    ...encounter,
    diagnosis: [...(encounter.diagnosis ?? []), { condition: { reference } }],
  };
}

export function buildVitalObservations(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  performer?: Reference<Practitioner>;
  draft: VitalDraft;
  effectiveDateTime: string;
}): Observation[] {
  const observations: Observation[] = [];
  const pressure = bloodPressure(input);
  if (pressure) {
    observations.push(pressure);
  }
  for (const vital of SINGLE_VITALS) {
    const value = measurement(input.draft[vital.key]);
    if (value === undefined) {
      continue;
    }
    observations.push(quantityObservation(vital.measurement, value, input));
  }
  return observations;
}

export function buildDiagnosis(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  recorder?: Reference<Practitioner>;
  text: string;
  ongoing: boolean;
  recordedDate: string;
}): Condition {
  const text = input.text.trim();
  if (!text) {
    throw new Error('Enter the diagnosis.');
  }
  const categories = [category('encounter-diagnosis', 'Encounter Diagnosis')];
  if (input.ongoing) {
    categories.push(category('problem-list-item', 'Problem List Item'));
  }
  return {
    resourceType: 'Condition',
    clinicalStatus: {
      coding: [{ system: CONDITION_CLINICAL, code: 'active', display: 'Active' }],
    },
    verificationStatus: {
      coding: [{ system: CONDITION_VERIFICATION, code: 'confirmed', display: 'Confirmed' }],
    },
    category: categories,
    code: { text },
    subject: input.patient,
    encounter: input.encounter,
    recordedDate: input.recordedDate,
    recorder: input.recorder,
  };
}

export function buildVisitNote(input: {
  existing?: Composition;
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  author: Reference<Practitioner>;
  draft: NoteDraft;
  date: string;
}): Composition {
  const section = NOTE_SECTIONS.flatMap((item) => {
    const text = input.draft[item.key].trim();
    if (!text) {
      return [];
    }
    return [
      {
        title: item.title,
        code: { coding: [{ system: LOINC, code: item.code, display: item.display }] },
        text: { status: 'generated' as const, div: narrativeDiv(text) },
      },
    ];
  });
  if (section.length === 0) {
    throw new Error('Write a history, examination, assessment, or plan.');
  }
  return {
    ...input.existing,
    resourceType: 'Composition',
    status: input.existing?.status === 'final' ? 'final' : 'preliminary',
    type: {
      coding: [{ system: LOINC, code: '11506-3', display: 'Progress note' }],
      text: 'Visit note',
    },
    subject: input.patient,
    encounter: input.encounter,
    date: input.date,
    author: [input.author],
    title: 'Visit note',
    section,
  };
}

export function noteDraftFromComposition(composition: Composition | undefined): NoteDraft {
  const draft = { ...emptyNoteDraft };
  if (!composition?.section) {
    return draft;
  }
  for (const item of NOTE_SECTIONS) {
    const section = composition.section.find((candidate) =>
      candidate.code?.coding?.some((coding) => coding.system === LOINC && coding.code === item.code)
    );
    draft[item.key] = narrativeText(section?.text?.div);
  }
  return draft;
}

export function finalizeNote(composition: Composition): Composition {
  if (composition.status === 'final' || composition.status === 'amended') {
    return composition;
  }
  return { ...composition, status: 'final' };
}

export function observationSummary(observation: Observation): string {
  if (observation.component?.length) {
    const parts = observation.component.map((component) => componentText(component));
    return `Blood pressure ${parts.join(' / ')}`;
  }
  const label = observation.code?.text ?? observation.code?.coding?.[0]?.display ?? 'Observation';
  const quantity = observation.valueQuantity;
  if (!quantity) {
    return label;
  }
  return `${label} ${quantity.value ?? ''} ${quantity.unit ?? ''}`.trim();
}

export function conditionSummary(condition: Condition): string {
  return condition.code?.text ?? condition.code?.coding?.[0]?.display ?? 'Diagnosis';
}

function bloodPressure(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  performer?: Reference<Practitioner>;
  draft: VitalDraft;
  effectiveDateTime: string;
}): Observation | undefined {
  const systolic = measurement(input.draft.systolic);
  const diastolic = measurement(input.draft.diastolic);
  if (systolic === undefined && diastolic === undefined) {
    return undefined;
  }
  const component: ObservationComponent[] = [];
  if (systolic !== undefined) {
    component.push(pressureComponent('8480-6', 'Systolic blood pressure', systolic));
  }
  if (diastolic !== undefined) {
    component.push(pressureComponent('8462-4', 'Diastolic blood pressure', diastolic));
  }
  return {
    resourceType: 'Observation',
    status: 'final',
    category: [VITAL_SIGNS],
    code: {
      coding: [{ system: LOINC, code: '85354-9', display: 'Blood pressure panel' }],
      text: 'Blood pressure',
    },
    subject: input.patient,
    encounter: input.encounter,
    performer: input.performer ? [input.performer] : undefined,
    effectiveDateTime: input.effectiveDateTime,
    component,
  };
}

function pressureComponent(loinc: string, label: string, value: number): ObservationComponent {
  return {
    code: { coding: [{ system: LOINC, code: loinc, display: label }], text: label },
    valueQuantity: { value, unit: 'mmHg', system: UCUM, code: 'mm[Hg]' },
  };
}

function quantityObservation(
  measurementDefinition: Measurement,
  value: number,
  input: {
    patient: Reference<Patient>;
    encounter: Reference<Encounter>;
    performer?: Reference<Practitioner>;
    effectiveDateTime: string;
  }
): Observation {
  return {
    resourceType: 'Observation',
    status: 'final',
    category: [VITAL_SIGNS],
    code: {
      coding: [{ system: LOINC, code: measurementDefinition.loinc, display: measurementDefinition.label }],
      text: measurementDefinition.label,
    },
    subject: input.patient,
    encounter: input.encounter,
    performer: input.performer ? [input.performer] : undefined,
    effectiveDateTime: input.effectiveDateTime,
    valueQuantity: {
      value,
      unit: measurementDefinition.displayUnit,
      system: UCUM,
      code: measurementDefinition.unit,
    },
  };
}

function measurement(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error('Enter vital signs as numbers.');
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error('Enter vital signs as numbers.');
  }
  return parsed;
}

function category(code: string, display: string): CodeableConcept {
  return { coding: [{ system: CONDITION_CATEGORY, code, display }] };
}

function componentText(component: ObservationComponent): string {
  const quantity = component.valueQuantity;
  return `${quantity?.value ?? ''} ${quantity?.unit ?? ''}`.trim();
}

function narrativeDiv(text: string): string {
  const lines = text.split('\n').map((line) => escapeXml(line));
  return `<div xmlns="http://www.w3.org/1999/xhtml">${lines.join('<br/>')}</div>`;
}

function narrativeText(div: string | undefined): string {
  if (!div) {
    return '';
  }
  const inner = div.replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '');
  return unescapeXml(inner.replace(/<br\s*\/?>/gi, '\n')).trim();
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function unescapeXml(value: string): string {
  return value
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');
}
