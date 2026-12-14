/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import tryTheme from '../try-theme';

vi.mock( '@automattic/calypso-url', () => ( { browserLocation: { replace: vi.fn() } } ) );

describe( 'try-theme flow', () => {
	it( 'makes the site after signup or login, without leaving the flow', async () => {
		const steps = await tryTheme.initialize();

		expect( tryTheme.__experimentalUseBuiltinAuth ).toBe( true );
		expect( steps ).toEqual( [
			expect.objectContaining( { slug: STEPS.TRY_THEME_BUILD.slug, requiresLoggedInUser: true } ),
		] );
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
