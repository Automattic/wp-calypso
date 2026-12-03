/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
import { handleSuccess } from 'calypso/state/data-layer/wpcom/sites/admin-menu';
import { MySitesSidebarUnifiedBody } from '../body';
import useSiteMenuItems from '../use-site-menu-items';

vi.mock( '../use-site-menu-items', () => ( { default: vi.fn() } ) );
vi.mock( '../customize', () => ( {
	CustomizeProvider: ( { children } ) => children,
	useCustomizeContext: () => null,
} ) );
vi.mock( '../customize/footer', () => ( { CustomizeFooter: () => null } ) );
vi.mock( 'calypso/lib/promote-post', () => ( {
	PromoteWidgetStatus: { ENABLED: 'enabled' },
	usePromoteWidget: () => 'disabled',
} ) );

const SITE_ID = 73738;
const state = {
	sites: {
		items: {
			[ SITE_ID ]: {
				ID: SITE_ID,
				URL: 'https://example.com',
				jetpack: true,
				options: { admin_url: 'https://example.com/wp-admin/' },
			},
		},
	},
	ui: { selectedSiteId: SITE_ID, sidebarIsCollapsed: false },
	adminMenu: { menus: {}, groupsBySite: {} },
	adminSidebarExpandState: { bySite: {} },
	mySites: { sidebarSections: {} },
};

const unexpectedFields = {
	HREF: 'javascript:alert(document.domain)',
	link: 'https://evil.example/',
	style: { color: 'red' },
	onClick: 'alert(1)',
};

const buildMenu = ( extraFields = {} ) => [
	{
		...extraFields,
		slug: 'posts',
		title: 'Posts',
		type: 'menu-item',
		icon: 'dashicons-admin-post',
		url: '/posts/example.com',
		children: [
			{
				...extraFields,
				parent: 'posts',
				slug: 'all-posts',
				title: 'All Posts',
				type: 'submenu-item',
				url: '/posts/example.com',
			},
		],
	},
	{
		...extraFields,
		slug: 'stats',
		title: 'Stats',
		type: 'menu-item',
		icon: 'dashicons-chart-bar',
		url: '/stats/example.com',
	},
];

const sanitize = ( menu ) => {
	const dispatch = vi.fn();
	handleSuccess( { siteId: SITE_ID }, menu )( dispatch, () => state );
	return dispatch.mock.calls[ 0 ][ 0 ].menu;
};

const renderSidebar = ( menuItems ) => {
	useSiteMenuItems.mockReturnValue( menuItems );
	return render(
		<Provider store={ configureStore()( state ) }>
			<MySitesSidebarUnifiedBody path="/home/example.com" />
		</Provider>
	);
};

// `ExpandableSidebarMenu` generates a random id for `aria-controls`.
const normalizeHtml = ( html ) => html.replace( /menu[0-9a-f-]{36}/g, 'menu-id' );

describe( 'MySitesSidebarUnifiedBody', () => {
	test.each( [
		[ 'sanitized', sanitize ],
		[ 'unsanitized', ( menu ) => menu ],
	] )( 'renders %s menu items with unexpected fields the same as without them', ( _, prepare ) => {
		const { container: expected } = renderSidebar( prepare( buildMenu() ) );
		const { container: actual } = renderSidebar( prepare( buildMenu( unexpectedFields ) ) );

		expect( normalizeHtml( actual.innerHTML ) ).toBe( normalizeHtml( expected.innerHTML ) );
		expect( actual.querySelector( 'a.sidebar__heading' ) ).toHaveAttribute(
			'href',
			'/posts/example.com'
		);
		expect( actual.querySelector( '[href^="javascript:"]' ) ).not.toBeInTheDocument();
		expect( actual.querySelector( '[href="https://evil.example/"]' ) ).not.toBeInTheDocument();
	} );
} );
