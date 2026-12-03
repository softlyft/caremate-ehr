import type { MedplumClient } from '@medplum/core';
import type { Bundle, Encounter } from '@medplum/fhirtypes';
import { describe, expect, test, vi } from 'vitest';
import { withWorkflow } from '../encounter/workflows';
import { loadDashboard, localDayBounds, recentVisits, tallyWorkflows } from './dashboardStats';

describe('dashboard stats', () => {
  test('counts visits by the workflow recorded on the encounter', () => {
    const consultation = withWorkflow(encounter('enc-1'), 'consultation');
    const immunisation = withWorkflow(encounter('enc-2'), 'immunisation');
    const unspecified = encounter('enc-3');

    expect(tallyWorkflows([consultation, immunisation, unspecified])).toEqual([
      { code: 'general', label: 'General', count: 1 },
      { code: 'consultation', label: 'General consultation', count: 1 },
      { code: 'immunisation', label: 'Immunisation', count: 1 },
      { code: 'antenatal', label: 'Antenatal care', count: 0 },
      { code: 'chronic', label: 'Chronic disease review', count: 0 },
    ]);
  });

  test('reads the patient included with a recent visit', () => {
    const bundle: Bundle = {
      resourceType: 'Bundle',
      type: 'searchset',
      entry: [
        { resource: withWorkflow({ ...encounter('enc-1'), reasonCode: [{ text: 'Fever' }] }, 'consultation') },
        {
          resource: {
            resourceType: 'Patient',
            id: 'patient-1',
            name: [{ given: ['Ada'], family: 'Okeke' }],
          },
        },
      ],
    };

    expect(recentVisits(bundle)).toEqual([
      expect.objectContaining({
        id: 'enc-1',
        patientId: 'patient-1',
        patientName: 'Ada Okeke',
        workflow: 'General consultation',
        reason: 'Fever',
        status: 'Finished',
      }),
    ]);
  });

  test('loads today and the open-visit counts from the chart', async () => {
    const now = new Date(2026, 11, 3, 15, 0, 0);
    const { start, end } = localDayBounds(now);
    const search = vi.fn(async (resourceType: string, query?: URLSearchParams) => {
      if (query?.get('_summary') === 'count') {
        const total = resourceType === 'Patient' ? 12 : query.get('status') === 'finished' ? 3 : 4;
        return { resourceType: 'Bundle', type: 'searchset', total };
      }
      if (query?.get('_include')) {
        return {
          resourceType: 'Bundle',
          type: 'searchset',
          entry: [{ resource: encounter('enc-1') }],
        };
      }
      return { resourceType: 'Bundle', type: 'searchset', total: 4, entry: [{ resource: encounter('enc-1') }] };
    });

    const stats = await loadDashboard({ search } as unknown as MedplumClient, now);

    expect(stats.patients).toBe(12);
    expect(stats.visitsToday).toBe(4);
    expect(stats.finishedToday).toBe(3);
    expect(stats.openVisits).toBe(4);
    expect(stats.workflows.find((workflow) => workflow.code === 'general')?.count).toBe(1);
    const queries = search.mock.calls.map((call) => (call[1] instanceof URLSearchParams ? call[1].toString() : ''));
    expect(
      queries.some((query) => query.includes('_summary=count') && query.includes(encodeURIComponent(`ge${start}`)))
    ).toBe(true);
    expect(
      queries.some((query) => query.includes('status=finished') && query.includes(encodeURIComponent(`lt${end}`)))
    ).toBe(true);
  });
});

function encounter(id: string): Encounter {
  return {
    resourceType: 'Encounter',
    id,
    status: 'finished',
    class: { code: 'AMB' },
    subject: { reference: 'Patient/patient-1' },
    period: { start: '2026-12-03T09:00:00.000Z' },
  };
}
