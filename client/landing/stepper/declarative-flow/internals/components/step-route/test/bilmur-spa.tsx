/**
 * @vitest-environment jsdom
 */
import { act, fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';
import type StepRouteComponent from '../';
import type { Flow } from '../../../types';
import type { ComponentProps } from 'react';

const { startNavigation, completeNavigation } = vi.hoisted( () => ( {
	startNavigation: vi.fn(),
	completeNavigation: vi.fn(),
} ) );

vi.mock( 'calypso/lib/bilmur-spa/module', () => ( { startNavigation, completeNavigation } ) );
vi.mock( 'calypso/state/current-user/selectors', () => ( { isUserLoggedIn: () => true } ) );
vi.mock( '../hooks/use-step-route-tracking' );
vi.mock( '../../../analytics/record-page-view' );
vi.mock( 'calypso/landing/stepper/hooks/use-login-url-for-flow', () => ( {
	useLoginUrlForFlow: () => '/log-in',
} ) );
vi.mock( 'calypso/signup/signup-header', () => ( { default: () => null } ) );
vi.mock( 'calypso/landing/stepper/utils/performance-tracking', () => ( {
	StepperPerformanceTrackerStop: () => null,
} ) );

const flow: Flow = {
	name: 'test-flow',
	useSteps: () => [],
	useStepNavigation: () => ( { submit() {} } ),
	isSignupFlow: false,
};

type Options = Pick< ComponentProps< typeof StepRouteComponent >, 'isResolving' >;

let unmount: () => void;

// The integration keeps its state at the module level, so each test gets a fresh copy of it,
// and of the modules that have to be the same ones that the component imports.
async function renderSteps( initialPath = '/setup/test-flow/domains', options: Options = {} ) {
	vi.resetModules();
	const { BrowserRouter, Link, Navigate, Route, Routes } = await import( 'react-router-dom' );
	const { renderWithProvider } = await import( 'calypso/test-helpers/testing-library' );
	const { default: StepRoute } = await import( '../' );
	window.history.replaceState( null, '', initialPath );

	function App( { isResolving = false }: Options ) {
		return (
			<BrowserRouter basename="/setup">
				<Link to="/test-flow/plans?tab=yearly#details">Go to plans</Link>
				<Link to="/test-flow/domains?tab=general#details">Change query and hash</Link>
				<Link to="/test-flow/processing">Go to a step that stays checking</Link>
				<Link to="/test-flow">Redirect to first step</Link>
				<Routes>
					{ ( [ 'domains', 'plans', 'processing' ] as const ).map( ( slug ) => (
						<Route
							key={ slug }
							path={ `/test-flow/${ slug }/:lang?` }
							element={
								<StepRoute
									key={ slug }
									step={ { slug, asyncComponent: vi.fn() } }
									flow={ flow }
									isResolving={ slug === 'processing' || isResolving }
									renderStep={ () => <div>Step content</div> }
									navigate={ vi.fn() }
								/>
							}
						/>
					) ) }
					<Route path="/test-flow" element={ <Navigate to="/test-flow/domains" replace /> } />
				</Routes>
			</BrowserRouter>
		);
	}

	const view = renderWithProvider( <App { ...options } /> );
	unmount = view.unmount;
	return ( nextOptions: Options ) => view.rerender( <App { ...nextOptions } /> );
}

const click = ( text: string ) =>
	act( async () => {
		fireEvent.click( screen.getByText( text ) );
	} );

const signalledNavigations = () =>
	startNavigation.mock.calls.map( ( [ name, path ] ) => [ name, path ] );
const startedKeys = () => startNavigation.mock.calls.map( ( [ , , key ] ) => key );
const completedKeys = () => completeNavigation.mock.calls.map( ( [ key ] ) => key );

describe( 'Stepper bilmur-spa navigations', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	afterEach( () => {
		unmount();
		window.history.replaceState( null, '', '/' );
	} );

	it( 'signals a navigation with its flow, step and path, and its completion once rendered', async () => {
		await renderSteps();

		await click( 'Go to plans' );

		expect( signalledNavigations() ).toEqual( [
			[ '/setup/test-flow/plans', '/setup/test-flow/plans?tab=yearly' ],
		] );
		expect( completedKeys() ).toEqual( startedKeys() );
	} );

	it( 'leaves out the page load, along with a redirect that happens during it', async () => {
		await renderSteps( '/setup/test-flow' );

		expect( window.location.pathname ).toBe( '/setup/test-flow/domains' );
		expect( startNavigation ).not.toHaveBeenCalled();
		expect( completeNavigation ).not.toHaveBeenCalled();
	} );

	it( 'leaves out changes of query and hash', async () => {
		await renderSteps();

		await click( 'Change query and hash' );

		expect( startNavigation ).not.toHaveBeenCalled();
	} );

	it( 'completes a navigation only once the checks of the flow are done', async () => {
		const rerender = await renderSteps();
		rerender( { isResolving: true } );

		await click( 'Go to plans' );
		expect( startNavigation ).toHaveBeenCalledTimes( 1 );
		expect( completeNavigation ).not.toHaveBeenCalled();

		rerender( { isResolving: false } );
		expect( completedKeys() ).toEqual( startedKeys() );
	} );

	it( 'signals a redirect as a navigation that replaces the one it interrupts', async () => {
		await renderSteps();

		await click( 'Go to a step that stays checking' );
		await click( 'Redirect to first step' );

		expect( signalledNavigations() ).toEqual( [
			[ '/setup/test-flow/processing', '/setup/test-flow/processing' ],
			[ '/setup/test-flow/domains', '/setup/test-flow/domains' ],
		] );
		expect( completedKeys() ).toEqual( [ startedKeys()[ 1 ] ] );
	} );
} );
