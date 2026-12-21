/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import nock from 'nock';
import GiftPurchaseSettings from '..';
import { render } from '../../../../test-utils';
import type { Purchase } from '@automattic/api-core';

const purchase = { blog_id: 456 } as Purchase;

describe( '<GiftPurchaseSettings>', () => {
	test( 'shows the link to share while the gift isn’t claimed', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/gifts/456' )
			.query( true )
			.reply( 200, { claim_url: 'https://example.com/claim', is_claimed: false } );

		render( <GiftPurchaseSettings purchase={ purchase } /> );

		expect( await screen.findByRole( 'textbox', { name: 'gift link' } ) ).toHaveValue(
			'https://example.com/claim'
		);
	} );
} );
