/**
 * @vitest-environment jsdom
 */
import { waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { loadSiteSpecScriptAndCSS } from '../script-loader';
import { useSiteSpec } from '../use-site-spec';
import type { SiteSpecConfig } from '../utils';

vi.mock( '@automattic/agents-manager/src/auth/calypso-auth-provider', () => {
	const provider = vi.fn();
	return {
		createCalypsoAuthProvider: vi.fn( () => provider ),
		mockAuthProvider: provider,
	};
} );

vi.mock( '../script-loader', () => ( {
	loadSiteSpecScriptAndCSS: vi.fn( () => Promise.resolve() ),
	resetSiteSpecScriptState: vi.fn(),
} ) );

vi.mock( '../utils', async () => ( {
	...( await vi.importActual< typeof import( '../utils' ) >( '../utils' ) ),
	isSiteSpecEnabled: vi.fn( () => true ),
} ) );

vi.mock( '@automattic/i18n-utils', () => ( {
	useLocale: () => 'en',
} ) );

const { createCalypsoAuthProvider, mockAuthProvider } =
	( await import( '@automattic/agents-manager/src/auth/calypso-auth-provider' ) ) as unknown as {
		createCalypsoAuthProvider: Mock;
		mockAuthProvider: Mock;
	};

function TestComponent( { siteSpecConfig }: { siteSpecConfig?: SiteSpecConfig } ) {
	useSiteSpec( { container: '#site-spec', siteSpecConfig } );
	return <div id="site-spec" />;
}

const LOGGED_IN_STATE = { currentUser: { id: 123 } };
const LOGGED_OUT_STATE = { currentUser: { id: null } };

describe( 'useSiteSpec', () => {
	beforeEach( () => {
		window.SiteSpec = { init: vi.fn() };
		createCalypsoAuthProvider.mockClear();
	} );

	afterEach( () => {
		delete window.SiteSpec;
	} );

	it( 'passes the Calypso auth provider to the widget', async () => {
		renderWithProvider( <TestComponent />, { initialState: LOGGED_IN_STATE } );

		await waitFor( () =>
			expect( window.SiteSpec?.init ).toHaveBeenCalledWith(
				expect.objectContaining( { authProvider: mockAuthProvider } )
			)
		);
	} );

	it( 'reports JWT failures for a logged-in user', async () => {
		renderWithProvider( <TestComponent />, { initialState: LOGGED_IN_STATE } );

		await waitFor( () => expect( window.SiteSpec?.init ).toHaveBeenCalled() );
		expect( createCalypsoAuthProvider ).toHaveBeenCalledWith( undefined, {
			logWpcomJwtFailure: true,
		} );
	} );

	it( 'keeps JWT failures quiet for a logged-out visitor', async () => {
		// The flow is a signup flow with builtin auth, so logged-out is the
		// expected initial state and a token miss there is noise, not a bug.
		renderWithProvider( <TestComponent />, { initialState: LOGGED_OUT_STATE } );

		await waitFor( () => expect( window.SiteSpec?.init ).toHaveBeenCalled() );
		expect( createCalypsoAuthProvider ).toHaveBeenCalledWith( undefined, {
			logWpcomJwtFailure: false,
		} );
	} );

	it( 'lets a config-provided auth provider override the default', async () => {
		const customAuthProvider = vi.fn();
		renderWithProvider( <TestComponent siteSpecConfig={ { authProvider: customAuthProvider } } />, {
			initialState: LOGGED_IN_STATE,
		} );

		await waitFor( () =>
			expect( window.SiteSpec?.init ).toHaveBeenCalledWith(
				expect.objectContaining( { authProvider: customAuthProvider } )
			)
		);
	} );

	it( 'still initializes when siteSpecConfig changes while the script is loading', async () => {
		const loadMock = loadSiteSpecScriptAndCSS as Mock;
		let resolveFirstLoad: () => void = () => {};
		const initSpy = vi.fn();

		delete window.SiteSpec;
		// First effect starts loading the script; second effect sees the <script> tag already in DOM
		// and resolves immediately while window.SiteSpec is still undefined.
		loadMock
			.mockImplementationOnce(
				() =>
					new Promise< void >( ( resolve ) => {
						resolveFirstLoad = resolve;
					} )
			)
			.mockResolvedValueOnce( undefined );

		const warnSpy = vi.spyOn( console, 'warn' ).mockImplementation( () => {} );

		const { rerender } = renderWithProvider(
			<TestComponent siteSpecConfig={ { agentId: 'agent-1' } } />,
			{ initialState: LOGGED_IN_STATE }
		);

		rerender( <TestComponent siteSpecConfig={ { agentId: 'agent-2' } } /> );
		await waitFor( () => expect( loadMock ).toHaveBeenCalledTimes( 2 ) );

		window.SiteSpec = { init: initSpy };
		resolveFirstLoad();

		await waitFor( () => expect( initSpy ).toHaveBeenCalledTimes( 1 ) );

		warnSpy.mockRestore();
		loadMock.mockResolvedValue( undefined );
	} );
} );
