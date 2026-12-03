import type { MedplumClient } from '@medplum/core';
import { formatHumanName, resolveId } from '@medplum/core';
import type { Bundle, Encounter, Patient } from '@medplum/fhirtypes';
import { VISIT_WORKFLOWS, visitWorkflow, workflowCode, type WorkflowCode } from '../encounter/workflows';

const OPEN_VISIT_STATUS = 'arrived,triaged,in-progress';

export interface WorkflowCount {
  code: WorkflowCode;
  label: string;
  count: number;
}

export interface RecentVisit {
  id: string;
  patientId?: string;
  patientName: string;
  workflow: string;
  status: string;
  when: string;
  reason: string;
}

export interface DashboardStats {
  patients: number;
  visitsToday: number;
  openVisits: number;
  finishedToday: number;
  workflows: WorkflowCount[];
  recent: RecentVisit[];
  workflowNote?: string;
}

export function localDayBounds(now: Date): { start: string; end: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function tallyWorkflows(encounters: Encounter[]): WorkflowCount[] {
  const counts = new Map<WorkflowCode, number>();
  for (const encounter of encounters) {
    const code = workflowCode(encounter);
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return VISIT_WORKFLOWS.map((workflow) => ({
    code: workflow.code,
    label: workflow.label,
    count: counts.get(workflow.code) ?? 0,
  }));
}

export function recentVisits(bundle: Bundle): RecentVisit[] {
  const patients = new Map<string, Patient>();
  for (const entry of bundle.entry ?? []) {
    const resource = entry.resource;
    if (resource?.resourceType === 'Patient' && resource.id) {
      patients.set(`Patient/${resource.id}`, resource);
    }
  }

  return encountersIn(bundle).flatMap((encounter) => {
    if (!encounter.id) {
      return [];
    }
    const patientId = resolveId(encounter.subject);
    const patient = encounter.subject?.reference ? patients.get(encounter.subject.reference) : undefined;
    const name = patient?.name?.[0] ? formatHumanName(patient.name[0]) : '';
    return [
      {
        id: encounter.id,
        patientId,
        patientName: name || encounter.subject?.display || 'Patient',
        workflow: visitWorkflow(workflowCode(encounter)).label,
        status: statusLabel(encounter.status),
        when: formatWhen(encounter.period?.start),
        reason: encounter.reasonCode?.[0]?.text?.trim() || '',
      },
    ];
  });
}

export async function loadDashboard(medplum: MedplumClient, now: Date): Promise<DashboardStats> {
  const { start, end } = localDayBounds(now);
  const today = [`ge${start}`, `lt${end}`];
  const [patients, visitsToday, openVisits, finishedToday, todayBundle, recentBundle] = await Promise.all([
    resourceCount(medplum, 'Patient'),
    resourceCount(medplum, 'Encounter', { date: today }),
    resourceCount(medplum, 'Encounter', { status: OPEN_VISIT_STATUS }),
    resourceCount(medplum, 'Encounter', { status: 'finished', date: today }),
    medplum.search('Encounter', toQuery({ date: today, _count: '200', _sort: '-date' })),
    medplum.search('Encounter', toQuery({ _count: '8', _sort: '-date', _include: 'Encounter:subject' })),
  ]);
  const classified = encountersIn(todayBundle);
  const reported = todayBundle.total ?? classified.length;
  return {
    patients,
    visitsToday,
    openVisits,
    finishedToday,
    workflows: tallyWorkflows(classified),
    recent: recentVisits(recentBundle),
    workflowNote:
      reported > classified.length ? 'Workflow counts include the latest 200 visits from today.' : undefined,
  };
}

async function resourceCount(
  medplum: MedplumClient,
  resourceType: 'Patient' | 'Encounter',
  query: Record<string, string | string[]> = {}
): Promise<number> {
  const bundle = await medplum.search(resourceType, toQuery({ ...query, _summary: 'count' }));
  return bundle.total ?? 0;
}

function toQuery(query: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item);
      }
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }
  return params;
}

function encountersIn(bundle: Bundle): Encounter[] {
  return (bundle.entry ?? []).flatMap((entry) =>
    entry.resource?.resourceType === 'Encounter' ? [entry.resource] : []
  );
}

function statusLabel(status: Encounter['status']): string {
  if (status === 'in-progress') {
    return 'In progress';
  }
  if (status === 'arrived') {
    return 'Arrived';
  }
  if (status === 'finished') {
    return 'Finished';
  }
  if (status === 'triaged') {
    return 'Triaged';
  }
  return status || 'Visit';
}

function formatWhen(start: string | undefined): string {
  if (!start) {
    return 'No start time';
  }
  const parsed = new Date(start);
  return Number.isNaN(parsed.getTime()) ? start : parsed.toLocaleString();
}
