/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { addBreadcrumb } from '@automattic/calypso-sentry';
import TraceKit from 'tracekit';
import { vi } from 'vitest';
import { tracksEvents } from 'calypso/lib/analytics/tracks';
import { registerLogger } from 'calypso/lib/catch-js-errors/log';
import wpcom from 'calypso/lib/wp';
import { setupErrorLogger } from '../setup-error-logger';

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	return { ...actual, default: Object.assign( () => 'test', { isEnabled: () => true } ) };
} );
vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( '@automattic/calypso-sentry', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	addBreadcrumb: vi.fn(),
	initSentry: vi.fn(),
} ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { post: vi.fn() } } } ) );
vi.mock( 'tracekit', () => ( { default: { report: { subscribe: vi.fn() } } } ) );
vi.mock( 'calypso/lib/catch-js-errors/log', () => ( { registerLogger: vi.fn() } ) );
vi.mock( 'calypso/state/current-user/selectors', () => ( { getCurrentUserId: () => 0 } ) );
vi.mock( 'calypso/state/ui/selectors', () => ( {
	getSelectedSiteId: () => null,
	getSectionName: () => 'test',
} ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { tracksEvents: { on: vi.fn() } } ) );

const callback = 'service=chatgpt&code=markerCode&state=markerState';
const destination =
	'https://public-api.wordpress.com/oauth2-1/authorize/?chatgpt_resume=markerReference';

afterEach( () => {
	window.history.replaceState( null, '', '/' );
	vi.unstubAllGlobals();
	vi.clearAllMocks();
} );

test.each( [
	[ '/log-in/chatgpt/callback', callback ],
	[ '/start/user', callback ],
	[ '/start/user-social', 'code=markerCode&state=markerState&service=chatgpt' ],
	[ '/start/account', 'service=chatgpt&error=markerError&error_description=markerDetail' ],
	[ '/setup/ai-site-builder/user', callback ],
	[ '/log-in/chatgpt/connector', 'resume=markerReference' ],
	[ '/log-in', 'redirect_to=' + encodeURIComponent( destination ) ],
] )( 'keeps %s handoffs out of current and subsequent diagnostics', ( path, query ) => {
	vi.stubGlobal( 'COMMIT_SHA', 'test' );
	const canonicalPath = path + '?' + query;
	window.history.replaceState( null, '', canonicalPath );
	setupErrorLogger( { getState: () => ( {} ) } );
	const navigate = page.mock.calls[ 0 ][ 1 ];
	const logger = registerLogger.mock.calls[ 0 ][ 0 ];
	navigate( { canonicalPath }, vi.fn() );
	const properties = { url: document.location.href, count: 1 };
	tracksEvents.on.mock.calls[ 0 ][ 1 ]( 'test', properties );
	expect( properties.url ).toBe( document.location.href );
	expect( logger.diagnose().extra.lastTracksEvent ).toEqual( {
		url: window.location.origin + path,
		count: 1,
	} );
	TraceKit.report.subscribe.mock.calls[ 0 ][ 0 ]( {
		message: 'Retry? ' + document.location.href,
		stack: [ { url: document.location.href } ],
	} );
	const serialized = wpcom.req.post.mock.calls[ 0 ][ 0 ].body.error;
	expect( serialized.includes( 'marker' ) ).toBe( false );
	expect( JSON.parse( serialized ) ).toMatchObject( {
		url: window.location.origin + path,
		message: 'Retry? ' + window.location.origin + path,
		calypso_path: path,
		extra: { previous_paths: [ path ] },
	} );
	window.history.replaceState( null, '', '/home' );
	navigate( { canonicalPath: '/home' }, vi.fn() );
	expect( logger.diagnose().extra.previous_paths ).toEqual( [ '/home', path ] );
	logger.sendToApi( logger.diagnose() );
	expect( wpcom.req.post.mock.calls[ 1 ][ 0 ].body.error.includes( 'marker' ) ).toBe( false );
	expect( addBreadcrumb.mock.calls[ 1 ][ 0 ].data ).toMatchObject( { from: path, to: '/home' } );
	expect( JSON.stringify( addBreadcrumb.mock.calls ).includes( 'marker' ) ).toBe( false );
} );
