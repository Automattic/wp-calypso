/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { render, screen } from '@testing-library/react';
import { type MockedFunction, vi } from 'vitest';
import { UnreleasedBadge } from '..';

vi.mock( '@automattic/calypso-config', () => {
	const fn = vi.fn();
	return { ...Object.assign( fn, { __esModule: true, default: fn } ) };
} );

const mockedConfig = config as unknown as MockedFunction< ( key: string ) => unknown >;

describe( '<UnreleasedBadge>', () => {
	test( 'shows the badge outside production', () => {
		mockedConfig.mockImplementation( ( key ) => ( key === 'env_id' ? 'dashboard-stage' : '' ) );

		render( <UnreleasedBadge /> );

		expect( screen.getByText( 'Unreleased' ) ).toBeVisible();
		expect( screen.getByText( '(unreleased, not enabled in production)' ) ).toBeVisible();
	} );

	test( 'renders nothing in production', () => {
		mockedConfig.mockImplementation( ( key ) =>
			key === 'env_id' ? 'dashboard-production' : ''
		);

		render( <UnreleasedBadge /> );

		expect( screen.queryByText( 'Unreleased' ) ).not.toBeInTheDocument();
	} );
} );
