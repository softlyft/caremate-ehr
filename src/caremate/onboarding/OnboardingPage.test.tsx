import type { Patient, ProjectMembership } from '@medplum/fhirtypes';
import { MockClient } from '@medplum/mock';
import { MedplumProvider } from '@medplum/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, test, vi } from 'vitest';
import { render, screen, userEvent } from '../../test-utils/render';
import { OnboardingPage } from './OnboardingPage';

describe('OnboardingPage', () => {
  test('registers a patient with only a first and last name', async () => {
    const medplum = new MockClient();
    const createSpy = vi.spyOn(medplum, 'createResource');
    const inviteSpy = vi.spyOn(medplum, 'invite');
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <MedplumProvider medplum={medplum}>
          <OnboardingPage />
        </MedplumProvider>
      </MemoryRouter>
    );

    expect(screen.queryByText(/social security/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Enter a first name and a last name.')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: /first name/i }), 'Ada');
    await user.type(screen.getByRole('textbox', { name: /last name/i }), 'Okeke');

    for (let step = 0; step < 4; step++) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }

    expect(screen.getByText('Ada')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Register patient' }));

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceType: 'Patient',
        name: [{ use: 'official', given: ['Ada'], family: 'Okeke' }],
      })
    );
    const created = createSpy.mock.calls[0]?.[0] as Patient;
    expect(created.identifier).toBeUndefined();
    expect(inviteSpy).not.toHaveBeenCalled();
  });

  test('asks before registering a name that already has a chart', async () => {
    const medplum = new MockClient();
    const existing: Patient = {
      resourceType: 'Patient',
      id: 'existing',
      name: [{ given: ['Ada'], family: 'Okeke' }],
    };
    vi.spyOn(medplum, 'searchResources').mockResolvedValue([existing] as any);
    const createSpy = vi.spyOn(medplum, 'createResource');
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <MedplumProvider medplum={medplum}>
          <OnboardingPage />
        </MedplumProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByRole('textbox', { name: /first name/i }), 'Ada');
    await user.type(screen.getByRole('textbox', { name: /last name/i }), 'Okeke');
    for (let step = 0; step < 4; step++) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    await user.click(screen.getByRole('button', { name: 'Register patient' }));

    expect(await screen.findByText('A similar chart already exists')).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Register as a new patient' }));
    expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({ resourceType: 'Patient' }));
  });

  test('invites the new chart to the patient portal when an email is entered', async () => {
    const medplum = new MockClient();
    const inviteSpy = vi
      .spyOn(medplum, 'invite')
      .mockResolvedValue({ resourceType: 'ProjectMembership' } as ProjectMembership);
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <MedplumProvider medplum={medplum}>
          <OnboardingPage />
        </MedplumProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByRole('textbox', { name: /first name/i }), 'Ada');
    await user.type(screen.getByRole('textbox', { name: /last name/i }), 'Okeke');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(screen.getByRole('textbox', { name: /email/i }), 'ada@example.com');

    for (let step = 0; step < 3; step++) {
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }

    await user.click(screen.getByRole('button', { name: 'Register patient' }));

    expect(inviteSpy).toHaveBeenCalledWith(
      '123',
      expect.objectContaining({
        resourceType: 'Patient',
        firstName: 'Ada',
        lastName: 'Okeke',
        email: 'ada@example.com',
        scope: 'project',
        sendEmail: true,
        membership: { profile: { reference: expect.stringMatching(/^Patient\//) } },
      })
    );
  });
});
