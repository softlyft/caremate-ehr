export type WorkflowImplementation = 'medplum' | 'caremate';

export const ehrFeatures = {
  patientRegistration: 'caremate',
  encounterWorkspace: 'caremate',
} as const satisfies Record<string, WorkflowImplementation>;
