import { Badge, Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { getReferenceString, normalizeErrorString } from '@medplum/core';
import type { Encounter } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { usePatient } from '../../hooks/usePatient';
import { reasonText } from './visitModel';
import { visitWorkflow, workflowCode } from './workflows';

export function EncounterListPage(): JSX.Element {
  const medplum = useMedplum();
  const patient = usePatient();
  const navigate = useNavigate();
  const [visits, setVisits] = useState<Encounter[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!patient?.id) {
      return undefined;
    }
    let active = true;
    void medplum
      .searchResources('Encounter', {
        subject: getReferenceString(patient),
        _sort: '-date',
        _count: '50',
      })
      .then((found) => {
        if (active) {
          setVisits(found);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(normalizeErrorString(loadError));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [medplum, patient]);

  return (
    <Stack p="md" gap="md" maw={720}>
      <Group justify="space-between">
        <Title order={3}>Encounter</Title>
        <Button onClick={() => patient?.id && void navigate(`/Patient/${patient.id}/visit/new`)}>Start visit</Button>
      </Group>
      {error && (
        <Text c="red" size="sm">
          {error}
        </Text>
      )}
      {loading && (
        <Text c="dimmed" size="sm">
          Opening encounters…
        </Text>
      )}
      {!loading && visits.length === 0 && (
        <Text c="dimmed" size="sm">
          No encounter has been started for this patient.
        </Text>
      )}
      {visits.map((visit) => (
        <Paper
          key={visit.id}
          withBorder
          p="md"
          radius="md"
          component="button"
          type="button"
          onClick={() => patient?.id && visit.id && void navigate(`/Patient/${patient.id}/visit/${visit.id}`)}
          style={{ textAlign: 'left', cursor: 'pointer', background: 'transparent' }}
        >
          <Group justify="space-between">
            <div>
              <Text fw={600}>{reasonText(visit) || 'General visit'}</Text>
              <Text c="dimmed" size="sm">
                {visitWorkflow(workflowCode(visit)).label}
                {' · '}
                {visit.period?.start ? new Date(visit.period.start).toLocaleString() : 'No start time'}
              </Text>
            </div>
            <Badge variant="light">{statusLabel(visit.status)}</Badge>
          </Group>
        </Paper>
      ))}
    </Stack>
  );
}

export function EncounterRedirect(): JSX.Element | null {
  const { patientId, encounterId } = useParams();
  if (!patientId || !encounterId) {
    return null;
  }
  return <Navigate to={`/Patient/${patientId}/visit/${encounterId}`} replace />;
}

function statusLabel(status: Encounter['status']): string {
  if (status === 'arrived') {
    return 'Arrived';
  }
  if (status === 'in-progress') {
    return 'In consultation';
  }
  if (status === 'finished') {
    return 'Finished';
  }
  return status;
}
