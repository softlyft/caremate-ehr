import type { PatientSummarySectionConfig } from '@medplum/react';
import { DemographicsSection } from '@medplum/react';

/**
 * Profile details only. Allergies, problems, and visit findings belong on the visit,
 * not under the name in the chart sidebar.
 */
export const caremateSummarySections: PatientSummarySectionConfig[] = [DemographicsSection];
