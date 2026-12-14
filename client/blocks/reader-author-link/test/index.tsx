/**
 * @vitest-environment jsdom
 */
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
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
			role="dialog"
			aria-label={ `User Profile: ${ user.display_name ?? '' }` }
			data-wpcom-login={ user.wpcom_login ?? '' }
			data-wpcom-id={ user.wpcom_id ?? '' }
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

const renderLink = ( ui: React.ReactElement, { loggedIn = true } = {} ) =>
	renderWithProvider( ui, {
		initialState: { currentUser: { id: loggedIn ? 1 : null } },
	} );

describe( 'ReaderAuthorLink', () => {
	let author: ReaderLinkAuthor;

	beforeEach( () => {
		author = { URL: 'http://wpcalypso.wordpress.com', name: 'Barnaby Blogwit' };
	} );

	test( 'should render children', () => {
		const { container } = renderLink(
			<ReaderAuthorLink author={ author }>Barnaby Blogwit</ReaderAuthorLink>
		);
		expect( container ).toHaveTextContent( 'Barnaby Blogwit' );
	} );

	test( 'should accept a custom class of `test__ace`', () => {
		const { container } = renderLink(
			<ReaderAuthorLink author={ author } className="test__ace">
				xyz
			</ReaderAuthorLink>
		);
		expect( container.firstChild ).toHaveClass( 'test__ace' );
	} );

	test( 'should return null with a undefined author name', () => {
		author.name = undefined;
		const { container } = renderLink( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'should return null with a blocked author name', () => {
		author.name = 'admin';
		const { container } = renderLink( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
		expect( container ).toBeEmptyDOMElement();
	} );

	test( 'should use siteUrl if provided', () => {
		const siteUrl = 'http://discover.wordpress.com';
		renderLink(
			<ReaderAuthorLink author={ author } siteUrl={ siteUrl }>
				xyz
			</ReaderAuthorLink>
		);
		expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', siteUrl );
	} );

	test( 'should use author.URL if site URL is not provided', () => {
		renderLink( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
		expect( screen.getByRole( 'link' ) ).toHaveAttribute( 'href', author.URL );
	} );

	test( 'should not return a link if siteUrl and author.URL are both missing', () => {
		author.URL = undefined;
		const { container } = renderLink( <ReaderAuthorLink author={ author }>xyz</ReaderAuthorLink> );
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

		test.each( [
			{
				label: 'wpcom_login author (with display_name fallback)',
				caseAuthor: { name: 'Matt', wpcom_login: 'matt' },
				expected: {
					href: '/reader/users/matt',
					login: 'matt',
					id: '',
					dialogName: 'User Profile: Matt',
				},
			},
			{
				label: 'wpcom_login author with explicit display_name overriding name',
				caseAuthor: { name: 'Matt', display_name: 'Matthew Mullenweg', wpcom_login: 'matt' },
				expected: {
					href: '/reader/users/matt',
					login: 'matt',
					id: '',
					dialogName: 'User Profile: Matthew Mullenweg',
				},
			},
			{
				label: 'wpcom_id-only author without URL (span trigger)',
				caseAuthor: { name: 'Sam', wpcom_id: 99 },
				expected: {
					href: null,
					login: '',
					id: '99',
					dialogName: 'User Profile: Sam',
				},
			},
		] )( 'shows hovercard after 200ms hover for $label', async ( { caseAuthor, expected } ) => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			renderLink( <ReaderAuthorLink author={ caseAuthor }>{ caseAuthor.name }</ReaderAuthorLink> );

			const trigger = screen.getByText( caseAuthor.name );
			expect(
				screen.queryByRole( 'link', { name: caseAuthor.name } )?.getAttribute( 'href' ) ?? null
			).toBe( expected.href );

			await user.hover( trigger );
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();

			act( () => vi.advanceTimersByTime( 200 ) );
			const hovercard = screen.getByRole( 'dialog', { name: expected.dialogName } );
			expect( hovercard ).toBeVisible();
			expect( hovercard ).toHaveAttribute( 'data-wpcom-login', expected.login );
			expect( hovercard ).toHaveAttribute( 'data-wpcom-id', expected.id );
		} );

		test.each( [
			{
				label: 'an external author without wpcom_login or wpcom_id',
				caseAuthor: { URL: 'http://wpcalypso.wordpress.com', name: 'Barnaby Blogwit' },
				loggedIn: true,
			},
			{
				label: 'a logged-out viewer hovering a wpcom author',
				caseAuthor: { name: 'Matt', wpcom_login: 'matt' },
				loggedIn: false,
			},
		] )( 'does not show hovercard for $label', async ( { caseAuthor, loggedIn } ) => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			renderLink( <ReaderAuthorLink author={ caseAuthor }>{ caseAuthor.name }</ReaderAuthorLink>, {
				loggedIn,
			} );

			await user.hover( screen.getByRole( 'link', { name: caseAuthor.name } ) );
			act( () => vi.advanceTimersByTime( 200 ) );

			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );

		test( 'hides hovercard 100ms after leaving the author link', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			renderLink( <ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink> );

			const link = screen.getByRole( 'link', { name: 'Matt' } );
			await user.hover( link );
			act( () => vi.advanceTimersByTime( 200 ) );
			expect( screen.getByRole( 'dialog', { name: 'User Profile: Matt' } ) ).toBeVisible();

			await user.unhover( link );
			act( () => vi.advanceTimersByTime( 100 ) );
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );

		test( 'keeps hovercard open when moving onto the popover and hides 100ms after leaving it', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			renderLink( <ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink> );

			const link = screen.getByRole( 'link', { name: 'Matt' } );
			await user.hover( link );
			act( () => vi.advanceTimersByTime( 200 ) );

			await user.unhover( link );
			await user.hover( screen.getByTestId( 'popover' ) );
			act( () => vi.advanceTimersByTime( 100 ) );
			expect( screen.getByRole( 'dialog', { name: 'User Profile: Matt' } ) ).toBeVisible();

			await user.unhover( screen.getByTestId( 'popover' ) );
			act( () => vi.advanceTimersByTime( 100 ) );
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );

		test( 'dismisses open hovercard on Escape without propagating to document capture listeners', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const documentCaptureListener = vi.fn();
			document.addEventListener( 'keydown', documentCaptureListener, true );

			try {
				renderLink( <ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink> );

				await user.hover( screen.getByRole( 'link', { name: 'Matt' } ) );
				act( () => vi.advanceTimersByTime( 200 ) );
				expect( screen.getByRole( 'dialog', { name: 'User Profile: Matt' } ) ).toBeVisible();

				await user.keyboard( '{Escape}' );
				expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
				expect( documentCaptureListener ).not.toHaveBeenCalled();

				await user.keyboard( '{Escape}' );
				expect( documentCaptureListener ).toHaveBeenCalledTimes( 1 );
			} finally {
				document.removeEventListener( 'keydown', documentCaptureListener, true );
			}
		} );

		test( 'does not intercept Escape while keyboard focus is inside a form input', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const inputKeyDown = vi.fn();
			renderLink(
				<>
					<ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink>
					<input aria-label="Search" onKeyDown={ inputKeyDown } />
				</>
			);

			await user.hover( screen.getByRole( 'link', { name: 'Matt' } ) );
			act( () => vi.advanceTimersByTime( 200 ) );
			expect( screen.getByRole( 'dialog', { name: 'User Profile: Matt' } ) ).toBeVisible();

			await user.click( screen.getByRole( 'textbox', { name: 'Search' } ) );
			await user.keyboard( '{Escape}' );
			expect( inputKeyDown ).toHaveBeenCalledTimes( 1 );
			expect( screen.getByRole( 'dialog', { name: 'User Profile: Matt' } ) ).toBeVisible();
		} );

		test( 'closes hovercard, releases Escape, and stays closed when author transitions to blocked and back', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const documentCaptureListener = vi.fn();
			document.addEventListener( 'keydown', documentCaptureListener, true );

			try {
				const { rerender } = renderLink(
					<ReaderAuthorLink author={ wpcomAuthor }>Matt</ReaderAuthorLink>
				);

				await user.hover( screen.getByRole( 'link', { name: 'Matt' } ) );
				act( () => vi.advanceTimersByTime( 200 ) );
				expect( screen.getByRole( 'dialog', { name: 'User Profile: Matt' } ) ).toBeVisible();

				rerender(
					<ReaderAuthorLink author={ { name: 'admin', wpcom_login: 'adminuser' } }>
						admin
					</ReaderAuthorLink>
				);
				expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();

				await user.keyboard( '{Escape}' );
				expect( documentCaptureListener ).toHaveBeenCalledTimes( 1 );

				rerender(
					<ReaderAuthorLink author={ { name: 'Alice', wpcom_login: 'alice' } }>
						Alice
					</ReaderAuthorLink>
				);
				expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
			} finally {
				document.removeEventListener( 'keydown', documentCaptureListener, true );
			}
		} );

		test( 'dismisses open hovercard when clicking the author link', async () => {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const onClick = vi.fn();
			renderLink(
				<ReaderAuthorLink author={ wpcomAuthor } onClick={ onClick }>
					Matt
				</ReaderAuthorLink>
			);

			const link = screen.getByRole( 'link', { name: 'Matt' } );
			link.addEventListener( 'click', ( event ) => event.preventDefault() );
			await user.hover( link );
			act( () => vi.advanceTimersByTime( 200 ) );
			expect( screen.getByRole( 'dialog', { name: 'User Profile: Matt' } ) ).toBeVisible();

			await user.click( link );
			expect( onClick ).toHaveBeenCalledTimes( 1 );
			expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
		} );
	} );
} );
