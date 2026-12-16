/**
 * @vitest-environment jsdom
 */
import { activeAgencyQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { OWNER_ROLE } from '../../../../../agency/team/constants';
import { render } from '../../../../../test-utils';
import AgencyDashboardScreen from '../index';
import type { Agency } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/calypso-config' ) >(
		'@automattic/calypso-config'
	) ),
	isEnabled: vi.fn(),
} ) );

function renderPage() {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	queryClient.setQueryData( activeAgencyQuery().queryKey, {
		id: 1,
		billing_system: 'billingdragon',
		dashboard_opt_in: { value: 'forced-opt-in', updated_at: '', source: 'rollout' },
		user: { role: OWNER_ROLE },
	} as Agency );
	return render( <AgencyDashboardScreen />, { queryClient } );
}

describe( '<AgencyDashboardScreen>', () => {
	beforeEach( () => {
		vi.mocked( isEnabled ).mockReturnValue( true );
	} );

	test( 'lets an agency moved by the rollout switch back once it says why', async () => {
		const user = userEvent.setup();
		renderPage();

		await user.click( await screen.findByRole( 'checkbox', { name: 'Use the new dashboard' } ) );

		const confirm = screen.getByRole( 'button', { name: 'Switch to the classic dashboard' } );
		expect( confirm ).toBeDisabled();

		await user.type( screen.getByRole( 'textbox', { name: 'What made you switch back?' } ), '  ' );
		expect( confirm ).toBeDisabled();

		await user.type(
			screen.getByRole( 'textbox', { name: 'What made you switch back?' } ),
			'Missing reports'
		);
		expect( confirm ).toBeEnabled();
	} );
} );
