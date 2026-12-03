import { Button, Group, Paper, Progress, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { normalizeErrorString } from '@medplum/core';
import { Loading, useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { loadDashboard, type DashboardStats, type RecentVisit } from './dashboardStats';

export function DashboardPage(): JSX.Element {
  const medplum = useMedplum();
  const [stats, setStats] = useState<DashboardStats | undefined>();
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    void loadDashboard(medplum, new Date())
      .then((loaded) => {
        if (active) {
          setStats(loaded);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(normalizeErrorString(loadError));
        }
      });
    return () => {
      active = false;
    };
  }, [medplum]);

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const peak = Math.max(...(stats?.workflows.map((workflow) => workflow.count) ?? [0]), 1);

  return (
    <Stack p="md" gap="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Clinic today</Title>
          <Text c="dimmed" size="sm">
            {today}
          </Text>
        </div>
        <Button component={Link} to="/onboarding">
          New patient
        </Button>
      </Group>

      {error && (
        <Text c="red" size="sm">
          {error}
        </Text>
      )}
      {!stats && !error && <Loading />}
      {stats && (
        <>
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
            <Stat label="Patients" value={stats.patients} hint="On the chart" />
            <Stat label="Visits today" value={stats.visitsToday} hint="Started today" />
            <Stat label="Open visits" value={stats.openVisits} hint="Arrived or in progress" />
            <Stat label="Finished today" value={stats.finishedToday} hint="Closed today" />
          </SimpleGrid>

          <Paper p="md" radius="md">
            <Title order={4}>Visits by workflow</Title>
            <Text c="dimmed" size="sm" mb="sm">
              {stats.workflowNote ?? 'Visits that started today.'}
            </Text>
            <Stack gap="sm">
              {stats.workflows.map((workflow) => (
                <div key={workflow.code}>
                  <Group justify="space-between" mb={4}>
                    <Text size="sm">{workflow.label}</Text>
                    <Text size="sm" fw={600}>
                      {workflow.count.toLocaleString()}
                    </Text>
                  </Group>
                  <Progress value={(workflow.count / peak) * 100} size="sm" />
                </div>
              ))}
            </Stack>
          </Paper>

          <Paper p="md" radius="md">
            <Title order={4} mb="sm">
              Recent visits
            </Title>
            {stats.recent.length === 0 ? (
              <Text c="dimmed" size="sm">
                No visits recorded yet.
              </Text>
            ) : (
              <Stack gap="xs">
                {stats.recent.map((visit) => (
                  <RecentVisitRow key={visit.id} visit={visit} />
                ))}
              </Stack>
            )}
          </Paper>
        </>
      )}
    </Stack>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint: string }): JSX.Element {
  return (
    <Paper p="md" radius="md">
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Title order={2}>{value.toLocaleString()}</Title>
      <Text size="xs" c="dimmed">
        {hint}
      </Text>
    </Paper>
  );
}

function RecentVisitRow({ visit }: { visit: RecentVisit }): JSX.Element {
  const detail = [visit.workflow, visit.reason || 'Visit', visit.status].join(' · ');
  const body = (
    <>
      <Text fw={600}>{visit.patientName}</Text>
      <Text size="sm" c="dimmed">
        {detail}
      </Text>
      <Text size="sm">{visit.when}</Text>
    </>
  );
  if (!visit.patientId) {
    return <div>{body}</div>;
  }
  return (
    <Paper
      component={Link}
      to={`/Patient/${visit.patientId}/visit/${visit.id}`}
      p="sm"
      radius="md"
      style={{ textDecoration: 'none', color: 'inherit' }}
    >
      {body}
    </Paper>
  );
}
