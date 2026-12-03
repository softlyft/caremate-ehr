import {
  Button,
  FileInput,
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
import { normalizeErrorString } from '@medplum/core';
import type {
  AllergyIntolerance,
  CarePlan,
  DiagnosticReport,
  DocumentReference,
  Encounter,
  ImmunizationRecommendation,
  MedicationAdministration,
  MedicationRequest,
  MedicationStatement,
  Patient,
  Practitioner,
  Procedure,
  Reference,
  ServiceRequest,
} from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react';
import type { JSX, ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import {
  allergySummary,
  buildAllergy,
  buildCarePlan,
  buildDiagnosticReport,
  buildDocumentReference,
  buildImmunizationRecommendation,
  buildMedicationAdministration,
  buildMedicationRequest,
  buildMedicationStatement,
  buildProcedure,
  buildServiceRequest,
  carePlanSummary,
  diagnosticReportSummary,
  documentSummary,
  medicationAdministrationSummary,
  medicationRequestSummary,
  medicationStatementSummary,
  procedureSummary,
  recommendationSummary,
  sameEncounter,
  serviceRequestSummary,
  type OrderKind,
} from './clinicalRecords';

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export function ClinicalCatalogue({
  patient,
  encounter,
  author,
  open,
}: {
  patient: Reference<Patient>;
  encounter: Reference<Encounter>;
  author?: Reference<Practitioner>;
  open: boolean;
}): JSX.Element {
  const medplum = useMedplum();
  const [allergies, setAllergies] = useState<AllergyIntolerance[]>([]);
  const [prescriptions, setPrescriptions] = useState<MedicationRequest[]>([]);
  const [taking, setTaking] = useState<MedicationStatement[]>([]);
  const [given, setGiven] = useState<MedicationAdministration[]>([]);
  const [orders, setOrders] = useState<ServiceRequest[]>([]);
  const [results, setResults] = useState<DiagnosticReport[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [recommendations, setRecommendations] = useState<ImmunizationRecommendation[]>([]);
  const [plans, setPlans] = useState<CarePlan[]>([]);
  const [documents, setDocuments] = useState<DocumentReference[]>([]);
  const [error, setError] = useState<string | undefined>();

  const [substance, setSubstance] = useState('');
  const [prescription, setPrescription] = useState({ medicine: '', directions: '' });
  const [currentMedicine, setCurrentMedicine] = useState({ medicine: '', directions: '' });
  const [administered, setAdministered] = useState({ medicine: '', directions: '' });
  const [order, setOrder] = useState<{ kind: OrderKind; name: string }>({ kind: 'laboratory', name: '' });
  const [result, setResult] = useState({ name: '', conclusion: '', orderId: '' });
  const [procedureName, setProcedureName] = useState('');
  const [recommendation, setRecommendation] = useState({ vaccine: '', dueDate: '' });
  const [followUp, setFollowUp] = useState('');
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentFile, setDocumentFile] = useState<File | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    const patientReference = patient.reference ?? '';
    const [
      knownAllergies,
      medicationRequests,
      medicationStatements,
      administrations,
      serviceRequests,
      reports,
      performed,
      dueVaccines,
      carePlans,
      files,
    ] = await Promise.all([
      medplum.searchResources('AllergyIntolerance', { patient: patientReference, _count: '20' }),
      medplum.searchResources('MedicationRequest', {
        patient: patientReference,
        encounter: encounter.reference,
        _count: '20',
      }),
      medplum.searchResources('MedicationStatement', { patient: patientReference, _count: '20' }),
      medplum.searchResources('MedicationAdministration', { patient: patientReference, _count: '20' }),
      medplum.searchResources('ServiceRequest', {
        patient: patientReference,
        encounter: encounter.reference,
        _count: '20',
      }),
      medplum.searchResources('DiagnosticReport', {
        patient: patientReference,
        encounter: encounter.reference,
        _count: '20',
      }),
      medplum.searchResources('Procedure', { patient: patientReference, encounter: encounter.reference, _count: '20' }),
      medplum.searchResources('ImmunizationRecommendation', { patient: patientReference, _count: '20' }),
      medplum.searchResources('CarePlan', { patient: patientReference, _count: '20' }),
      medplum.searchResources('DocumentReference', {
        patient: patientReference,
        encounter: encounter.reference,
        _count: '20',
      }),
    ]);
    setAllergies(knownAllergies);
    setPrescriptions(medicationRequests.filter((item) => sameEncounter(item.encounter?.reference, encounter)));
    setTaking(medicationStatements.filter((item) => sameEncounter(item.context?.reference, encounter)));
    setGiven(administrations.filter((item) => sameEncounter(item.context?.reference, encounter)));
    setOrders(serviceRequests.filter((item) => sameEncounter(item.encounter?.reference, encounter)));
    setResults(reports.filter((item) => sameEncounter(item.encounter?.reference, encounter)));
    setProcedures(performed.filter((item) => sameEncounter(item.encounter?.reference, encounter)));
    setRecommendations(dueVaccines);
    setPlans(carePlans.filter((item) => sameEncounter(item.encounter?.reference, encounter)));
    setDocuments(
      files.filter((item) =>
        item.context?.encounter?.some((reference) => sameEncounter(reference.reference, encounter))
      )
    );
  }, [encounter, medplum, patient.reference]);

  useEffect(() => {
    let active = true;
    void reload().catch((loadError: unknown) => {
      if (active) {
        setError(normalizeErrorString(loadError));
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

  const now = (): string => new Date().toISOString();
  const today = (): string => now().slice(0, 10);

  return (
    <>
      {error && (
        <Text c="red" size="sm">
          {error}
        </Text>
      )}
      <RecordSection
        title="Allergies"
        lines={allergies.map(allergySummary)}
        empty="No allergies recorded on this chart."
        show={open || allergies.length > 0}
      >
        {open && (
          <SaveRow>
            <TextInput
              label="Allergy"
              value={substance}
              onChange={(event) => setSubstance(event.currentTarget.value)}
            />
            <Button
              onClick={() =>
                void save(async () => {
                  await medplum.createResource(
                    buildAllergy({ patient, recorder: author, substance, recordedDate: today() })
                  );
                  setSubstance('');
                })
              }
            >
              Save allergy
            </Button>
          </SaveRow>
        )}
      </RecordSection>

      <RecordSection
        title="Medicines"
        lines={[
          ...prescriptions.map((item) => `Prescription: ${medicationRequestSummary(item)}`),
          ...taking.map((item) => `Taking: ${medicationStatementSummary(item)}`),
          ...given.map((item) => `Given: ${medicationAdministrationSummary(item)}`),
        ]}
        empty="No medicines recorded for this visit."
        show={open || prescriptions.length + taking.length + given.length > 0}
        hint="A prescription, a medicine the patient is already taking, or a dose given during this visit."
      >
        {open && (
          <>
            <MedicineFields
              label="Prescription"
              value={prescription}
              onChange={setPrescription}
              onSave={() =>
                void save(async () => {
                  await medplum.createResource(
                    buildMedicationRequest({
                      patient,
                      encounter,
                      requester: author,
                      medicine: prescription.medicine,
                      directions: prescription.directions,
                      authoredOn: today(),
                    })
                  );
                  setPrescription({ medicine: '', directions: '' });
                })
              }
            />
            <MedicineFields
              label="Already taking"
              value={currentMedicine}
              onChange={setCurrentMedicine}
              onSave={() =>
                void save(async () => {
                  await medplum.createResource(
                    buildMedicationStatement({
                      patient,
                      encounter,
                      medicine: currentMedicine.medicine,
                      directions: currentMedicine.directions,
                      effectiveDateTime: now(),
                    })
                  );
                  setCurrentMedicine({ medicine: '', directions: '' });
                })
              }
            />
            <MedicineFields
              label="Given in clinic"
              value={administered}
              onChange={setAdministered}
              onSave={() =>
                void save(async () => {
                  await medplum.createResource(
                    buildMedicationAdministration({
                      patient,
                      encounter,
                      performer: author,
                      medicine: administered.medicine,
                      directions: administered.directions,
                      effectiveDateTime: now(),
                    })
                  );
                  setAdministered({ medicine: '', directions: '' });
                })
              }
            />
          </>
        )}
      </RecordSection>

      <RecordSection
        title="Orders and results"
        lines={[...orders.map(serviceRequestSummary), ...results.map(diagnosticReportSummary)]}
        empty="No orders or results for this visit."
        show={open || orders.length + results.length > 0}
        hint="This records the request and the result on the visit. It does not send the order to a laboratory."
      >
        {open && (
          <>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select
                label="Order type"
                data={[
                  { value: 'laboratory', label: 'Laboratory' },
                  { value: 'imaging', label: 'Imaging' },
                ]}
                value={order.kind}
                allowDeselect={false}
                onChange={(value) => setOrder({ ...order, kind: (value as OrderKind) || 'laboratory' })}
              />
              <TextInput
                label="Order"
                value={order.name}
                onChange={(event) => setOrder({ ...order, name: event.currentTarget.value })}
              />
            </SimpleGrid>
            <Group justify="flex-end">
              <Button
                onClick={() =>
                  void save(async () => {
                    await medplum.createResource(
                      buildServiceRequest({
                        patient,
                        encounter,
                        requester: author,
                        kind: order.kind,
                        name: order.name,
                        authoredOn: today(),
                      })
                    );
                    setOrder({ kind: 'laboratory', name: '' });
                  })
                }
              >
                Save order
              </Button>
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="Result"
                value={result.name}
                onChange={(event) => setResult({ ...result, name: event.currentTarget.value })}
              />
              <Select
                label="For order"
                placeholder="None"
                clearable
                data={orders.flatMap((item) =>
                  item.id ? [{ value: item.id, label: serviceRequestSummary(item) }] : []
                )}
                value={result.orderId || null}
                onChange={(value) => setResult({ ...result, orderId: value ?? '' })}
              />
            </SimpleGrid>
            <Textarea
              label="Conclusion"
              value={result.conclusion}
              onChange={(event) => setResult({ ...result, conclusion: event.currentTarget.value })}
              minRows={2}
              autosize
            />
            <Group justify="flex-end">
              <Button
                onClick={() =>
                  void save(async () => {
                    await medplum.createResource(
                      buildDiagnosticReport({
                        patient,
                        encounter,
                        performer: author,
                        name: result.name,
                        conclusion: result.conclusion,
                        issued: now(),
                        basedOn: result.orderId ? { reference: `ServiceRequest/${result.orderId}` } : undefined,
                      })
                    );
                    setResult({ name: '', conclusion: '', orderId: '' });
                  })
                }
              >
                Save result
              </Button>
            </Group>
          </>
        )}
      </RecordSection>

      <RecordSection
        title="Procedures"
        lines={procedures.map(procedureSummary)}
        empty="No procedure recorded for this visit."
        show={open || procedures.length > 0}
      >
        {open && (
          <SaveRow>
            <TextInput
              label="Procedure"
              value={procedureName}
              onChange={(event) => setProcedureName(event.currentTarget.value)}
            />
            <Button
              onClick={() =>
                void save(async () => {
                  await medplum.createResource(
                    buildProcedure({
                      patient,
                      encounter,
                      performer: author,
                      name: procedureName,
                      performedDateTime: now(),
                    })
                  );
                  setProcedureName('');
                })
              }
            >
              Save procedure
            </Button>
          </SaveRow>
        )}
      </RecordSection>

      <RecordSection
        title="Vaccine recommendation"
        lines={recommendations.map(recommendationSummary)}
        empty="No vaccine recommendation on this chart."
        show={open || recommendations.length > 0}
        hint="Records the next vaccine and when it is due. It does not check a schedule."
      >
        {open && (
          <SaveRow>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <TextInput
                label="Vaccine"
                value={recommendation.vaccine}
                onChange={(event) => setRecommendation({ ...recommendation, vaccine: event.currentTarget.value })}
              />
              <TextInput
                label="Due"
                type="date"
                value={recommendation.dueDate}
                onChange={(event) => setRecommendation({ ...recommendation, dueDate: event.currentTarget.value })}
              />
            </SimpleGrid>
            <Button
              onClick={() =>
                void save(async () => {
                  await medplum.createResource(
                    buildImmunizationRecommendation({
                      patient,
                      vaccine: recommendation.vaccine,
                      dueDate: recommendation.dueDate,
                      date: now(),
                    })
                  );
                  setRecommendation({ vaccine: '', dueDate: '' });
                })
              }
            >
              Save recommendation
            </Button>
          </SaveRow>
        )}
      </RecordSection>

      <RecordSection
        title="Follow-up"
        lines={plans.map(carePlanSummary)}
        empty="No follow-up recorded for this visit."
        show={open || plans.length > 0}
      >
        {open && (
          <SaveRow>
            <Textarea
              label="Follow-up"
              value={followUp}
              onChange={(event) => setFollowUp(event.currentTarget.value)}
              minRows={2}
              autosize
            />
            <Button
              onClick={() =>
                void save(async () => {
                  await medplum.createResource(
                    buildCarePlan({ patient, encounter, author, text: followUp, created: today() })
                  );
                  setFollowUp('');
                })
              }
            >
              Save follow-up
            </Button>
          </SaveRow>
        )}
      </RecordSection>

      <RecordSection
        title="Documents"
        lines={documents.map(documentSummary)}
        empty="No document on this visit."
        show={open || documents.length > 0}
      >
        {open && (
          <SaveRow>
            <TextInput
              label="Title"
              value={documentTitle}
              onChange={(event) => setDocumentTitle(event.currentTarget.value)}
            />
            <FileInput
              label="File"
              placeholder="Choose a file"
              value={documentFile}
              onChange={setDocumentFile}
              clearable
            />
            <Button
              onClick={() =>
                void save(async () => {
                  if (!documentFile) {
                    throw new Error('Choose a document.');
                  }
                  if (documentFile.size > MAX_DOCUMENT_BYTES) {
                    throw new Error('Choose a document smaller than 5 MB.');
                  }
                  const data = await readFile(documentFile);
                  await medplum.createResource(
                    buildDocumentReference({
                      patient,
                      encounter,
                      author,
                      title: documentTitle || documentFile.name,
                      attachment: {
                        contentType: documentFile.type || 'application/octet-stream',
                        data,
                        title: documentFile.name,
                      },
                      date: now(),
                    })
                  );
                  setDocumentTitle('');
                  setDocumentFile(null);
                })
              }
            >
              Save document
            </Button>
          </SaveRow>
        )}
      </RecordSection>
    </>
  );
}

function MedicineFields({
  label,
  value,
  onChange,
  onSave,
}: {
  label: string;
  value: { medicine: string; directions: string };
  onChange: (value: { medicine: string; directions: string }) => void;
  onSave: () => void;
}): JSX.Element {
  return (
    <SaveRow>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput
          label={label}
          value={value.medicine}
          onChange={(event) => onChange({ ...value, medicine: event.currentTarget.value })}
        />
        <TextInput
          label="Directions"
          value={value.directions}
          onChange={(event) => onChange({ ...value, directions: event.currentTarget.value })}
        />
      </SimpleGrid>
      <Group justify="flex-end">
        <Button onClick={onSave}>Save {label.toLowerCase()}</Button>
      </Group>
    </SaveRow>
  );
}

function RecordSection({
  title,
  hint,
  lines,
  empty,
  show,
  children,
}: {
  title: string;
  hint?: string;
  lines: string[];
  empty: string;
  show: boolean;
  children?: ReactNode;
}): JSX.Element | null {
  if (!show) {
    return null;
  }
  return (
    <Paper withBorder p="md" radius="md">
      <Stack gap="sm">
        <Title order={4}>{title}</Title>
        {hint && (
          <Text c="dimmed" size="sm">
            {hint}
          </Text>
        )}
        {lines.length === 0 ? (
          <Text c="dimmed" size="sm">
            {empty}
          </Text>
        ) : (
          lines.map((line, index) => <Text key={`${title}-${index}`}>{line}</Text>)
        )}
        {children}
      </Stack>
    </Paper>
  );
}

function SaveRow({ children }: { children: ReactNode }): JSX.Element {
  return <Stack gap="sm">{children}</Stack>;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('The document could not be read.'));
        return;
      }
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('The document could not be read.'));
    reader.readAsDataURL(file);
  });
}
