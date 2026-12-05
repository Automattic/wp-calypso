/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render as testingLibraryRender, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../test-utils';
import NewsCard from '../index';
import { COLLAPSED_ANNOUNCEMENTS_PREFERENCE } from '../use-collapsed-announcements';
import type { AgencyAnnouncement } from '@automattic/api-core';

const AGENCY_ID = 123;

const event = {
	id: '1',
	type: 'event',
	logo: 'automattic',
	eyebrow: 'Webinar',
	headline: 'Run an AI visibility audit',
	subtitle: 'Automattic for Agencies',
	description: 'Watch an audit run start to finish.\n\nThen scope the project.',
	primaryCta: { label: 'Save your spot', url: 'https://example.com/register', isExternal: true },
	when: { kind: 'event', date: '2099-11-05T15:00:00Z' },
} as AgencyAnnouncement;

const announcement = {
	id: '2',
	type: 'announcement',
	logo: 'pressable',
	eyebrow: 'Limited time offer',
	headline: 'Free Pressable hosting',
	subtitle: 'Automattic for Agencies & Pressable',
	description: 'Choose annual billing for 6 months free.',
	primaryCta: { label: 'View promo details', url: '/hosting/pressable' },
} as AgencyAnnouncement;

function mockAnnouncements( items: AgencyAnnouncement[] ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( `/wpcom/v2/agency/${ AGENCY_ID }/announcements` )
		.reply( 200, items );
}

function mockPreferences( calypso_preferences: Record< string, unknown > = {} ) {
	return nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences } );
}

describe( '<NewsCard>', () => {
	test( 'opens the first item, with each paragraph of its description', async () => {
		mockAnnouncements( [ event, announcement ] );
		render( <NewsCard agencyId={ AGENCY_ID } /> );

		expect( await screen.findByText( 'Watch an audit run start to finish.' ) ).toBeVisible();
		expect( screen.getByText( 'Then scope the project.' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /Save your spot/ } ) ).toBeVisible();
		expect(
			screen.queryByText( 'Choose annual billing for 6 months free.' )
		).not.toBeInTheDocument();
	} );

	test( 'closes the item that opens by default', async () => {
		const user = userEvent.setup();
		mockAnnouncements( [ event, announcement ] );
		render( <NewsCard agencyId={ AGENCY_ID } /> );

		const [ row ] = await screen.findAllByRole( 'button', { name: /Run an AI visibility\saudit/ } );
		await user.click( row );

		expect( screen.queryByText( 'Watch an audit run start to finish.' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByText( 'Choose annual billing for 6 months free.' )
		).not.toBeInTheDocument();
	} );

	test( 'saves the item the user closes', async () => {
		const user = userEvent.setup();
		mockPreferences();
		const save = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/me/preferences', ( body ) => {
				expect( body.calypso_preferences[ COLLAPSED_ANNOUNCEMENTS_PREFERENCE ] ).toEqual( [ '1' ] );
				return true;
			} )
			.query( true )
			.reply( 200, { calypso_preferences: { [ COLLAPSED_ANNOUNCEMENTS_PREFERENCE ]: [ '1' ] } } );
		mockAnnouncements( [ event, announcement ] );
		render( <NewsCard agencyId={ AGENCY_ID } /> );

		expect( await screen.findByText( 'Watch an audit run start to finish.' ) ).toBeVisible();
		const [ row ] = screen.getAllByRole( 'button', { name: /Run an AI visibility\saudit/ } );
		await user.click( row );

		await waitFor( () => expect( save.isDone() ).toBe( true ) );
	} );

	test( 'leaves a closed item closed', async () => {
		mockPreferences( { [ COLLAPSED_ANNOUNCEMENTS_PREFERENCE ]: [ '1' ] } );
		mockAnnouncements( [ event, announcement ] );
		const { queryClient } = render( <NewsCard agencyId={ AGENCY_ID } /> );

		expect( await screen.findByText( 'Run an AI visibility audit' ) ).toBeVisible();
		await waitFor( () =>
			expect( queryClient.getQueryState( [ 'me', 'preferences' ] )?.status ).toBe( 'success' )
		);
		expect( screen.queryByText( 'Watch an audit run start to finish.' ) ).not.toBeInTheDocument();
	} );

	test( 'filters the list by type', async () => {
		const user = userEvent.setup();
		const recordTracksEvent = vi.fn();
		mockAnnouncements( [ event, announcement ] );
		render( <NewsCard agencyId={ AGENCY_ID } recordTracksEvent={ recordTracksEvent } /> );

		const filters = await screen.findByRole( 'group', { name: 'Show' } );
		await user.click( within( filters ).getByRole( 'button', { name: /Announcements/ } ) );

		expect( screen.getByText( 'Free Pressable hosting' ) ).toBeVisible();
		expect( screen.queryByText( 'Run an AI visibility audit' ) ).not.toBeInTheDocument();
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_overview_news_filter_click', {
			filter: 'announcement',
		} );
	} );

	test( 'picking the selected filter again goes back to All', async () => {
		const user = userEvent.setup();
		mockAnnouncements( [ event, announcement ] );
		render( <NewsCard agencyId={ AGENCY_ID } /> );

		const filters = await screen.findByRole( 'group', { name: 'Show' } );
		const all = within( filters ).getByRole( 'button', { name: /All/ } );
		const announcements = within( filters ).getByRole( 'button', { name: /Announcements/ } );

		await user.click( announcements );
		expect( announcements ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( all ).toHaveAttribute( 'aria-pressed', 'false' );

		await user.click( announcements );
		expect( all ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( screen.getByText( 'Run an AI visibility audit' ) ).toBeVisible();
	} );

	test( 'tracks opening an item and clicking its action', async () => {
		const user = userEvent.setup();
		const recordTracksEvent = vi.fn();
		mockAnnouncements( [ event, announcement ] );
		render(
			<NewsCard
				agencyId={ AGENCY_ID }
				recordTracksEvent={ recordTracksEvent }
				shouldUseRouterLink={ false }
			/>
		);

		// The row and its chevron are both toggles named after the headline; click the row.
		const [ row ] = await screen.findAllByRole( 'button', { name: /Free Pressable\shosting/ } );
		await user.click( row );
		await user.click( screen.getByRole( 'link', { name: 'View promo details' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_overview_news_item_open', {
			placement: 'overview',
			announcement_id: '2',
			announcement_type: 'announcement',
		} );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_overview_event_cta_click', {
			placement: 'overview',
			announcement_id: '2',
			announcement_type: 'announcement',
			cta_id: 'primary',
			cta_url: '/hosting/pressable',
			cta_label: 'View promo details',
			cta_is_external: false,
		} );
	} );

	test( 'renders outside the dashboard’s providers, as on the A4A Overview', async () => {
		mockAnnouncements( [ event ] );
		const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
		testingLibraryRender(
			<QueryClientProvider client={ queryClient }>
				<NewsCard agencyId={ AGENCY_ID } shouldUseRouterLink={ false } />
			</QueryClientProvider>
		);

		expect( await screen.findByText( 'Watch an audit run start to finish.' ) ).toBeVisible();
		expect( screen.getByText( 'Nov 5' ) ).toBeVisible();
	} );

	test( 'maps dashboard paths with getCtaUrl and leaves external links alone', async () => {
		const user = userEvent.setup();
		mockAnnouncements( [ event, announcement ] );
		render(
			<NewsCard
				agencyId={ AGENCY_ID }
				shouldUseRouterLink={ false }
				getCtaUrl={ ( url ) => `/marketplace${ url }` }
			/>
		);

		expect( await screen.findByRole( 'link', { name: /Save your spot/ } ) ).toHaveAttribute(
			'href',
			'https://example.com/register'
		);

		const [ row ] = await screen.findAllByRole( 'button', { name: /Free Pressable\shosting/ } );
		await user.click( row );
		expect( screen.getByRole( 'link', { name: 'View promo details' } ) ).toHaveAttribute(
			'href',
			'/marketplace/hosting/pressable'
		);
	} );

	test( 'drops actions whose links aren’t https or a dashboard path', async () => {
		mockAnnouncements( [
			{
				...event,
				// eslint-disable-next-line no-script-url
				primaryCta: { label: 'Run a script', url: 'javascript:alert(1)', isExternal: true },
				// Browsers drop the tab, so this is `//example.com/elsewhere`.
				secondaryCta: { label: 'Leave the dashboard', url: '/\t/example.com/elsewhere' },
			} as AgencyAnnouncement,
		] );
		render( <NewsCard agencyId={ AGENCY_ID } shouldUseRouterLink={ false } /> );

		expect( await screen.findByText( 'Watch an audit run start to finish.' ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: /Run a script/ } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: /Leave the dashboard/ } ) ).not.toBeInTheDocument();
	} );

	test( 'shows nothing when there are no announcements', async () => {
		const scope = mockAnnouncements( [] );
		render( <NewsCard agencyId={ AGENCY_ID } /> );

		await waitFor( () => expect( scope.isDone() ).toBe( true ) );
		expect( screen.queryByText( 'News and updates' ) ).not.toBeInTheDocument();
	} );
} );
