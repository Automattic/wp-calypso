/**
 * @vitest-environment jsdom
 */
import { render, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useSkipPlansStep } from '../../../../helpers/skip-plans-step';
import UseMyDomain from '../index';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

let mockUseMyDomainProps: Record< string, ( ...args: unknown[] ) => void > = {};
vi.mock( 'calypso/components/domains/use-my-domain', () => ( {
	default: ( props: typeof mockUseMyDomainProps ) => {
		mockUseMyDomainProps = props;
		return null;
	},
} ) );
vi.mock( 'calypso/components/data/query-products-list', () => ( { default: () => null } ) );
vi.mock( 'calypso/my-sites/checkout/calypso-shopping-cart-provider', () => ( {
	default: ( { children }: { children: React.ReactNode } ) => children,
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-site-data', () => ( {
	useSiteData: () => ( { site: { ID: 123, slug: 'example.wordpress.com' } } ),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => new URLSearchParams(),
} ) );
vi.mock( 'react-redux', async () => ( {
	...( await vi.importActual< typeof import( 'react-redux' ) >( 'react-redux' ) ),
	useSelector: () => undefined,
} ) );
vi.mock( 'react-router', async () => ( {
	...( await vi.importActual< typeof import( 'react-router' ) >( 'react-router' ) ),
	useLocation: () => ( { pathname: '/setup/domain/use-my-domain', search: '' } ),
} ) );

test( 'submits a domain already connected to the site as an existing mapping', () => {
	const submit = vi.fn();
	render(
		<UseMyDomain
			flow="domain"
			stepName="use-my-domain"
			navigation={ { submit, goBack: vi.fn(), goNext: vi.fn() } }
		/>
	);

	mockUseMyDomainProps.onAlreadyConnected( { domain: 'example.com' } );

	expect( submit ).toHaveBeenCalledWith( {
		ownershipVerificationCompleted: true,
		domain: 'example.com',
	} );
} );

test.each( [ true, false, undefined ] )(
	'passes replace: %s from the domain input to the flow',
	( replace ) => {
		const submit = vi.fn();
		render(
			<UseMyDomain
				flow="onboarding"
				stepName="use-my-domain"
				navigation={ { submit, goBack: vi.fn(), goNext: vi.fn() } }
			/>
		);

		mockUseMyDomainProps.onNextStep( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
			replace,
		} );

		expect( submit ).toHaveBeenCalledWith( {
			mode: 'transfer-or-connect',
			domain: 'example.com',
			replace,
			shouldSkipSubmitTracking: true,
		} );
	}
);

test( 'resubmitting a domain connection records the preselected plan only once', async () => {
	const navigate = vi.fn();
	const load = () =>
		renderHook( () => useSkipPlansStep( navigate, 'onboarding', 'use-my-domain' ) );
	let { result } = load();
	const submit = () => result.current( 'personal-bundle' );
	render(
		<UseMyDomain
			flow="onboarding"
			stepName="use-my-domain"
			navigation={ { submit, goBack: vi.fn(), goNext: vi.fn() } }
		/>
	);

	await mockUseMyDomainProps.onConnect( { domain: 'example.com' } );
	// Back from checkout reloads the domain input. Continuing pushes a new entry.
	result = load().result;
	window.history.pushState( null, '' );
	await mockUseMyDomainProps.onConnect( { domain: 'example.com' } );

	expect( navigate ).toHaveBeenCalledTimes( 2 );
	expect( recordTracksEvent ).toHaveBeenCalledTimes( 1 );
} );
