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
const mockSiteSelectorModal = vi.hoisted( () => vi.fn( () => null ) );
vi.mock( 'calypso/components/theme-site-selector-modal', () => ( {
	default: mockSiteSelectorModal,
} ) );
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

const TestComponent = ( { themeId, store } ) => {
	queryClient = new QueryClient();
	return (
		<ReduxProvider store={ store }>
			<QueryClientProvider client={ queryClient }>
				<ThemeSheetComponent id={ themeId } />
			</QueryClientProvider>
		</ReduxProvider>
	);
};

describe( 'main', () => {
	afterEach( () => {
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

	describe( 'Create a new site, in the Activate picker', () => {
		// A WordPress.com theme's sheet reads Tracks' anonymous id from the cookies, for its demo.
		beforeEach( () => {
			global.document.cookie = '';
		} );

		const newSiteTheme = ( theme ) => {
			const store = createReduxStore();
			setStore( store );
			store.dispatch( receiveTheme( { ...themeData, id: 'twentysixteen', ...theme }, 'wpcom' ) );
			mockSiteSelectorModal.mockClear();
			renderToString( <TestComponent store={ store } themeId="twentysixteen" /> );
			return mockSiteSelectorModal.mock.lastCall?.[ 0 ].newSiteTheme;
		};

		test.each( [ 'free', 'personal', 'premium' ] )(
			'offers a new site with a WordPress.com theme in the %s tier',
			( tier ) => {
				expect( newSiteTheme( { theme_tier: { slug: tier } } ) ).toBe( 'twentysixteen' );
			}
		);

		test( 'offers none with a partner, retired or other theme', () => {
			expect( newSiteTheme( { theme_tier: { slug: 'partner' } } ) ).toBeUndefined();
			expect( newSiteTheme( { theme_tier: { slug: 'sensei' } } ) ).toBeUndefined();
			expect( newSiteTheme( { theme_tier: { slug: 'free' }, retired: true } ) ).toBeUndefined();
			expect(
				newSiteTheme( { theme_tier: { slug: 'free' }, stylesheet: 'twentysixteen' } )
			).toBeUndefined();
		} );
	} );
} );
