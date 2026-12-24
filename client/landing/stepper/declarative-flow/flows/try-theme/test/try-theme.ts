/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import tryTheme from '../try-theme';

vi.mock( '@automattic/calypso-url', () => ( { browserLocation: { replace: vi.fn() } } ) );

describe( 'try-theme flow', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	it( 'makes the site without asking a visitor to sign in first', async () => {
		const steps = await tryTheme.initialize();

		expect( steps ).toEqual( [ expect.objectContaining( { slug: STEPS.TRY_THEME_BUILD.slug } ) ] );
		expect( steps[ 0 ] ).not.toHaveProperty( 'requiresLoggedInUser' );
	} );

	it( 'signs the visitor in, or up, inside Stepper with require_account=1', async () => {
		window.history.replaceState( null, '', '/setup/try-theme?theme=issue&require_account=1' );

		const steps = await tryTheme.initialize();

		expect( steps ).toEqual( [ expect.objectContaining( { slug: STEPS.TRY_THEME_BUILD.slug } ) ] );
		expect( steps[ 0 ] ).toHaveProperty( 'requiresLoggedInUser', true );
		expect( tryTheme.__experimentalUseBuiltinAuth ).toBe( true );
	} );

	it( 'sends a visitor without a theme to the showcase', () => {
		const { submit } = tryTheme.useStepNavigation(
			STEPS.TRY_THEME_BUILD.slug as never,
			vi.fn() as never
		);

		submit( { slug: STEPS.TRY_THEME_BUILD.slug, providedDependencies: { action: 'no-theme' } } );

		expect( browserLocation.replace ).toHaveBeenCalledWith( '/themes' );
	} );
} );
