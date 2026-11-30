import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LEDGER_STORAGE_KEY } from '../core/ledger';
import App from './App';

describe('Khata Bol browser ledger', () => {
  afterEach(cleanup);

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('requires explicit confirmation before saving a record', async () => {
    render(<App />);
    const commandInput = await screen.findByRole('textbox', { name: 'Say or type a full transaction' });
    fireEvent.change(commandInput, { target: { value: 'Siddharth ke naam do sau rupaye udhar likho' } });
    fireEvent.click(screen.getByRole('button', { name: /review entry/i }));

    expect(screen.getByRole('region', { name: /confirm transaction/i })).toBeTruthy();
    expect(window.localStorage.getItem(LEDGER_STORAGE_KEY)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /haan, confirm & save/i }));
    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem(LEDGER_STORAGE_KEY) ?? '[]')).toHaveLength(1);
    });
    expect(screen.getByText(/entry saved on this device/i)).toBeTruthy();
  });

  it('cancels the review without adding anything to the ledger', async () => {
    render(<App />);
    const commandInput = await screen.findByRole('textbox', { name: 'Say or type a full transaction' });
    fireEvent.change(commandInput, { target: { value: 'Siddharth ke naam 150 rupaye udhar likho' } });
    fireEvent.click(screen.getByRole('button', { name: /review entry/i }));
    fireEvent.click(screen.getByRole('button', { name: /nahi, cancel/i }));

    expect(window.localStorage.getItem(LEDGER_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole('region', { name: /confirm transaction/i })).toBeNull();
  });

  it('warns before saving a payment larger than the customer balance', async () => {
    render(<App />);
    const commandInput = await screen.findByRole('textbox', { name: 'Say or type a full transaction' });
    fireEvent.change(commandInput, { target: { value: 'Siddharth ke naam 200 rupaye udhar likho' } });
    fireEvent.click(screen.getByRole('button', { name: /review entry/i }));
    fireEvent.click(screen.getByRole('button', { name: /haan, confirm & save/i }));

    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem(LEDGER_STORAGE_KEY) ?? '[]')).toHaveLength(1);
    });

    fireEvent.change(commandInput, { target: { value: 'Siddharth ne 250 rupaye de diye' } });
    fireEvent.click(screen.getByRole('button', { name: /review entry/i }));

    expect(screen.getByText(/exceeds the current balance by ₹50\.00/i)).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem(LEDGER_STORAGE_KEY) ?? '[]')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /haan, confirm & save/i }));

    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem(LEDGER_STORAGE_KEY) ?? '[]')).toHaveLength(2);
    });
  });

  it('shows a clarification when details are missing and keeps the entry unsaved', async () => {
    render(<App />);
    const commandInput = await screen.findByRole('textbox', { name: 'Say or type a full transaction' });
    fireEvent.change(commandInput, { target: { value: '10 kilo chini kharidi' } });
    fireEvent.click(screen.getByRole('button', { name: /review entry/i }));

    expect(screen.getByText(/please include amount in rupees/i)).toBeTruthy();
    expect(window.localStorage.getItem(LEDGER_STORAGE_KEY)).toBeNull();
  });

  it('uses a single text box for a dictated command', async () => {
    render(<App />);
    await screen.findByRole('textbox', { name: 'Say or type a full transaction' });
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.getByText(/dictate with wispr flow, press enter to review/i)).toBeTruthy();
  });

  it('answers profit and stock questions from saved transaction rows without adding records', async () => {
    const now = new Date().toISOString();
    const purchase = {
      id: 'purchase-1',
      ts: now,
      type: 'purchase',
      customer: '',
      amountPaise: 50000,
      paymentMethod: '',
      note: '',
      item: 'sugar',
      quantity: '10',
      unit: 'kg',
    };
    const sale = {
      id: 'sale-1',
      ts: now,
      type: 'sale',
      customer: '',
      amountPaise: 18000,
      paymentMethod: 'cash',
      note: '',
      item: 'sugar',
      quantity: '2',
      unit: 'kg',
    };
    window.localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify([purchase, sale]));
    const initialData = window.localStorage.getItem(LEDGER_STORAGE_KEY);
    render(<App />);

    const commandInput = await screen.findByRole('textbox', { name: 'Say or type a full transaction' });
    fireEvent.change(commandInput, { target: { value: 'how much profit today' } });
    fireEvent.click(screen.getByRole('button', { name: /review entry/i }));
    expect(await screen.findByRole('heading', { name: /today’s profit/i })).toBeTruthy();
    expect(screen.getByText(/gross profit: ₹80\.00/i)).toBeTruthy();

    fireEvent.change(commandInput, { target: { value: 'how much stock left for sugar' } });
    fireEvent.click(screen.getByRole('button', { name: /review entry/i }));
    expect(await screen.findByText('sugar: 8 kg')).toBeTruthy();
    expect(window.localStorage.getItem(LEDGER_STORAGE_KEY)).toBe(initialData);
  });
});
