/**
 * @vitest-environment jsdom
 */
import { isAutomatticianQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import '@testing-library/jest-dom';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import AddNewSite from '..';
import { queryClient, render } from '../../../../../test-utils';

vi.mock( '@automattic/calypso-config', async ( importActual ) => {
	const { default: actual } = await importActual< typeof import( '@automattic/calypso-config' ) >();
	return {
		__esModule: true,
		default: Object.assign( vi.fn( actual ), actual, { isEnabled: vi.fn() } ),
	};
} );

// The test environment isn't production, so its events are test ones.
const AUDIENCE_PROPS = { is_a11n: 'false', is_test: 'true' };

const INTRO =
	'Connect your AI tool to WordPress.com and allow full access. Then build your site by chatting.';

describe( '<AddNewSite>', () => {
	beforeEach( () => {
		vi.mocked( config.isEnabled ).mockReturnValue( false );
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.reply( 200, { number: 0, teams: [] } );
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	test( 'offers to build on WordPress.com or with your AI', () => {
		render( <AddNewSite context="sites-dashboard" /> );

		const wordpress = screen.getByRole( 'link', {
			name: 'Build on WordPress.com: start a new site',
		} );
		expect( within( wordpress ).getByText( 'Build on WordPress.com' ) ).toBeVisible();
		expect(
			within( wordpress ).getByText( 'Build it yourself or with the WordPress Agent.' )
		).toBeVisible();
		expect( wordpress ).toHaveAttribute( 'href', expect.stringContaining( '/start' ) );
		expect(
			screen.getByRole( 'button', {
				name: 'Build with your AI: start a new site with ChatGPT, Claude or another AI tool',
			} )
		).toBeVisible();
		expect(
			screen.getByText( 'Connect ChatGPT or Claude and build your site by chatting.' )
		).toBeVisible();
	} );

	test( 'opens the AI tool step and goes back to the option that opened it', async () => {
		const user = userEvent.setup();
		const scope = nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/mcp-connections' )
			.reply( 200, { connections: [], access_level: null, other_connections: 0 } );
		const { recordTracksEvent } = render( <AddNewSite context="sites-dashboard" /> );

		await user.click(
			screen.getByRole( 'button', {
				name: 'Build with your AI: start a new site with ChatGPT, Claude or another AI tool',
			} )
		);

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_sites_new_site_action_click_item',
			{ ...AUDIENCE_PROPS, action: 'ai-tool' }
		);
		expect( screen.getByText( INTRO ) ).toHaveFocus();
		expect( screen.queryByText( 'Start a new site' ) ).not.toBeInTheDocument();
		await vi.waitFor( () => expect( scope.isDone() ).toBe( true ) );

		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );

		expect(
			screen.getByRole( 'button', {
				name: 'Build with your AI: start a new site with ChatGPT, Claude or another AI tool',
			} )
		).toHaveFocus();
	} );

	test( 'flags a click from an Automattician', async () => {
		const user = userEvent.setup();
		queryClient.setQueryData( isAutomatticianQuery().queryKey, {
			number: 1,
			teams: [ { slug: 'a8c', title: 'Automattic' } ],
		} );
		const { recordTracksEvent } = render( <AddNewSite context="sites-dashboard" />, {
			queryClient,
		} );

		await user.click( screen.getByRole( 'link', { name: 'Migrate an existing WordPress site' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_sites_new_site_action_click_item',
			{ is_a11n: 'true', is_test: 'true', action: 'migrate' }
		);
	} );

	test( 'shows the Black Friday offer with the coupon during the sale', async () => {
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		vi.setSystemTime( Date.UTC( 2026, 10, 28, 12 ) );

		render( <AddNewSite context="sites-dashboard" /> );

		expect( await screen.findByText( '25% off annual and multi-year plans' ) ).toBeVisible();
		expect(
			screen.getByText( 'That’s up to 66% less than paying monthly. Sale ends December 1.' )
		).toBeVisible();
		const cta = screen.getByRole( 'link', { name: 'Get 25% off' } );
		expect( cta ).toHaveAttribute( 'href', expect.stringContaining( '/setup/onboarding' ) );
		expect( cta ).toHaveAttribute( 'href', expect.stringContaining( 'coupon=BFWPCOM2026' ) );
		expect( screen.queryByRole( 'link', { name: 'Unlock offer' } ) ).not.toBeInTheDocument();
		expect( document.querySelector( '.bf2026-artwork' ) ).toBeInTheDocument();
	} );

	test( 'records the Black Friday and the existing offer click events', async () => {
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		vi.setSystemTime( Date.UTC( 2026, 10, 28, 12 ) );

		const { recordTracksEvent } = render( <AddNewSite context="sites-dashboard" /> );

		const cta = await screen.findByRole( 'link', { name: 'Get 25% off' } );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_bf2026_add_site_promo_view' );

		await userEvent.click( cta );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_bf2026_add_site_promo_click' );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_sites_new_site_action_click_item',
			{ ...AUDIENCE_PROPS, action: 'offer' }
		);
	} );

	test( 'shows the regular offer outside the sale', async () => {
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		vi.setSystemTime( Date.UTC( 2026, 10, 20, 12 ) );

		render( <AddNewSite context="sites-dashboard" /> );

		const cta = await screen.findByRole( 'link', { name: 'Unlock offer' } );
		expect( cta ).not.toHaveAttribute( 'href', expect.stringContaining( 'coupon=' ) );
		expect( screen.queryByText( '25% off annual and multi-year plans' ) ).not.toBeInTheDocument();
		expect( document.querySelector( '.bf2026-artwork' ) ).not.toBeInTheDocument();
	} );

	test( 'shows the Black Friday offer outside the sale when the flag is on', async () => {
		vi.mocked( config.isEnabled ).mockImplementation( ( flag ) => flag === 'black-friday-2026' );
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		vi.setSystemTime( Date.UTC( 2026, 10, 20, 12 ) );

		render( <AddNewSite context="sites-dashboard" /> );

		expect( await screen.findByText( '25% off annual and multi-year plans' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: 'Unlock offer' } ) ).not.toBeInTheDocument();
	} );
} );
