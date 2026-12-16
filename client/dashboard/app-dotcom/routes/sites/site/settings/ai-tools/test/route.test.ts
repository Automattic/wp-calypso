/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import nock from 'nock';
import {
	mockSite,
	mockSiteSettings,
	mockTeams,
	mockUserSettings,
	renderRoute,
	testSite,
} from '../../../../../../../test-utils/render-route';
import '../../connect-ai-agent/setup';
import '../../wordpress-agent';
import '../../agent-permissions/read';
import '../../../layout';

describe( '/sites/$siteSlug/settings/ai-tools', () => {
	beforeEach( () => {
		config.enable( 'wordpress-ai-tools' );
		config.enable( 'mcp-settings' );
		mockPreferences();
		mockSiteSettings();
		mockSite();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ testSite.ID }/big-sky-plugin` )
			.query( true )
			.reply( 200, {} )
			.persist();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/me/settings' )
			.query( true )
			.reply( 200, {} )
			.persist();
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.query( true )
			.reply( 200, { number: 0, teams: [] } );
	} );

	afterEach( () => {
		config.disable( 'wordpress-ai-tools' );
		config.disable( 'mcp-settings' );
	} );

	test.each( [
		[ '', '/settings/wordpress-agent', 'WordPress Agent' ],
		[ '/read#posts', '/settings/agent-permissions/read', 'Read' ],
		[ '/setup', '/settings/connect-ai-agent/setup', 'Manual setup' ],
	] )( 'redirects settings/ai-tools%s to %s', async ( from, to, heading ) => {
		const { router } = renderRoute( `/sites/${ testSite.slug }/settings/ai-tools${ from }` );

		expect( await screen.findByRole( 'heading', { name: heading, level: 1 } ) ).toBeVisible();
		expect( router.state.location.pathname ).toBe( `/sites/${ testSite.slug }${ to }` );
		expect( router.state.location.hash ).toBe( from.split( '#' )[ 1 ] ?? '' );
	} );
} );
