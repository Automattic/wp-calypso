/**
 * @vitest-environment jsdom
 */
import { disable, enable } from '@automattic/calypso-config';
import { COPY_SITE_FLOW } from '@automattic/onboarding';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import {
	clearSignupDestinationCookie,
	persistSignupDestination,
	setSignupCheckoutPageUnloaded,
	setSignupCompleteFlowName,
} from 'calypso/signup/storageUtils';
import CopySiteDataCenter from '../copy-site-data-center';

const Search = () => <output>{ useLocation().search }</output>;

const renderChoice = ( search = '?sourceSlug=source.wordpress.com' ) =>
	render(
		<MemoryRouter initialEntries={ [ `/setup/copy-site/domains${ search }` ] }>
			<CopySiteDataCenter />
			<Search />
		</MemoryRouter>
	);

describe( 'CopySiteDataCenter', () => {
	beforeEach( () => enable( 'copy-site/data-center' ) );
	afterEach( () => {
		disable( 'copy-site/data-center' );
		clearSignupDestinationCookie();
		sessionStorage.clear();
	} );

	it( 'keeps the choice in the URL', async () => {
		renderChoice();
		expect( screen.getByText( 'Data center: No preference' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Change data center' } ) );
		const select = screen.getByRole( 'combobox', { name: 'Data center' } );
		await userEvent.selectOptions( select, 'EU West (Amsterdam, Netherlands)' );
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			'?sourceSlug=source.wordpress.com&dataCenter=ams'
		);
		expect( screen.getByText( 'Data center: EU West (Amsterdam, Netherlands)' ) ).toBeVisible();

		await userEvent.selectOptions( select, 'No preference' );
		expect( screen.getByRole( 'status' ) ).toHaveTextContent(
			/^\?sourceSlug=source.wordpress.com$/
		);
	} );

	it( 'shows a choice that is already in the URL', () => {
		renderChoice( '?sourceSlug=source.wordpress.com&dataCenter=ams' );
		expect( screen.getByText( 'Data center: EU West (Amsterdam, Netherlands)' ) ).toBeVisible();
	} );

	it( 'explains after checkout that the choice is final, when the flow reuses the created site', () => {
		persistSignupDestination( '/setup/copy-site/automated-copy' );
		setSignupCompleteFlowName( COPY_SITE_FLOW );
		setSignupCheckoutPageUnloaded( 'true' );
		renderChoice( '?sourceSlug=source.wordpress.com&dataCenter=ams' );
		expect( screen.getByText( 'The data center is already set for this copy.' ) ).toBeVisible();
		expect( screen.queryByText( /EU West/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button' ) ).not.toBeInTheDocument();
	} );

	it( 'shows nothing while the feature is off', () => {
		disable( 'copy-site/data-center' );
		renderChoice();
		expect( screen.queryByText( /Data center/ ) ).not.toBeInTheDocument();
	} );
} );
