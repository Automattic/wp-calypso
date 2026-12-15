import { isAutomatticianQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { Provider as ReduxProvider } from 'react-redux';
import { vi } from 'vitest';
import { createReduxStore } from 'calypso/state/create-store';
import { setStore } from 'calypso/state/redux-store';
import { receiveTheme } from 'calypso/state/themes/actions';
import { themeRequestFailure } from 'calypso/state/themes/actions/theme-request-failure';
import ThemeSheetComponent from '../main';

vi.mock( '@automattic/odie-client/src/data', () => ( {
	useManageSupportInteraction: vi.fn().mockReturnValue( {
		startNewInteraction: vi.fn(),
		resolveInteraction: vi.fn(),
		addEventToInteraction: vi.fn(),
	} ),
	useGetZendeskConversation: vi.fn(),
	useOdieChat: vi.fn(),
	broadcastOdieMessage: vi.fn(),
} ) );

vi.mock( 'calypso/lib/analytics/tracks', () => ( {} ) );
vi.mock(
	'calypso/my-sites/themes/theme-preview',
	() => import( 'calypso/components/empty-component' )
);
vi.mock( 'dompurify', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		sanitize: vi.fn().mockImplementation( ( text ) => text ),
	} )
);

const mockWindow = {
	location: {
		hash: '',
		href: 'http://example.com',
		origin: 'http://example.com',
		pathname: '/',
		search: '',
	},
	matchMedia: () => ( {
		matches: false,
		addListener: () => {},
		removeListener: () => {},
	} ),
	scroll: () => {},
};

global.window = mockWindow;
global.document = {
	cookie: '',
	readyState: 'complete',
};

const themeData = {
	name: 'Twenty Sixteen',
	author: 'the WordPress team',
	screenshot:
		'https://i0.wp.com/theme.wordpress.com/wp-content/themes/pub/twentysixteen/screenshot.png',
	description: 'Twenty Sixteen is a modernized take on an ever-popular WordPress layout — ...',
	descriptionLong: '<p>Mumble Mumble</p>',
	download: 'https://public-api.wordpress.com/rest/v1/themes/download/twentysixteen.zip',
	taxonomies: {},
	stylesheet: 'pub/twentysixteen',
	demo_uri: 'https://twentysixteendemo.wordpress.com/',
};

let queryClient;

const TestComponent = ( { themeId, store, teams } ) => {
	queryClient = new QueryClient();
	if ( teams ) {
		queryClient.setQueryData( isAutomatticianQuery().queryKey, { teams } );
	}
	return (
		<ReduxProvider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<ThemeSheetComponent id={ themeId } />
			</QueryClientProvider>
		</ReduxProvider>
	);
};

describe( 'main', () => {
	const staff = [ { slug: 'a8c' } ];
	test.each( [
		[ {}, staff, true, true ],
		[ {}, staff, false, false ],
		[ {}, undefined, true, false ],
		[ {}, [ { slug: 'other' } ], true, false ],
		[ { retired: true }, staff, true, false ],
		[ { soft_launched: true }, staff, true, false ],
	] )(
		'gates Start with AI for theme %j, teams %j and flag %s',
		( overrides, teams, enabled, visible ) => {
			const isEnabled = config.isEnabled;
			vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
				flag === 'themes/start-with-ai' ? enabled : isEnabled( flag )
			);
			const store = createReduxStore();
			setStore( store );
			store.dispatch(
				receiveTheme( { ...themeData, id: 'twentysixteen', ...overrides }, 'wpcom' )
			);
			const markup = renderToString(
				<TestComponent store={ store } teams={ teams } themeId="twentysixteen" />
			);
			expect( markup.includes( 'theme__open-in-button' ) ).toBe( visible );
		}
	);

	afterEach( () => {
		vi.restoreAllMocks();
		queryClient.clear();
		// Reset window hash after each test
		window.location.hash = '';
	} );

	test( "doesn't throw an exception without theme data", () => {
		const store = createReduxStore();
		setStore( store );
		let markup;
		expect( () => {
			markup = renderToString( <TestComponent store={ store } themeId="twentysixteen" /> );
		} ).not.toThrow();
		expect( markup.includes( 'theme__sheet' ) ).toBeTruthy();
	} );

	test( "doesn't throw an exception with theme data", () => {
		const store = createReduxStore();
		setStore( store );
		store.dispatch( receiveTheme( themeData ) );
		let markup;
		expect( () => {
			markup = renderToString( <TestComponent store={ store } themeId="twentysixteen" /> );
		} ).not.toThrow();
		expect( markup.includes( 'theme__sheet' ) ).toBeTruthy();
	} );

	test( "doesn't throw an exception with invalid theme data", () => {
		const store = createReduxStore();
		setStore( store );
		store.dispatch( themeRequestFailure( 'wpcom', 'invalidthemeid', 'not found' ) );
		let markup;
		expect( () => {
			markup = renderToString( <TestComponent store={ store } themeId="invalidthemeid" /> );
		} ).not.toThrow();
		expect( markup.includes( 'empty-content' ) ).toBeTruthy();
	} );
} );
