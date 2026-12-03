import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { getReferenceString, normalizeErrorString } from '@medplum/core';
import type { Composition, Condition, Encounter, Goal, Immunization, Observation } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react';
import type { JSX, ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { usePatient } from '../../hooks/usePatient';
import { ClinicalCatalogue } from './ClinicalCatalogue';
import {
  beginConsultation,
  buildDiagnosis,
  buildVisitNote,
  buildVitalObservations,
  conditionSummary,
  emptyNoteDraft,
  emptyVitalDraft,
  finalizeNote,
  finishVisit,
  noteDraftFromComposition,
  observationSummary,
  practitionerReference,
  reasonText,
  visitIsOpen,
  withDiagnosis,
  withReason,
  type NoteDraft,
  type VitalDraft,
} from './visitModel';
import {
  buildAntenatalObservations,
  buildGoal,
  buildImmunization,
  emptyAntenatalDraft,
  immunizationSummary,
  type AntenatalDraft,
} from './workflowResources';
import { VISIT_WORKFLOWS, visitWorkflow, withWorkflow, workflowCode, type WorkflowCode } from './workflows';

export function VisitWorkspace(): JSX.Element {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const patient = usePatient();
  const { encounterId } = useParams();
  const [encounter, setEncounter] = useState<Encounter | undefined>();
  const [observations, setObservations] = useState<Observation[]>([]);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [problems, setProblems] = useState<Condition[]>([]);
  const [note, setNote] = useState<Composition | undefined>();
  const [immunizations, setImmunizations] = useState<Immunization[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reason, setReason] = useState('');
  const [vaccine, setVaccine] = useState('');
  const [dose, setDose] = useState('');
  const [nextDose, setNextDose] = useState('');
  const [antenatal, setAntenatal] = useState<AntenatalDraft>(emptyAntenatalDraft);
  const [goalText, setGoalText] = useState('');
  const [vitals, setVitals] = useState<VitalDraft>(emptyVitalDraft);
  const [diagnosis, setDiagnosis] = useState('');
  const [ongoing, setOngoing] = useState(false);
  const [noteDraft, setNoteDraft] = useState<NoteDraft>(emptyNoteDraft);
  const [error, setError] = useState<string | undefined>();
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async (): Promise<void> => {
    if (!patient?.id || !encounterId) {
      return;
    }
    const loaded = await medplum.readResource('Encounter', encounterId);
    if (loaded.subject?.reference !== getReferenceString(patient)) {
      throw new Error('This visit belongs to another chart.');
    }
    const reference = getReferenceString(loaded);
    const patientReference = getReferenceString(patient);
    const [visitObservations, visitConditions, visitNotes, knownProblems, visitImmunizations, knownGoals] =
      await Promise.all([
        medplum.searchResources('Observation', { encounter: reference, _sort: '-date', _count: '50' }),
        medplum.searchResources('Condition', { encounter: reference, _count: '50' }),
        medplum.searchResources('Composition', { encounter: reference, _count: '1' }),
        medplum.searchResources('Condition', {
          subject: patientReference,
          category: 'problem-list-item',
          _count: '20',
        }),
        medplum.searchResources('Immunization', { patient: patientReference, encounter: reference, _count: '20' }),
        medplum.searchResources('Goal', { patient: patientReference, _count: '20' }),
      ]);
    setEncounter(loaded);
    setReason(reasonText(loaded));
    setObservations(visitObservations);
    setConditions(visitConditions);
    setProblems(knownProblems);
    setNote(visitNotes[0]);
    setNoteDraft(noteDraftFromComposition(visitNotes[0]));
    setImmunizations(visitImmunizations);
    setGoals(knownGoals);
  }, [encounterId, medplum, patient]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void reload()
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'The visit could not be opened.');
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
  }, [reload]);

  const save = async (action: () => Promise<void>): Promise<void> => {
    setError(undefined);
    try {
      await action();
      await reload();
    } catch (saveError) {
      setError(normalizeErrorString(saveError));
    }
  };

  if (loading || !patient?.id) {
    return (
      <Text p="md" c="dimmed">
        Opening the visit…
      </Text>
    );
  }

  if (!encounter?.id) {
    return (
      <Alert m="md" color="red" title="The visit could not be opened">
        {error ?? 'This visit is not on the chart.'}
      </Alert>
    );
  }

  const open = visitIsOpen(encounter);
  const patientRef = { reference: getReferenceString(patient) };
  const encounterRef = { reference: getReferenceString(encounter) };
  const author = practitionerReference(profile);
  const workflow = visitWorkflow(workflowCode(encounter));
  const pregnancyFindings = observations.filter((observation) => hasCategory(observation, 'exam'));
  const vitalSigns = observations.filter((observation) => !hasCategory(observation, 'exam'));

  return (
    <Stack p="md" gap="lg" maw={860}>
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={3}>{workflow.label}</Title>
          <Text c="dimmed" size="sm">
            {workflow.guidance}
          </Text>
          <Text c="dimmed" size="sm">
            {encounter.period?.start ? new Date(encounter.period.start).toLocaleString() : 'Visit'}
          </Text>
          {open && (
            <Select
              label="Workflow"
              data={VISIT_WORKFLOWS.map((item) => ({ value: item.code, label: item.label }))}
              value={workflow.code}
              allowDeselect={false}
              onChange={(value) => {
                if (!value) {
                  return;
                }
                void save(() => updateEncounter(medplum, withWorkflow(encounter, value as WorkflowCode), setEncounter));
              }}
            />
          )}
        </div>
        <Badge variant="light" color={encounter.status === 'finished' ? 'gray' : 'blue'}>
          {statusLabel(encounter.status)}
        </Badge>
      </Group>

      {error && (
        <Alert color="red" title="Not saved">
          {error}
        </Alert>
      )}

      {!open && (
        <Alert color="gray" title="This visit is finished">
          Start a new visit to record another attendance. Pending results stay on the chart.
        </Alert>
      )}

      <Section title="Reason">
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.currentTarget.value)}
          disabled={!open}
          minRows={2}
          autosize
        />
        {open && (
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={() => void save(() => saveReason(medplum, encounter, reason, setEncounter))}
            >
              Save reason
            </Button>
          </Group>
        )}
      </Section>

      <ClinicalCatalogue patient={patientRef} encounter={encounterRef} author={author} open={open} />

      {(workflow.problems || problems.length > 0) && (
        <Section title="Ongoing problems">
          {problems.length === 0 && (
            <Text c="dimmed" size="sm">
              No ongoing problems on this chart.
            </Text>
          )}
          {problems.map((problem) => (
            <Text key={problem.id}>{conditionSummary(problem)}</Text>
          ))}
        </Section>
      )}

      <Section title="Vital signs">
        {vitalSigns.map((observation) => (
          <Text key={observation.id}>{observationSummary(observation)}</Text>
        ))}
        {vitalSigns.length === 0 && (
          <Text c="dimmed" size="sm">
            No vital signs recorded for this visit.
          </Text>
        )}
        {open && (
          <>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <VitalField label="Systolic (mmHg)" field="systolic" draft={vitals} onChange={setVitals} />
              <VitalField label="Diastolic (mmHg)" field="diastolic" draft={vitals} onChange={setVitals} />
              <VitalField label="Pulse (bpm)" field="pulse" draft={vitals} onChange={setVitals} />
              <VitalField label="Temperature (°C)" field="temperature" draft={vitals} onChange={setVitals} />
              <VitalField label="Weight (kg)" field="weight" draft={vitals} onChange={setVitals} />
              <VitalField label="Height (cm)" field="height" draft={vitals} onChange={setVitals} />
              <VitalField label="Oxygen saturation (%)" field="oxygen" draft={vitals} onChange={setVitals} />
              <VitalField label="Random blood glucose (mg/dL)" field="glucose" draft={vitals} onChange={setVitals} />
            </SimpleGrid>
            <Group justify="flex-end">
              <Button
                onClick={() =>
                  void save(async () => {
                    const created = buildVitalObservations({
                      patient: patientRef,
                      encounter: encounterRef,
                      performer: author,
                      draft: vitals,
                      effectiveDateTime: new Date().toISOString(),
                    });
                    if (created.length === 0) {
                      throw new Error('Enter at least one vital sign.');
                    }
                    await Promise.all(created.map((observation) => medplum.createResource(observation)));
                    setVitals(emptyVitalDraft);
                  })
                }
              >
                Save vital signs
              </Button>
            </Group>
          </>
        )}
      </Section>

      {(workflow.immunisation || immunizations.length > 0) && (
        <Section title="Immunisation">
          {immunizations.map((immunization) => (
            <Text key={immunization.id}>{immunizationSummary(immunization)}</Text>
          ))}
          {open && (
            <>
              <TextInput label="Vaccine" value={vaccine} onChange={(event) => setVaccine(event.currentTarget.value)} />
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <TextInput label="Dose number" value={dose} onChange={(event) => setDose(event.currentTarget.value)} />
                <TextInput
                  label="Next dose"
                  type="date"
                  value={nextDose}
                  onChange={(event) => setNextDose(event.currentTarget.value)}
                />
              </SimpleGrid>
              <Group justify="flex-end">
                <Button
                  onClick={() =>
                    void save(async () => {
                      await medplum.createResource(
                        buildImmunization({
                          patient: patientRef,
                          encounter: encounterRef,
                          performer: author,
                          vaccine,
                          dose,
                          nextDose,
                          occurrence: new Date().toISOString(),
                        })
                      );
                      setVaccine('');
                      setDose('');
                      setNextDose('');
                    })
                  }
                >
                  Save vaccine
                </Button>
              </Group>
            </>
          )}
        </Section>
      )}

      {(workflow.antenatal || pregnancyFindings.length > 0) && (
        <Section title="Pregnancy">
          {pregnancyFindings.map((observation) => (
            <Text key={observation.id}>{observationSummary(observation)}</Text>
          ))}
          {open && (
            <>
              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <TextInput
                  label="Gestational age (weeks)"
                  value={antenatal.gestationalAge}
                  onChange={(event) => setAntenatal({ ...antenatal, gestationalAge: event.currentTarget.value })}
                />
                <TextInput
                  label="Fundal height (cm)"
                  value={antenatal.fundalHeight}
                  onChange={(event) => setAntenatal({ ...antenatal, fundalHeight: event.currentTarget.value })}
                />
                <TextInput
                  label="Fetal heart rate (bpm)"
                  value={antenatal.fetalHeart}
                  onChange={(event) => setAntenatal({ ...antenatal, fetalHeart: event.currentTarget.value })}
                />
              </SimpleGrid>
              <Group justify="flex-end">
                <Button
                  onClick={() =>
                    void save(async () => {
                      const created = buildAntenatalObservations({
                        patient: patientRef,
                        encounter: encounterRef,
                        performer: author,
                        draft: antenatal,
                        effectiveDateTime: new Date().toISOString(),
                      });
                      if (created.length === 0) {
                        throw new Error('Enter a pregnancy finding.');
                      }
                      await Promise.all(created.map((observation) => medplum.createResource(observation)));
                      setAntenatal(emptyAntenatalDraft);
                    })
                  }
                >
                  Save pregnancy findings
                </Button>
              </Group>
            </>
          )}
        </Section>
      )}

      <Section title="Diagnosis">
        {conditions.map((condition) => (
          <Text key={condition.id}>{conditionSummary(condition)}</Text>
        ))}
        {conditions.length === 0 && (
          <Text c="dimmed" size="sm">
            No diagnosis recorded for this visit.
          </Text>
        )}
        {open && (
          <>
            <TextInput
              label="Diagnosis"
              description="Plain language is enough."
              value={diagnosis}
              onChange={(event) => setDiagnosis(event.currentTarget.value)}
            />
            <Checkbox
              label="This is an ongoing problem"
              checked={ongoing}
              onChange={(event) => setOngoing(event.currentTarget.checked)}
            />
            <Group justify="flex-end">
              <Button
                onClick={() =>
                  void save(async () => {
                    const condition = await medplum.createResource<Condition>(
                      buildDiagnosis({
                        patient: patientRef,
                        encounter: encounterRef,
                        recorder: author,
                        text: diagnosis,
                        ongoing,
                        recordedDate: new Date().toISOString().slice(0, 10),
                      })
                    );
                    const updated = await medplum.updateResource<Encounter>(withDiagnosis(encounter, condition.id));
                    setEncounter(updated);
                    setDiagnosis('');
                    setOngoing(false);
                  })
                }
              >
                Add diagnosis
              </Button>
            </Group>
          </>
        )}
      </Section>

      <Section title="Visit note">
        <NoteField label="History" field="history" draft={noteDraft} disabled={!open} onChange={setNoteDraft} />
        <NoteField label="Examination" field="examination" draft={noteDraft} disabled={!open} onChange={setNoteDraft} />
        <NoteField label="Assessment" field="assessment" draft={noteDraft} disabled={!open} onChange={setNoteDraft} />
        <NoteField label="Plan" field="plan" draft={noteDraft} disabled={!open} onChange={setNoteDraft} />
        {open && (
          <Group justify="flex-end">
            <Button
              onClick={() =>
                void save(async () => {
                  if (!author) {
                    throw new Error('Sign in as a practitioner to write the visit note.');
                  }
                  const body = buildVisitNote({
                    existing: note,
                    patient: patientRef,
                    encounter: encounterRef,
                    author,
                    draft: noteDraft,
                    date: new Date().toISOString(),
                  });
                  const saved = note?.id
                    ? await medplum.updateResource<Composition>({ ...body, id: note.id })
                    : await medplum.createResource<Composition>(body);
                  setNote(saved);
                })
              }
            >
              Save note
            </Button>
          </Group>
        )}
      </Section>

      {(workflow.goal || goals.length > 0) && (
        <Section title="Goal">
          {goals.map((goal) => (
            <Text key={goal.id}>{goal.description?.text ?? 'Goal'}</Text>
          ))}
          {open && (
            <>
              <Textarea
                label="Goal"
                value={goalText}
                onChange={(event) => setGoalText(event.currentTarget.value)}
                minRows={2}
                autosize
              />
              <Group justify="flex-end">
                <Button
                  onClick={() =>
                    void save(async () => {
                      await medplum.createResource(
                        buildGoal({
                          patient: patientRef,
                          expressedBy: author,
                          text: goalText,
                          startDate: new Date().toISOString().slice(0, 10),
                        })
                      );
                      setGoalText('');
                    })
                  }
                >
                  Save goal
                </Button>
              </Group>
            </>
          )}
        </Section>
      )}

      {open && (
        <Group justify="space-between">
          {encounter.status === 'arrived' || encounter.status === 'triaged' ? (
            <Button
              variant="default"
              onClick={() => void save(() => updateEncounter(medplum, beginConsultation(encounter), setEncounter))}
            >
              Begin consultation
            </Button>
          ) : (
            <span />
          )}
          {confirmFinish ? (
            <Group>
              <Button variant="default" onClick={() => setConfirmFinish(false)}>
                Keep open
              </Button>
              <Button
                color="red"
                onClick={() =>
                  void save(async () => {
                    const finished = await medplum.updateResource<Encounter>(
                      finishVisit(encounter, new Date().toISOString())
                    );
                    if (note?.id && note.status === 'preliminary') {
                      await medplum.updateResource(finalizeNote(note));
                    }
                    setEncounter(finished);
                    setConfirmFinish(false);
                  })
                }
              >
                Finish visit
              </Button>
            </Group>
          ) : (
            <Button color="red" variant="light" onClick={() => setConfirmFinish(true)}>
              Finish visit
            </Button>
          )}
        </Group>
      )}
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="sm">
        <Title order={4}>{title}</Title>
        {children}
      </Stack>
    </Paper>
  );
}

function VitalField({
  label,
  field,
  draft,
  onChange,
}: {
  label: string;
  field: keyof VitalDraft;
  draft: VitalDraft;
  onChange: (draft: VitalDraft) => void;
}): JSX.Element {
  return (
    <TextInput
      label={label}
      inputMode="decimal"
      value={draft[field]}
      onChange={(event) => onChange({ ...draft, [field]: event.currentTarget.value })}
    />
  );
}

function NoteField({
  label,
  field,
  draft,
  disabled,
  onChange,
}: {
  label: string;
  field: keyof NoteDraft;
  draft: NoteDraft;
  disabled: boolean;
  onChange: (draft: NoteDraft) => void;
}): JSX.Element {
  return (
    <Textarea
      label={label}
      disabled={disabled}
      value={draft[field]}
      onChange={(event) => onChange({ ...draft, [field]: event.currentTarget.value })}
      minRows={2}
      autosize
    />
  );
}

async function saveReason(
  medplum: ReturnType<typeof useMedplum>,
  encounter: Encounter,
  reason: string,
  setEncounter: (encounter: Encounter) => void
): Promise<void> {
  const updated = await medplum.updateResource<Encounter>(withReason(encounter, reason));
  setEncounter(updated);
}

async function updateEncounter(
  medplum: ReturnType<typeof useMedplum>,
  encounter: Encounter,
  setEncounter: (encounter: Encounter) => void
): Promise<void> {
  const updated = await medplum.updateResource<Encounter>(encounter);
  setEncounter(updated);
}

function hasCategory(observation: Observation, code: string): boolean {
  return observation.category?.some((category) => category.coding?.some((coding) => coding.code === code)) ?? false;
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
