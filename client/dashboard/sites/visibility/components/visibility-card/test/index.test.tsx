/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import nock from 'nock';
import { render } from '../../../../../test-utils';
import VisibilityCard from '../index';
import type { Site } from '@automattic/api-core';

const preview = {
	ID: 77,
	slug: 'test.wordpress.com',
	is_wpcom_atomic: true,
	plan: { is_free: true },
} as unknown as Site;

const shareUrl = 'https://test.wordpress.com/?share=abc';

function mockPreview() {
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/wow-funnel/pending' )
		.query( true )
		.reply( 200, {
			preview_sites: [ { blog_id: preview.ID, site_slug: preview.slug, share_url: shareUrl } ],
		} );
}

describe( '<VisibilityCard>', () => {
	test( 'links a preview site to its visibility settings without a copy control', async () => {
		mockPreview();

		render( <VisibilityCard site={ preview } /> );

		expect( await screen.findByRole( 'link', { name: /Coming soon/ } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( 'site-visibility' )
		);
		expect( screen.queryByRole( 'button', { name: /share link/ } ) ).not.toBeInTheDocument();
	} );
} );
