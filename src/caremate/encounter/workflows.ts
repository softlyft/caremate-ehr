import type { Encounter, Extension } from '@medplum/fhirtypes';

export const WORKFLOW_EXTENSION_URL = 'urn:caremate:extension:encounter-workflow';
export const WORKFLOW_SYSTEM = 'urn:caremate:workflow';

export const WORKFLOW_CODES = ['general', 'consultation', 'immunisation', 'antenatal', 'chronic'] as const;

export type WorkflowCode = (typeof WORKFLOW_CODES)[number];

export interface VisitWorkflow {
  code: WorkflowCode;
  label: string;
  guidance: string;
  problems: boolean;
  immunisation: boolean;
  antenatal: boolean;
  goal: boolean;
}

export const VISIT_WORKFLOWS: VisitWorkflow[] = [
  {
    code: 'general',
    label: 'General',
    guidance: 'Record the reason and whichever findings apply to this attendance.',
    problems: false,
    immunisation: false,
    antenatal: false,
    goal: false,
  },
  {
    code: 'consultation',
    label: 'General consultation',
    guidance: 'History, examination, assessment, diagnosis and plan.',
    problems: true,
    immunisation: false,
    antenatal: false,
    goal: false,
  },
  {
    code: 'immunisation',
    label: 'Immunisation',
    guidance: 'Review allergies, record the vaccine given, and note the next dose.',
    problems: false,
    immunisation: true,
    antenatal: false,
    goal: false,
  },
  {
    code: 'antenatal',
    label: 'Antenatal care',
    guidance: 'Maternal observations, pregnancy findings, assessment and follow-up.',
    problems: false,
    immunisation: false,
    antenatal: true,
    goal: false,
  },
  {
    code: 'chronic',
    label: 'Chronic disease review',
    guidance: 'Review ongoing problems and measurements, then record control and the next goal.',
    problems: true,
    immunisation: false,
    antenatal: false,
    goal: true,
  },
];

export function isWorkflowCode(value: string): value is WorkflowCode {
  return (WORKFLOW_CODES as readonly string[]).includes(value);
}

export function visitWorkflow(code: string | undefined): VisitWorkflow {
  return VISIT_WORKFLOWS.find((workflow) => workflow.code === code) ?? VISIT_WORKFLOWS[0];
}

export function workflowExtension(code: WorkflowCode = 'general'): Extension {
  const workflow = visitWorkflow(code);
  return {
    url: WORKFLOW_EXTENSION_URL,
    valueCodeableConcept: {
      coding: [{ system: WORKFLOW_SYSTEM, code: workflow.code, display: workflow.label }],
    },
  };
}

export function workflowCode(encounter: Encounter): WorkflowCode {
  const code = encounter.extension
    ?.find((extension) => extension.url === WORKFLOW_EXTENSION_URL)
    ?.valueCodeableConcept?.coding?.find((coding) => coding.system === WORKFLOW_SYSTEM)?.code;
  return code && isWorkflowCode(code) ? code : 'general';
}

export function withWorkflow(encounter: Encounter, code: WorkflowCode): Encounter {
  const extension = (encounter.extension ?? []).filter((item) => item.url !== WORKFLOW_EXTENSION_URL);
  return { ...encounter, extension: [...extension, workflowExtension(code)] };
}
