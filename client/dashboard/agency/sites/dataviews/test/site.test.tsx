/**
 * @vitest-environment jsdom
 */
import { waitFor } from '@testing-library/react';
import nock from 'nock';
import { render } from '../../../../test-utils';
import { getSiteNameField } from '../site';
import type { AgencySite } from '@automattic/api-core';
import type { NormalizedField } from '@wordpress/dataviews';

function renderName( item: AgencySite ) {
	const field = getSiteNameField();
	const Cell = field.render;
	if ( ! Cell ) {
		throw new Error( 'name has no render' );
	}
	return render( <Cell item={ item } field={ field as NormalizedField< AgencySite > } /> );
}

const jetpackSite = {
	blog_id: 1,
	url: 'example.com',
	blogname: 'Example',
	is_connection_healthy: true,
} as AgencySite;

describe( 'getSiteNameField', () => {
	// The test stub never reports the cell in view, so drop it and let the
	// hook's fallback treat the cell as visible.
	const intersectionObserver = window.IntersectionObserver;
	beforeAll( () => {
		delete ( window as { IntersectionObserver?: unknown } ).IntersectionObserver;
	} );
	afterAll( () => {
		window.IntersectionObserver = intersectionObserver;
	} );

	test( 'flags a Jetpack site whose connection test fails as unreachable', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/jetpack-blogs/1/test-connection' )
			.query( { is_stale_connection_healthy: 'true' } )
			.reply( 200, { connected: false } );

		const { container } = renderName( jetpackSite );

		await waitFor( () => expect( container ).toHaveTextContent( 'Unreachable' ) );
		expect( container ).toHaveTextContent( 'Example' );
	} );

	test( 'shows no badge for a Jetpack site whose connection test passes', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.1/jetpack-blogs/1/test-connection' )
			.query( true )
			.reply( 200, { connected: true } );

		const { container, queryClient } = renderName( jetpackSite );

		await waitFor( () =>
			expect(
				queryClient.getQueryState( [ 'site', 1, 'jetpack-test-connection', true ] )?.status
			).toBe( 'success' )
		);
		expect( container ).toHaveTextContent( 'Example' );
		expect( container ).not.toHaveTextContent( 'Unreachable' );
	} );
} );
