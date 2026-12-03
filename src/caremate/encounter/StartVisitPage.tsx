import { Alert, Button, Group, Select, Stack, Text, Textarea, Title } from '@mantine/core';
import { createReference, getReferenceString, normalizeErrorString } from '@medplum/core';
import type { Encounter } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { usePatient } from '../../hooks/usePatient';
import { buildWalkInEncounter, practitionerReference } from './visitModel';
import { VISIT_WORKFLOWS, visitWorkflow, type WorkflowCode } from './workflows';

export function VisitHome(): JSX.Element {
  const medplum = useMedplum();
  const patient = usePatient();
  const navigate = useNavigate();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!patient?.id) {
      return undefined;
    }
    let active = true;
    void medplum
      .searchResources('Encounter', {
        subject: getReferenceString(patient),
        status: 'arrived,triaged,in-progress',
        _sort: '-date',
        _count: '1',
      })
      .then((visits) => {
        if (!active) {
          return;
        }
        const openVisit = visits[0];
        if (openVisit?.id) {
          void navigate(`/Patient/${patient.id}/visit/${openVisit.id}`, { replace: true });
          return;
        }
        setChecked(true);
      })
      .catch(() => {
        if (active) {
          setChecked(true);
        }
      });
    return () => {
      active = false;
    };
  }, [medplum, navigate, patient]);

  if (!checked) {
    return (
      <Text p="md" c="dimmed">
        Opening the chart…
      </Text>
    );
  }

  return <StartVisitPage />;
}

export function StartVisitPage(): JSX.Element {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const patient = usePatient();
  const navigate = useNavigate();
  const [reason, setReason] = useState('');
  const [workflow, setWorkflow] = useState<WorkflowCode>('general');
  const [openVisit, setOpenVisit] = useState<Encounter | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!patient?.id) {
      return undefined;
    }
    let active = true;
    void medplum
      .searchResources('Encounter', {
        subject: getReferenceString(patient),
        status: 'arrived,triaged,in-progress',
        _sort: '-date',
        _count: '1',
      })
      .then((visits) => {
        if (active) {
          setOpenVisit(visits[0]);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [medplum, patient]);

  const start = async (): Promise<void> => {
    if (!patient?.id) {
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      const created = await medplum.createResource<Encounter>(
        buildWalkInEncounter({
          patient: createReference(patient),
          practitioner: practitionerReference(profile),
          reason,
          workflow,
          startedAt: new Date().toISOString(),
        })
      );
      await navigate(`/Patient/${patient.id}/visit/${created.id}`);
    } catch (saveError) {
      setError(normalizeErrorString(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack p="md" maw={720} gap="md">
      <div>
        <Title order={3}>Start a visit</Title>
        <Text c="dimmed" size="sm">
          This opens an outpatient visit for the patient who is here now. An appointment is not required.
        </Text>
      </div>
      {openVisit?.id && patient?.id && (
        <Alert color="yellow" title="A visit is already open">
          <Group justify="space-between" mt="xs">
            <Text size="sm">Continue that visit, or start another one if this is a separate attendance.</Text>
            <Button variant="default" onClick={() => void navigate(`/Patient/${patient.id}/visit/${openVisit.id}`)}>
              Continue visit
            </Button>
          </Group>
        </Alert>
      )}
      <Select
        label="Workflow"
        data={VISIT_WORKFLOWS.map((item) => ({ value: item.code, label: item.label }))}
        value={workflow}
        allowDeselect={false}
        onChange={(value) => setWorkflow((value as WorkflowCode) || 'general')}
      />
      <Text c="dimmed" size="sm">
        {visitWorkflow(workflow).guidance}
      </Text>
      <Textarea
        label="Reason for visit"
        description="Plain language is enough. A code can be added later."
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        minRows={2}
        autosize
      />
      {error && (
        <Alert color="red" title="The visit was not started">
          {error}
        </Alert>
      )}
      <Group justify="flex-end">
        <Button loading={saving} onClick={() => void start()}>
          Start visit
        </Button>
      </Group>
    </Stack>
  );
}
