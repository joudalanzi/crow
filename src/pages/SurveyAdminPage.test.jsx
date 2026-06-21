import React from 'react';
import { describe, expect, it, jest, beforeEach } from '@jest/globals';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';

import SurveyAdminPage from './SurveyAdminPage';
import SurveyAdminTab from './SurveyAdminTab';

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: (perm) => {
      const map = globalThis.__TEST_PERMS__ || {};
      return Boolean(map[perm]);
    },
  }),
}));

jest.mock('../context/AppDataContext', () => ({
  useAppData: () => ({
    bookings: globalThis.__TEST_bookings__ || [],
    refreshBookingsFromAPI: globalThis.__TEST_refreshBookingsFromAPI__ || jest.fn().mockResolvedValue(undefined),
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

function renderRedirect(pathname) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <Routes>
        <Route path="/admin/survey" element={<SurveyAdminPage />} />
        <Route path="/admin" element={<div data-testid="admin-home">admin</div>} />
      </Routes>
    </MemoryRouter>
  );
}

function renderTab(bookingId = '') {
  return render(
    <MemoryRouter>
      <SurveyAdminTab bookingId={bookingId} onSelectBooking={globalThis.__TEST_onSelectBooking__ || jest.fn()} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  globalThis.__TEST_PERMS__ = { 'crowds.manage': true, 'bookings.view': true };
  globalThis.__TEST_bookings__ = [];
  globalThis.__TEST_refreshBookingsFromAPI__ = jest.fn().mockResolvedValue(undefined);
  globalThis.__TEST_adminApi_bookings__ = jest.fn().mockResolvedValue({ data: [] });
  globalThis.__TEST_onSelectBooking__ = jest.fn();
});

describe('SurveyAdminPage redirect', () => {
  it('redirects to admin survey tab', async () => {
    renderRedirect('/admin/survey');
    await waitFor(() => expect(screen.getByTestId('admin-home')).toBeInTheDocument());
  });

  it('redirects with booking_id', async () => {
    renderRedirect('/admin/survey?booking_id=9');
    await waitFor(() => expect(screen.getByTestId('admin-home')).toBeInTheDocument());
  });
});

describe('SurveyAdminTab', () => {
  it('shows unauthorized message when crowds.manage is missing', async () => {
    globalThis.__TEST_PERMS__ = { 'crowds.manage': false, 'bookings.view': true };
    renderTab();
    expect(await screen.findByRole('alert')).toHaveTextContent(/غير مصرح/i);
  });

  it('loads projects from cached bookings', async () => {
    globalThis.__TEST_bookings__ = [{ id: '9', name: 'جود', date: '2026-01-01' }];
    renderTab();
    const picker = await screen.findByLabelText('اختيار مشروع للاستبيان');
    await waitFor(() => expect(picker.querySelectorAll('option').length).toBeGreaterThan(1));
    expect(screen.getByRole('option', { name: /جود/i })).toBeInTheDocument();
  });

  it('opens crowds modal when booking_id present', async () => {
    globalThis.__TEST_bookings__ = [{ id: '9', name: 'جود', date: '' }];
    renderTab('9');
    expect(await screen.findByTestId('crowds-modal')).toHaveTextContent('bookingId:9');
  });
});
