import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import DisasterList from './DisasterList';
import type { DisasterEvent } from '@/types';

const prediction: DisasterEvent = {
  id: 'pred-1',
  type: 'flood',
  severity: 'high',
  location: { lat: 19.07, lng: 72.87, name: 'Maharashtra' },
  title: 'Flood Risk – Maharashtra',
  description: 'Probability: 72% | TF.js Neural Network',
  isPrediction: true,
  probability: 0.72,
  timeframeDays: 3,
};

const verified: DisasterEvent = {
  id: 'gdacs-1',
  type: 'cyclone',
  severity: 'high',
  location: { lat: 15, lng: 85 },
  title: 'Cyclone Alpha',
  description: 'A cyclone is approaching the coast.',
  url: 'https://www.gdacs.org/report.aspx?eventid=1',
};

describe('DisasterList', () => {
  it('renders ML predictions even when there are no verified disasters', () => {
    render(<DisasterList disasters={[prediction]} onDisasterClick={vi.fn()} />);

    expect(screen.getByText('Flood Risk – Maharashtra')).toBeTruthy();
    expect(screen.queryByText('No Active Disasters')).toBeNull();
  });

  it('shows the all-clear card only when there is nothing at all', () => {
    render(<DisasterList disasters={[]} onDisasterClick={vi.fn()} />);

    expect(screen.getByText('No Active Disasters')).toBeTruthy();
  });

  it('renders a verified disaster with its official source link', () => {
    render(<DisasterList disasters={[verified]} onDisasterClick={vi.fn()} />);

    expect(screen.getByText('Cyclone Alpha')).toBeTruthy();
    expect(screen.getByText(/GDACS DOCS/i)).toBeTruthy();
  });
});
