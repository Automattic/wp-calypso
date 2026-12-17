/**
 * @vitest-environment jsdom
 */
import { createReduxStore } from 'calypso/state/create-store';
import { setStore } from 'calypso/state/redux-store';
import { receiveTheme } from 'calypso/state/themes/actions';
import 'calypso/state/themes/init';
import { getSignupUrl } from '../theme-options';

describe( 'theme-options', () => {
	describe( 'getSignupUrl', () => {
		const signupUrl = ( theme, options = {} ) => {
			const store = createReduxStore();
			setStore( store );
			store.dispatch( receiveTheme( theme, 'wpcom' ) );
			return getSignupUrl( store.getState(), theme.id, {
				themeTier: theme.theme_tier,
				...options,
			} );
		};

		it( 'starts a site with a WordPress.com theme in the try-theme flow', () => {
			expect(
				signupUrl( { id: 'issue', stylesheet: 'pub/issue', theme_tier: { slug: 'free' } } )
			).toBe( '/setup/try-theme?theme=issue' );
			expect(
				signupUrl(
					{ id: 'lather', stylesheet: 'pub/lather', theme_tier: { slug: 'premium' } },
					{ styleVariationSlug: 'dark' }
				)
			).toBe( '/setup/try-theme?theme=lather&style_variation=dark' );
		} );

		it( 'sends other themes to signup with the theme', () => {
			expect(
				signupUrl( { id: 'course', stylesheet: 'pub/course', theme_tier: { slug: 'sensei' } } )
			).toMatch( /^\/start\/with-theme\?.*theme=course/ );
			expect(
				signupUrl( {
					id: 'issue',
					stylesheet: 'pub/issue',
					theme_tier: { slug: 'free' },
					retired: true,
				} )
			).toMatch( /^\/start\/with-theme\?.*theme=issue/ );
		} );
	} );
} );
