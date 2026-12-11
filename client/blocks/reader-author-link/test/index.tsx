/**
 * @vitest-environment jsdom
 */
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { vi } from 'vitest';
import ReaderAuthorLink, { ReaderLinkAuthor } from '../index';

vi.mock( 'calypso/reader/stats', () => ( {
	recordAction: () => {},
	recordGaEvent: () => {},
	recordTrackForPost: () => {},
} ) );

vi.mock( 'calypso/blocks/user-avatar/user-hovercard', () => ( {
	__esModule: true,
	default: ( {
		user,
	}: {
		user: { wpcom_login?: string; wpcom_id?: number; display_name?: string };
	} ) => (
		<div
			data-testid="user-hovercard"
			data-wpcom-login={ user.wpcom_login ?? '' }
			data-wpcom-id={ user.wpcom_id ?? '' }
			data-display-name={ user.display_name ?? '' }
		/>
	),
} ) );

vi.mock( '@wordpress/components', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/components' ) >(
		'@wordpress/components'
	) ),
	Popover: ( {
		children,
		onMouseEnter,
		onMouseLeave,
	}: {
		children?: React.ReactNode;
		onMouseEnter?: React.MouseEventHandler;
		onMouseLeave?: React.MouseEventHandler;
	} ) => (
		<div data-testid="popover" onMouseEnter={ onMouseEnter } onMouseLeave={ onMouseLeave }>
			{ children }
		</div>
	),
} ) );

describe( 'ReaderAuthorLink', () => {
	let author: ReaderLinkAuthor;

	beforeEach( () => {
		author = { URL: 'http://wpcalypso.wordpress.com', name: 'Barnaby Blogwit' };
	} );

	test( 'should render children', () => {
		const { container } = render(
			<ReaderAuthorLink author={ author }>Barnaby Blogwit</ReaderAuthorLink>
		);
		expect( container ).toHaveTextContent( 'Barnaby Blogwit' );
	} );

	test( 'should accept a custom class of `test__ace`', () => {
		const { container } = render(
			<ReaderAuthorLink author={ author } className="test__ace">
				xyz
			</ReaderAuthorLink>
		);
		expect( container.firstChild ).toHaveClass( 'test__ace' );
	} );

	test( 'should return null with a undefined author name', () => {
		author.name = undefined;
		const { container } = render( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'should return null with a blocked author name', () => {
		author.name = 'admin';
		const { container } = render( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'should use siteUrl if provided', () => {
		const siteUrl = 'http://discover.wordpress.com';
		render(
			<ReaderAuthorLink author={ author } siteUrl={ siteUrl }>
				xyz
			</ReaderAuthorLink>
		);
		expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', siteUrl );
	} );

	test( 'should use author.URL if site URL is not provided', () => {
		render( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
		expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', author.URL );
	} );

	test( 'should not return a link if siteUrl and author.URL are both missing', () => {
		author.URL = undefined;
		const { container } = render( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
		// Should just return children
		expect( container.firstChild?.nodeName ).toEqual( 'SPAN' );
	} );

	describe( 'user hovercard', () => {
		const wpcomAuthor: ReaderLinkAuthor = { name: 'Matt', wpcom_login: 'matt' };

		beforeEach( () => {
			vi.useFakeTimers();
		} );

		afterEach( () => {
			vi.useRealTimers();
		} );

		test( 'shows hovercard after 200ms hover for wpcom_login with display_name fallback', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			render( <ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink> );

			const link = screen.getByRole( 'link', { name: 'Matt' } );
			expect( link ).toHaveAttribute( 'href', '/reader/users/matt' );
			expect( screen.queryByTestId( 'user-hovercard' ) ).not.toBeInTheDocument();

			await user.hover( link );
			expect( screen.queryByTestId( 'user-hovercard' ) ).not.toBeInTheDocument();

			act( () => vi.advanceTimersByTime( 200 ) );
			const hovercard = screen.getByTestId( 'user-hovercard' );
			expect( hovercard ).toBeVisible();
			expect( hovercard ).toHaveAttribute( 'data-wpcom-login', 'matt' );
			expect( hovercard ).toHaveAttribute( 'data-display-name', 'Matt' );
		} );

		test( 'keeps hovercard open while hovering the popover and hides 100ms after leaving', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			render( <ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink> );

			const link = screen.getByRole( 'link', { name: 'Matt' } );
			await user.hover( link );
			act( () => vi.advanceTimersByTime( 200 ) );

			await user.unhover( link );
			await user.hover( screen.getByTestId( 'popover' ) );
			act( () => vi.advanceTimersByTime( 100 ) );
			expect( screen.getByTestId( 'user-hovercard' ) ).toBeVisible();

			await user.unhover( screen.getByTestId( 'popover' ) );
			act( () => vi.advanceTimersByTime( 100 ) );
			expect( screen.queryByTestId( 'user-hovercard' ) ).not.toBeInTheDocument();
		} );

		test( 'shows hovercard on hover for an author with wpcom_id only', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			render(
				<ReaderAuthorLink author={ { name: 'Jane', URL: 'https://example.com', wpcom_id: 42 } }>
					Jane
				</ReaderAuthorLink>
			);

			await user.hover( screen.getByRole( 'link', { name: 'Jane' } ) );
			act( () => vi.advanceTimersByTime( 200 ) );

			const hovercard = screen.getByTestId( 'user-hovercard' );
			expect( hovercard ).toBeVisible();
			expect( hovercard ).toHaveAttribute( 'data-wpcom-id', '42' );
		} );

		test( 'does not show hovercard for an external author without wpcom_login or wpcom_id', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			render( <ReaderAuthorLink author={ author }>Barnaby Blogwit</ReaderAuthorLink> );

			await user.hover( screen.getByRole( 'link', { name: 'Barnaby Blogwit' } ) );
			act( () => vi.advanceTimersByTime( 200 ) );

			expect( screen.queryByTestId( 'user-hovercard' ) ).not.toBeInTheDocument();
		} );

		test( 'does not show hovercard on keyboard focus', () => {
			render( <ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink> );

			const link = screen.getByRole( 'link', { name: 'Matt' } );
			act( () => link.focus() );
			act( () => vi.advanceTimersByTime( 200 ) );

			expect( screen.queryByTestId( 'user-hovercard' ) ).not.toBeInTheDocument();
		} );

		test( 'dismisses open hovercard on Escape without propagating to document capture listeners', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const documentCaptureListener = vi.fn();
			document.addEventListener( 'keydown', documentCaptureListener, true );

			try {
				render( <ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink> );

				await user.hover( screen.getByRole( 'link', { name: 'Matt' } ) );
				act( () => vi.advanceTimersByTime( 200 ) );
				expect( screen.getByTestId( 'user-hovercard' ) ).toBeVisible();

				await user.keyboard( '{Escape}' );
				expect( screen.queryByTestId( 'user-hovercard' ) ).not.toBeInTheDocument();
				expect( documentCaptureListener ).not.toHaveBeenCalled();

				// Once closed, Escape propagates normally again.
				await user.keyboard( '{Escape}' );
				expect( documentCaptureListener ).toHaveBeenCalledTimes( 1 );
			} finally {
				document.removeEventListener( 'keydown', documentCaptureListener, true );
			}
		} );

		test( 'dismisses open hovercard when clicking the author link', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const onClick = vi.fn();
			render(
				<ReaderAuthorLink author={ wpcomAuthor } onClick={ onClick }>
					Matt
				</ReaderAuthorLink>
			);

			const link = screen.getByRole( 'link', { name: 'Matt' } );
			link.addEventListener( 'click', ( event ) => event.preventDefault() );
			await user.hover( link );
			act( () => vi.advanceTimersByTime( 200 ) );
			expect( screen.getByTestId( 'user-hovercard' ) ).toBeVisible();

			await user.click( link );
			expect( onClick ).toHaveBeenCalledTimes( 1 );
			expect( screen.queryByTestId( 'user-hovercard' ) ).not.toBeInTheDocument();
		} );
	} );
} );
