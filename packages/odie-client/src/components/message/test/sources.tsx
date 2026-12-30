/// <reference types="vitest/jsdom" />
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { Sources } from '../sources';
import type { Message } from '../../../types';
import type { ReactNode } from 'react';

const mockNavigate = vi.fn();
const mockTrackEvent = vi.fn();
let mockShowSourcesCount = false;

const SUPPORT_ARTICLE_URL = 'https://wordpress.com/support/domains/';
const WOO_DOC_URL = 'https://woocommerce.com/document/managing-orders/';
const WOO_PRODUCT_URL = 'https://woocommerce.com/products/table-rate-shipping/';
const PAGE_URL = window.location.href;
const onWooCommerceCom = () => jsdom.reconfigure( { url: 'https://woocommerce.com/my-account/' } );

vi.mock( '@automattic/components', () => ( {
	FoldableCard: ( {
		header,
		summary,
		hideSummary,
		children,
	}: {
		header?: ReactNode;
		summary?: ReactNode;
		hideSummary?: boolean;
		children: ReactNode;
	} ) => (
		<div>
			{ header }
			{ ! hideSummary && summary }
			<div>{ children }</div>
		</div>
	),
} ) );

vi.mock( 'react-router-dom', () => ( {
	useNavigate: () => mockNavigate,
} ) );

vi.mock( '../../../context', () => ( {
	useOdieAssistantContext: () => ( {
		trackEvent: mockTrackEvent,
		showSourcesCount: mockShowSourcesCount,
	} ),
} ) );

const renderSources = ( ...urls: string[] ) => {
	const message: Message = {
		content: 'You can manage orders from the Orders screen.',
		role: 'bot',
		type: 'message',
		message_id: 1,
		context: {
			site_id: null,
			sources: urls.map( ( url ) => ( {
				title: 'Managing Orders',
				url,
				heading: '',
				blog_id: 1,
				post_id: 95,
				content: '',
			} ) ),
		},
	};

	return render( <Sources message={ message } isMessageShowingDisclaimer={ false } /> );
};

describe( 'Sources', () => {
	beforeEach( () => {
		mockNavigate.mockClear();
		mockTrackEvent.mockClear();
		mockShowSourcesCount = false;
	} );

	afterEach( () => {
		jsdom.reconfigure( { url: PAGE_URL } );
	} );

	it( 'opens a WordPress.com source in the Help Center article view', async () => {
		renderSources( SUPPORT_ARTICLE_URL );

		const link = screen.getByRole( 'link', { name: 'Managing Orders' } );
		await userEvent.click( link );

		expect( link ).not.toHaveAttribute( 'target' );
		expect( mockNavigate ).toHaveBeenCalledWith( `/post?link=${ SUPPORT_ARTICLE_URL }` );
	} );

	it( 'opens a WooCommerce.com doc in the article view on WooCommerce.com, at its section', async () => {
		onWooCommerceCom();
		renderSources( `${ WOO_DOC_URL }#refunds` );

		const link = screen.getByRole( 'link', { name: 'Managing Orders' } );
		await userEvent.click( link );

		expect( link ).not.toHaveAttribute( 'target' );
		expect( mockNavigate ).toHaveBeenCalledWith(
			`/post?link=${ encodeURIComponent( `${ WOO_DOC_URL }#refunds` ) }`
		);
	} );

	it( 'opens another WooCommerce.com page in a new tab on WooCommerce.com', async () => {
		onWooCommerceCom();
		renderSources( WOO_PRODUCT_URL );

		const link = screen.getByRole( 'link', { name: 'Managing Orders (opens in a new tab)' } );
		await userEvent.click( link );

		expect( link ).toHaveAttribute( 'href', WOO_PRODUCT_URL );
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( link ).toHaveAttribute( 'rel', 'noopener noreferrer' );
		expect( mockNavigate ).not.toHaveBeenCalled();
	} );

	/** Outside WooCommerce.com, sources open as they always have. */
	it( 'keeps a WooCommerce.com source in the article view outside WooCommerce.com', async () => {
		renderSources( WOO_DOC_URL );

		const link = screen.getByRole( 'link', { name: 'Managing Orders' } );
		await userEvent.click( link );

		expect( link ).not.toHaveAttribute( 'target' );
		expect( mockNavigate ).toHaveBeenCalledWith( `/post?link=${ WOO_DOC_URL }` );
	} );

	it( 'records the click on a source', async () => {
		onWooCommerceCom();
		renderSources( WOO_DOC_URL );

		await userEvent.click( screen.getByRole( 'link', { name: /Managing Orders/ } ) );

		expect( mockTrackEvent ).toHaveBeenCalledWith( 'chat_message_action_click', {
			action: 'link',
			in_chat_view: true,
			href: WOO_DOC_URL,
		} );
	} );

	it( 'labels the list "Sources" by default', () => {
		renderSources( SUPPORT_ARTICLE_URL, WOO_DOC_URL );

		expect( screen.getByText( 'Sources' ) ).toBeVisible();
		expect( screen.queryByText( '2 sources' ) ).not.toBeInTheDocument();
	} );

	it( 'counts the listed sources, leaving out repeated ones', () => {
		mockShowSourcesCount = true;
		renderSources( SUPPORT_ARTICLE_URL, WOO_DOC_URL, WOO_DOC_URL );

		expect( screen.getAllByRole( 'link' ) ).toHaveLength( 2 );
		expect( screen.getByText( '2 sources' ) ).toBeVisible();
		expect( screen.queryByText( 'Sources' ) ).not.toBeInTheDocument();
	} );

	it( 'uses the singular for one source', () => {
		mockShowSourcesCount = true;
		renderSources( WOO_DOC_URL );

		expect( screen.getByText( '1 source' ) ).toBeVisible();
	} );
} );
