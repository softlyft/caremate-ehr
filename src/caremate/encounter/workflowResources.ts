import type {
  Annotation,
  CodeableConcept,
  Encounter,
  Goal,
  Immunization,
  Observation,
  Patient,
  Practitioner,
  Reference,
} from '@medplum/fhirtypes';

const LOINC = 'http://loinc.org';
const UCUM = 'http://unitsofmeasure.org';

const EXAM: CodeableConcept = {
  coding: [
    {
      system: 'http://terminology.hl7.org/CodeSystem/observation-category',
      code: 'exam',
      display: 'Exam',
    },
  ],
};

export interface AntenatalDraft {
  gestationalAge: string;
  fundalHeight: string;
  fetalHeart: string;
}

export const emptyAntenatalDraft: AntenatalDraft = {
  gestationalAge: '',
  fundalHeight: '',
  fetalHeart: '',
};

const ANTENATAL_MEASUREMENTS: {
  key: keyof AntenatalDraft;
  label: string;
  loinc: string;
  unit: string;
  displayUnit: string;
}[] = [
  {
    key: 'gestationalAge',
    label: 'Gestational age',
    loinc: '18185-9',
    unit: 'wk',
    displayUnit: 'weeks',
  },
  { key: 'fundalHeight', label: 'Fundal height', loinc: '11881-0', unit: 'cm', displayUnit: 'cm' },
  { key: 'fetalHeart', label: 'Fetal heart rate', loinc: '55283-6', unit: '/min', displayUnit: 'bpm' },
];

export function buildImmunization(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  performer?: Reference<Practitioner>;
  vaccine: string;
  dose: string;
  nextDose: string;
  occurrence: string;
}): Immunization {
  const vaccine = input.vaccine.trim();
  if (!vaccine) {
    throw new Error('Enter the vaccine.');
  }
  const dose = doseNumber(input.dose);
  const nextDose = input.nextDose.trim();
  const note: Annotation[] | undefined = nextDose ? [{ text: `Next dose ${nextDose}` }] : undefined;
  return {
    resourceType: 'Immunization',
    status: 'completed',
    vaccineCode: { text: vaccine },
    patient: input.patient,
    encounter: input.encounter,
    occurrenceDateTime: input.occurrence,
    performer: input.performer ? [{ actor: input.performer }] : undefined,
    protocolApplied: dose ? [{ doseNumberPositiveInt: dose }] : undefined,
    note,
  };
}

export function immunizationSummary(immunization: Immunization): string {
  const name = immunization.vaccineCode?.text ?? immunization.vaccineCode?.coding?.[0]?.display ?? 'Vaccine';
  const dose = immunization.protocolApplied?.[0]?.doseNumberPositiveInt;
  const next = immunization.note?.[0]?.text;
  return [name, dose ? `dose ${dose}` : undefined, next].filter(Boolean).join(' · ');
}

export function buildAntenatalObservations(input: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  performer?: Reference<Practitioner>;
  draft: AntenatalDraft;
  effectiveDateTime: string;
}): Observation[] {
  const observations: Observation[] = [];
  for (const measurement of ANTENATAL_MEASUREMENTS) {
    const value = measurementValue(input.draft[measurement.key]);
    if (value === undefined) {
      continue;
    }
    observations.push({
      resourceType: 'Observation',
      status: 'final',
      category: [EXAM],
      code: {
        coding: [{ system: LOINC, code: measurement.loinc, display: measurement.label }],
        text: measurement.label,
      },
      subject: input.patient,
      encounter: input.encounter,
      performer: input.performer ? [input.performer] : undefined,
      effectiveDateTime: input.effectiveDateTime,
      valueQuantity: { value, unit: measurement.displayUnit, system: UCUM, code: measurement.unit },
    });
  }
  return observations;
}

export function buildGoal(input: {
  patient: Reference<Patient>;
  expressedBy?: Reference<Practitioner>;
  text: string;
  startDate: string;
}): Goal {
  const text = input.text.trim();
  if (!text) {
    throw new Error('Enter the goal.');
  }
  return {
    resourceType: 'Goal',
    lifecycleStatus: 'active',
    description: { text },
    subject: input.patient,
    expressedBy: input.expressedBy,
    startDate: input.startDate,
  };
}

function doseNumber(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (!/^\d+$/.test(trimmed) || Number(trimmed) <= 0) {
    throw new Error('Enter the dose number as a whole number.');
  }
  return Number(trimmed);
}

function measurementValue(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error('Enter measurements as numbers.');
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error('Enter measurements as numbers.');
  }
  return parsed;
}
