import { ThemeProvider } from '@emotion/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { CheckoutModal, checkoutTheme } from '../src/public-api';

describe( 'CheckoutModal', () => {
	it( 'names its close button, which cancels and closes', async () => {
		const user = userEvent.setup();
		const cancelAction = vi.fn();
		const closeModal = vi.fn();
		render(
			<ThemeProvider theme={ checkoutTheme }>
				<CheckoutModal
					isVisible
					title="Remove item?"
					copy="You can add it again later."
					primaryAction={ vi.fn() }
					cancelAction={ cancelAction }
					closeModal={ closeModal }
				/>
			</ThemeProvider>
		);

		await user.click( screen.getByRole( 'button', { name: 'Close' } ) );

		expect( cancelAction ).toHaveBeenCalledTimes( 1 );
		expect( closeModal ).toHaveBeenCalledTimes( 1 );
	} );
} );
