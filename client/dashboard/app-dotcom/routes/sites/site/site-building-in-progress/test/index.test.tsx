/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import nock from 'nock';
import SiteBuildingInProgressScreen from '..';
import { render } from '../../../../../../test-utils';
import type { Site } from '@automattic/api-core';

const site = { ID: 1, slug: 'test-site.wordpress.com' } as Site;

describe( '<SiteBuildingInProgressScreen>', () => {
	test( 'asks for the website content until it’s submitted', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ site.slug }` )
			.query( true )
			.reply( 200, site );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ site.ID }/do-it-for-me/website-content` )
			.query( true )
			.reply( 200, { is_website_content_submitted: false } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/sites/${ site.ID }/purchases` )
			.reply( 200, [] );

		render( <SiteBuildingInProgressScreen siteSlug={ site.slug } /> );

		expect( await screen.findByRole( 'link', { name: 'Provide website content' } ) ).toBeVisible();
	} );
} );
