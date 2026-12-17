import { vi } from 'vitest';
import { getRedirectAfterAccept, isSameEmail } from '../utils';

vi.mock( 'calypso/lib/logmein', () => ( {
	logmeinUrl: ( url: string, backUrl?: string ) => backUrl ?? `${ url }?logmein=direct`,
} ) );

function createInvite( overrides = {} ) {
	return {
		site: {
			URL: 'https://example.com',
			title: 'Test Site',
			is_wpforteams_site: false,
			ID: '123',
			domain: 'example.com',
			admin_url: 'https://example.com/wp-admin/',
			is_vip: false,
			...( overrides as Record< string, unknown > ),
		},
		role: 'administrator',
		...overrides,
	};
}

describe( 'getRedirectAfterAccept', () => {
	describe( 'garden sites', () => {
		it( 'redirects to admin_url for garden site with administrator role', () => {
			const invite = createInvite( {
				site: {
					...createInvite().site,
					is_garden_site: true,
				},
			} );

			expect( getRedirectAfterAccept( invite ) ).toBe( 'https://example.com/wp-admin/' );
		} );

		it( 'redirects to admin_url for garden site with shop_manager role', () => {
			const invite = createInvite( {
				role: 'shop_manager',
				site: {
					...createInvite().site,
					is_garden_site: true,
				},
			} );

			expect( getRedirectAfterAccept( invite ) ).toBe( 'https://example.com/wp-admin/' );
		} );

		it( 'redirects to site URL for garden site with viewer role', () => {
			const invite = createInvite( {
				role: 'viewer',
				site: {
					...createInvite().site,
					is_garden_site: true,
				},
			} );

			expect( getRedirectAfterAccept( invite ) ).toBe( 'https://example.com' );
		} );

		it( 'redirects to site URL for garden site with follower role', () => {
			const invite = createInvite( {
				role: 'follower',
				site: {
					...createInvite().site,
					is_garden_site: true,
				},
			} );

			expect( getRedirectAfterAccept( invite ) ).toBe( 'https://example.com' );
		} );

		it( 'does not treat is_garden_site=false as a garden site', () => {
			const invite = createInvite( {
				role: 'viewer',
				site: {
					...createInvite().site,
					is_garden_site: false,
				},
			} );

			const result = getRedirectAfterAccept( invite );
			expect( result ).not.toBe( 'https://example.com' );
		} );
	} );

	describe( 'non-garden, non-vip sites', () => {
		it.each( [ 'administrator', 'editor', 'author', 'contributor', 'shop_manager', 'subscriber' ] )(
			'redirects to the joined site’s wp-admin for the %s role',
			( role ) => {
				const invite = createInvite( { role } );

				expect( getRedirectAfterAccept( invite ) ).toBe(
					'https://example.com/wp-admin/?logmein=direct'
				);
			}
		);

		it( 'falls back to the posts list when the site has no admin_url', () => {
			const invite = createInvite( {
				site: { ...createInvite().site, admin_url: '' },
			} );

			expect( getRedirectAfterAccept( invite ) ).toBe( '/posts/123?logmein=direct' );
		} );

		it( 'redirects to /reader for viewer without garden', () => {
			const invite = createInvite( { role: 'viewer' } );

			expect( getRedirectAfterAccept( invite ) ).toBe( 'https://wordpress.com/reader' );
		} );
	} );
} );

describe( 'isSameEmail', () => {
	it( 'ignores letter case', () => {
		expect( isSameEmail( 'RevErinHougland@gmail.com', 'reverinhougland@gmail.com' ) ).toBe( true );
	} );

	it( 'ignores surrounding whitespace', () => {
		expect( isSameEmail( ' me@example.com ', 'me@example.com' ) ).toBe( true );
	} );

	it( 'rejects different addresses', () => {
		expect( isSameEmail( 'me@example.com', 'me+other@example.com' ) ).toBe( false );
	} );

	it( 'rejects missing or empty addresses', () => {
		expect( isSameEmail( undefined, 'me@example.com' ) ).toBe( false );
		expect( isSameEmail( 'me@example.com', null ) ).toBe( false );
		expect( isSameEmail( '', '' ) ).toBe( false );
	} );
} );
