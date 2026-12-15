/**
 * @vitest-environment jsdom
 */
import { analyticsEvents } from '@automattic/calypso-analytics';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import preferences from 'calypso/state/preferences/reducer';
import route from 'calypso/state/route/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderPostCard from '../index';

const post = {
	ID: 1,
	site_ID: 2,
	URL: 'https://example.com/post',
	title: 'A post on the writer’s site',
	date: '2026-12-01T00:00:00Z',
	short_URL: 'https://example.com/?p=1',
};

// jsdom cannot navigate, so keep link clicks from logging "Not implemented" errors.
const preventNavigation = ( event ) => event.preventDefault();

describe( 'ReaderPostCard clickouts', () => {
	let permalinkClicks;

	beforeAll( () => {
		document.addEventListener( 'click', preventNavigation );
	} );

	afterAll( () => {
		document.removeEventListener( 'click', preventNavigation );
	} );
	const recordPermalinkClick = ( name, properties ) => {
		if ( name === 'calypso_reader_permalink_click' ) {
			permalinkClicks.push( { source: properties.source, click_type: properties.click_type } );
		}
	};

	beforeEach( () => {
		permalinkClicks = [];
		analyticsEvents.on( 'record-event', recordPermalinkClick );
	} );

	afterEach( () => {
		analyticsEvents.off( 'record-event', recordPermalinkClick );
	} );

	it( 'records a single permalink click when following a Recent title to the original site', async () => {
		const user = userEvent.setup();
		renderWithProvider( <ReaderPostCard post={ post } streamKey="following" />, {
			reducers: { preferences, route },
			initialState: { route: { path: { current: '/reader' } } },
		} );

		await user.click( screen.getByRole( 'link', { name: post.title } ) );

		expect( permalinkClicks ).toStrictEqual( [ { source: 'card_title', click_type: 'click' } ] );
	} );

	// Middle-clicks reach React as `auxclick`. A right-click fires `contextmenu` and a
	// right-button `auxclick`, but opening the menu doesn't follow the link.
	it.each( [
		[
			'a ctrl-click',
			async ( user, target ) => {
				await user.keyboard( '{Control>}' );
				await user.pointer( { keys: '[MouseLeft]', target } );
				await user.keyboard( '{/Control}' );
			},
			[ { source: 'card_title_with_modifier', click_type: 'click' } ],
		],
		[
			'a middle-click',
			( user, target ) => user.pointer( { keys: '[MouseMiddle]', target } ),
			[ { source: 'card_title_with_modifier', click_type: 'middle_click' } ],
		],
		[ 'a right-click', ( user, target ) => user.pointer( { keys: '[MouseRight]', target } ), [] ],
	] )( 'records the clickouts from %s on the title', async ( _, press, expected ) => {
		const user = userEvent.setup();
		renderWithProvider( <ReaderPostCard post={ post } onClick={ () => {} } />, {
			reducers: { preferences, route },
			initialState: { route: { path: { current: '/reader' } } },
		} );

		await press( user, screen.getByRole( 'link', { name: post.title } ) );

		expect( permalinkClicks ).toStrictEqual( expected );
	} );
} );
