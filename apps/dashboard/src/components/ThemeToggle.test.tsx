// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { THEME_STORAGE_KEY } from '../lib/theme';
import { FakeMediaQuery } from '../test/utils';
import { ThemeToggle } from './ThemeToggle';

const theme = () => document.documentElement.dataset.theme;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

it('starts on "system" and follows the operating system live', () => {
  const media = new FakeMediaQuery(true).install();
  render(<ThemeToggle />);

  expect(screen.getByRole('radio', { name: 'Sistema' })).toHaveAttribute('aria-checked', 'true');
  expect(theme()).toBe('dark');

  media.set(false);
  expect(theme()).toBe('light');
});

it('forces a theme, saves it and stops following the system', async () => {
  const media = new FakeMediaQuery(false).install();
  render(<ThemeToggle />);

  await userEvent.click(screen.getByRole('radio', { name: 'Escuro' }));
  expect(theme()).toBe('dark');
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  expect(media.listenerCount).toBe(0);

  media.set(false);
  expect(theme()).toBe('dark');

  await userEvent.click(screen.getByRole('radio', { name: 'Sistema' }));
  expect(theme()).toBe('light');
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
});

it('restores the saved choice on the next visit', () => {
  localStorage.setItem(THEME_STORAGE_KEY, 'light');
  new FakeMediaQuery(true).install();
  render(<ThemeToggle />);

  expect(screen.getByRole('radio', { name: 'Claro' })).toHaveAttribute('aria-checked', 'true');
  expect(theme()).toBe('light');
});
