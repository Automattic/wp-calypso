/**
 * @vitest-environment jsdom
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createStore } from 'redux';
import { vi } from 'vitest';
import UseMyDomain from '../index';

vi.mock( '@automattic/data-stores', async () => ( {
	...( await vi.importActual( '@automattic/data-stores' ) ),
	useSiteDomainsQuery: () => ( { isFetchingSiteDomains: false } ),
} ) );
vi.mock( 'calypso/lib/domains/get-wpcom-registration-status', () => ( {
	getWpcomRegistrationStatus: () => Promise.resolve( null ),
} ) );
const { isAvailable } = vi.hoisted( () => ( {
	isAvailable: vi.fn( () => Promise.resolve( { status: 'mappable' } ) ),
} ) );

vi.mock( 'calypso/lib/wp', () => ( {
	default: {
		domain: () => ( { isAvailable } ),
		req: { get: () => Promise.resolve( {} ) },
	},
} ) );
vi.mock( 'calypso/components/domains/use-my-domain/utilities', async () => ( {
	...( await vi.importActual( 'calypso/components/domains/use-my-domain/utilities' ) ),
	getAvailabilityErrorMessage: () => null,
} ) );
vi.mock( '../transfer-or-connect', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/domains/connect-domain-step/connect-domain-steps', () => ( {
	default: () => null,
} ) );

const renderUseMyDomain = ( props ) =>
	render(
		<Provider store={ createStore( () => ( { sites: { domains: {} }, ui: {} } ) ) }>
			<UseMyDomain hideHeader isSignupStep { ...props } />
		</Provider>
	);

test( 'replaces the history entry when it checks a prefilled domain', async () => {
	const onNextStep = vi.fn();
	renderUseMyDomain( { initialQuery: 'example.com', onNextStep } );

	await waitFor( () =>
		expect( onNextStep ).toHaveBeenCalledWith( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
			replace: true,
		} )
	);
} );

test( 'adds a history entry when the user submits a domain they typed', async () => {
	const onNextStep = vi.fn();
	renderUseMyDomain( { onNextStep } );

	await userEvent.type( screen.getByRole( 'textbox' ), 'example.com' );
	await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

	await waitFor( () =>
		expect( onNextStep ).toHaveBeenCalledWith( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
			replace: false,
		} )
	);
} );

test( 'stays put when the user leaves before the prefilled domain is checked', async () => {
	let resolveAvailability;
	isAvailable.mockReturnValueOnce(
		new Promise( ( resolve ) => {
			resolveAvailability = resolve;
		} )
	);
	const onNextStep = vi.fn();
	const { unmount } = renderUseMyDomain( { initialQuery: 'example.com', onNextStep } );

	await waitFor( () => expect( isAvailable ).toHaveBeenCalled() );
	unmount();
	await act( async () => resolveAvailability( { status: 'mappable' } ) );

	expect( onNextStep ).not.toHaveBeenCalled();
} );
