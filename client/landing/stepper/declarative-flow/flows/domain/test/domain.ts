/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { ProcessingResult } from '../../../internals/steps-repository/processing-step/constants';
import domain from '../domain';

vi.mock( 'calypso/landing/stepper/hooks/use-site-data', () => ( {
	useSiteData: () => ( { siteSlug: 'example.wordpress.com', site: { ID: 123 } } ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => new URLSearchParams(),
} ) );

const SETUP_URL = 'https://my.wordpress.com/domains/%s/domain-connection-setup';

beforeEach( () => {
	vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	window.history.replaceState(
		null,
		'',
		`/setup/domain/use-my-domain?domainConnectionSetupUrl=${ encodeURIComponent( SETUP_URL ) }`
	);
} );

afterEach( () => {
	vi.restoreAllMocks();
	window.history.replaceState( null, '', '/' );
} );

test( 'sends an existing mapping to its connection setup without failing the submission', async () => {
	const { result } = renderHook( () =>
		domain.useStepNavigation.call( domain, 'use-my-domain', vi.fn() )
	);

	await expect(
		result.current.submit( {
			slug: 'use-my-domain',
			providedDependencies: { ownershipVerificationCompleted: true, domain: 'example.com' },
		} )
	).resolves.toBeUndefined();
	expect( browserLocation.assign ).toHaveBeenCalledWith(
		'https://my.wordpress.com/domains/example.com/domain-connection-setup'
	);
} );

// A cart helper that throws inside the pending action makes the processing step submit FAILURE.
// The error step replaces processing, so Back does not run the failed cart request again.
test( 'replaces processing with the error step when processing fails', async () => {
	const navigate = vi.fn();
	const { result } = renderHook( () =>
		domain.useStepNavigation.call( domain, 'processing', navigate )
	);

	await result.current.submit( {
		slug: 'processing',
		providedDependencies: { processingResult: ProcessingResult.FAILURE, isCartRejection: false },
	} );

	expect( navigate ).toHaveBeenCalledWith( 'error', { errorReason: 'processing_failed' }, true );
} );

test( 'ignores a connection setup URL on another site', async () => {
	window.history.replaceState(
		null,
		'',
		`/setup/domain/use-my-domain?domainConnectionSetupUrl=${ encodeURIComponent(
			'https://evil.example/%s'
		) }`
	);
	const { result } = renderHook( () =>
		domain.useStepNavigation.call( domain, 'use-my-domain', vi.fn() )
	);

	await result.current.submit( {
		slug: 'use-my-domain',
		providedDependencies: { ownershipVerificationCompleted: true, domain: 'example.com' },
	} );
	const [ destination ] = vi.mocked( browserLocation.assign ).mock.calls[ 0 ];
	expect( destination ).not.toContain( 'evil.example' );
	expect( destination ).toMatch( /\/sites\/example\.wordpress\.com\/domains$/ );
} );
