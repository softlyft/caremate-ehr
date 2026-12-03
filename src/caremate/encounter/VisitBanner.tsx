import { Button, Group, Text } from '@mantine/core';
import type { Encounter } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

export function VisitBanner({ patientId }: { patientId: string }): JSX.Element | null {
  const medplum = useMedplum();
  const navigate = useNavigate();
  const location = useLocation();
  const [openVisit, setOpenVisit] = useState<Encounter | undefined>();

  useEffect(() => {
    let active = true;
    void medplum
      .searchResources('Encounter', {
        subject: `Patient/${patientId}`,
        status: 'arrived,triaged,in-progress',
        _sort: '-date',
        _count: '1',
      })
      .then((visits) => {
        if (active) {
          setOpenVisit(visits[0]);
        }
      })
      .catch(() => {
        if (active) {
          setOpenVisit(undefined);
        }
      });
    return () => {
      active = false;
    };
  }, [medplum, patientId]);

  const chartPath = location.pathname.replace(/\/$/, '');
  if (
    chartPath.includes('/visit/') ||
    chartPath.endsWith('/Encounter') ||
    chartPath.includes('/Encounter/') ||
    /\/Patient\/[^/]+$/.test(chartPath)
  ) {
    return null;
  }

  const openVisitPath = openVisit?.id ? `/Patient/${patientId}/visit/${openVisit.id}` : undefined;

  return (
    <Group justify="space-between" px="md" py="sm">
      <Text size="sm" c="dimmed">
        {openVisitPath ? 'A visit is still open.' : 'Walk-in visits start from this chart.'}
      </Text>
      <Button
        size="sm"
        onClick={() => {
          void navigate(openVisitPath ?? `/Patient/${patientId}/visit/new`);
        }}
      >
        {openVisitPath ? 'Continue visit' : 'Start visit'}
      </Button>
    </Group>
  );
}
