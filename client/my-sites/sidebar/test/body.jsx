/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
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
	sites: { items: { [ SITE_ID ]: { ID: SITE_ID, URL: 'https://example.com', jetpack: true } } },
	ui: { selectedSiteId: SITE_ID, sidebarIsCollapsed: false },
	adminMenu: { menus: {}, groupsBySite: {} },
	adminSidebarExpandState: { bySite: {} },
	mySites: { sidebarSections: {} },
};

const buildMenu = ( extraFields = {} ) => [
	{
		...extraFields,
		slug: 'posts',
		title: 'Posts',
		type: 'menu-item',
		url: '/posts/example.com',
		children: [
			{
				parent: 'posts',
				slug: 'all-posts',
				title: 'All Posts',
				type: 'submenu-item',
				url: '/posts/example.com',
			},
		],
	},
];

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
	// Fallback and stored menus reach the sidebar without the data layer's sanitizing.
	test( 'renders a menu item with unexpected fields the same as one without them', () => {
		const { container: expected } = renderSidebar( buildMenu() );
		const { container: actual } = renderSidebar(
			buildMenu( {
				HREF: 'javascript:alert(document.domain)',
				link: 'https://evil.example/',
				style: { color: 'red' },
				onClick: 'alert(1)',
			} )
		);

		expect( normalizeHtml( actual.innerHTML ) ).toBe( normalizeHtml( expected.innerHTML ) );
		expect( actual.querySelector( 'a.sidebar__heading' ) ).toHaveAttribute(
			'href',
			'/posts/example.com'
		);
	} );
} );
