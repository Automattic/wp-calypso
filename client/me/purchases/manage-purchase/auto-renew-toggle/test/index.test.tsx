/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { reducer as purchases } from 'calypso/state/purchases/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import AutoRenewToggle from '..';
import type { Purchase } from '@automattic/api-core';

const purchase = {
	ID: 1,
	subscription_status: 'active',
	is_auto_renew_enabled: true,
} as Purchase;

describe( 'AutoRenewToggle', () => {
	it( 'asks to confirm before turning off auto-renew', async () => {
		renderWithProvider(
			<AutoRenewToggle purchase={ purchase } siteDomain="example.com" withTextStatus />,
			{ reducers: { purchases } }
		);

		await userEvent.click( screen.getByRole( 'checkbox', { name: 'Auto-renew on' } ) );

		expect( screen.getByRole( 'button', { name: 'Keep auto-renew on' } ) ).toBeVisible();
	} );
} );
