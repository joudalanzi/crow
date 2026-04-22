import React from 'react';
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';

import SurveyAdminPage from './SurveyAdminPage';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: (perm) => {
      // default: allow everything, tests can override via global
      const map = globalThis.__TEST_PERMS__ || {};
      return Boolean(map[perm]);
    },
  }),
}));

jest.mock('../utils/api', () => ({
  adminApi: {
    bookings: (...args) => globalThis.__TEST_adminApi_bookings__(...args),
  },
}));

jest.mock('../components/CrowdsModal', () => {
  return function MockCrowdsModal(props) {
    return (
      <div data-testid="crowds-modal">
        bookingId:{String(props.bookingId ?? '')} minimalCrowds:{String(Boolean(props.minimalCrowds))}
      </div>
    );
  };
});

function renderAt(pathname) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <Routes>
        <Route path="/admin/survey" element={<SurveyAdminPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  globalThis.__TEST_PERMS__ = { 'crowds.manage': true, 'bookings.view': true };
  globalThis.__TEST_adminApi_bookings__ = jest.fn().mockResolvedValue({ data: [] });
});

describe('SurveyAdminPage', () => {
  it('shows unauthorized message when crowds.manage is missing', async () => {
    globalThis.__TEST_PERMS__ = { 'crowds.manage': false, 'bookings.view': true };
    renderAt('/admin/survey');
    expect(await screen.findByRole('alert')).toHaveTextContent(/غير مصرح/i);
  });

  it('loads projects into the picker (bookings.view)', async () => {
    globalThis.__TEST_adminApi_bookings__ = jest.fn().mockResolvedValue({
      data: [{ id: 9, name: 'جود' }],
    });
    renderAt('/admin/survey');

    const picker = await screen.findByLabelText('اختيار مشروع للاستبيان');
    await waitFor(() => expect(picker.querySelectorAll('option').length).toBeGreaterThan(1));
    expect(screen.getByRole('option', { name: /جود/i })).toBeInTheDocument();
  });

  it('opens crowds modal when booking_id present and has permission', async () => {
    globalThis.__TEST_adminApi_bookings__ = jest.fn().mockResolvedValue({
      data: [{ id: 9, name: 'جود' }],
    });
    renderAt('/admin/survey?booking_id=9');

    expect(await screen.findByTestId('crowds-modal')).toHaveTextContent('bookingId:9');
    expect(screen.getByTestId('crowds-modal')).toHaveTextContent('minimalCrowds:true');
  });
});

