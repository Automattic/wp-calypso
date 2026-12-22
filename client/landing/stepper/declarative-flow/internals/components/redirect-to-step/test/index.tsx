/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { type Mock, vi } from 'vitest';
import { getSignupPlanRecorded, setSignupPlanRecorded } from 'calypso/signup/storageUtils';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { RedirectToStep } from '../';

vi.mock( 'calypso/state/current-user/selectors' );

const LocationDisplay = () => {
	const location = useLocation();
	return (
		<>
			<div data-testid="location-display">{ location.pathname + location.search }</div>
		</>
	);
};

const getLocation = () => screen.getByTestId( 'location-display' ).textContent;
const render = ( { currentPath, stepToRedirect } ) => {
	return renderWithProvider(
		<MemoryRouter basename="/setup" initialEntries={ [ currentPath ] }>
			<Routes>
				<Route path={ `/:flow/${ stepToRedirect }/:lang?` } element={ <div>Flow</div> } />
				<Route path="/:flow/:step/:lang?" element={ <RedirectToStep slug={ stepToRedirect } /> } />
			</Routes>
			<LocationDisplay />
		</MemoryRouter>
	);
};
describe( 'RedirectToStep', () => {
	it( 'redirects to the step', () => {
		render( { currentPath: '/setup/flow-name/old-step', stepToRedirect: 'new-step' } );

		expect( getLocation() ).toBe( '/flow-name/new-step' );
	} );

	it( 'redirects to the step using the specified language', () => {
		render( { currentPath: '/setup/flow-name/old-step/es', stepToRedirect: 'new-step' } );

		expect( getLocation() ).toBe( '/flow-name/new-step/es' );
	} );

	it( 'ignores the url language if the user is logged in', () => {
		( isUserLoggedIn as Mock ).mockReturnValue( true );

		render( { currentPath: '/setup/flow-name/old-step/es', stepToRedirect: 'new-step' } );

		expect( getLocation() ).toBe( '/flow-name/new-step' );
	} );

	it( 'starts a new signup, so its plan can be recorded again', () => {
		setSignupPlanRecorded( 'flow-name' );
		setSignupPlanRecorded( 'other-flow' );

		render( { currentPath: '/setup/flow-name/old-step', stepToRedirect: 'new-step' } );

		expect( getSignupPlanRecorded( 'flow-name' ) ).toBeNull();
		expect( getSignupPlanRecorded( 'other-flow' ) ).toBe( '1' );
	} );
} );
