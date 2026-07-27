import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { HomePage } from './home.page';

describe('HomePage', () => {
  it('renders from props alone, with no router or query provider', () => {
    render(<HomePage />);

    expect(screen.getByRole('heading', { name: 'tibia-idle' })).toBeInTheDocument();
  });
});
