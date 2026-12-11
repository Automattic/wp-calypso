/**
 * @vitest-environment jsdom
 */
import { act, render } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { vi } from 'vitest';
import { completeNavigation, startNavigation } from 'calypso/lib/bilmur-spa/module';
import { TrackNavigations } from '../bilmur-spa';
import type { NavigateFunction } from 'react-router-dom';

vi.mock( 'calypso/lib/bilmur-spa/module' );

describe( 'TrackNavigations', () => {
	it( 'signals tab changes, but not the page-load redirect to the Sites tab', () => {
		let navigate: NavigateFunction | undefined;
		function Tab() {
			navigate = useNavigate();
			return null;
		}

		render(
			<MemoryRouter initialEntries={ [ '/subscriptions' ] }>
				<TrackNavigations>
					<Routes>
						<Route path="/subscriptions" element={ <Navigate to="sites" /> } />
						<Route path="/subscriptions/*" element={ <Tab /> } />
					</Routes>
				</TrackNavigations>
			</MemoryRouter>
		);

		expect( startNavigation ).not.toHaveBeenCalled();

		act( () => navigate?.( '/subscriptions/settings/fr?referrer=management' ) );

		expect( startNavigation ).toHaveBeenCalledWith(
			'/subscriptions/settings',
			'/subscriptions/settings/fr?referrer=management',
			expect.any( Object )
		);
		expect( completeNavigation ).toHaveBeenCalledWith(
			vi.mocked( startNavigation ).mock.calls[ 0 ][ 2 ]
		);
	} );
} );
