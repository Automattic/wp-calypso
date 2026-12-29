import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type MockInstance, vi } from 'vitest';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import { TeaserPanel } from '../teaser-dock/teaser-panel';
import type { AgentTeaserData } from '../teaser-dock/types';

const UPGRADE_URL = 'https://wordpress.com/setup/plan-upgrade?x=1';
const VIDEO_URL = 'https://example.com/demo.mp4';
const POSTER_URL = 'https://example.com/poster.jpg';
const TOUR_LINK_NAME = /^Watch the full tour/;
const VIDEO_DIALOG_NAME = 'See the WordPress Agent in action';
const PLAY_BUTTON_NAME = 'Play the demo video: See the WordPress Agent in action';

vi.mock( '../../contexts', () => ( {
	useAgentsManagerContext: () => ( { sectionName: 'gutenberg-teaser' } ),
} ) );
vi.mock( '../../utils/tracks', () => ( {
	recordBigSkyTracksEvent: vi.fn(),
	recordAgentsManagerTracksEvent: vi.fn(),
} ) );
vi.mock( '../teaser-dock/style.scss', () => ( {} ) );

function teaserPanel( teaser: AgentTeaserData, onClose: () => void = vi.fn() ) {
	return <TeaserPanel teaser={ teaser } isDocked isOpen onClose={ onClose } onExpand={ vi.fn() } />;
}

function renderTeaserPanel(
	teaser: AgentTeaserData = { variation: 'wp_agent_promotion', upgradeUrl: UPGRADE_URL },
	onClose?: () => void
) {
	return render( teaserPanel( teaser, onClose ) );
}

describe( 'TeaserPanel', () => {
	let play: MockInstance< HTMLMediaElement[ 'play' ] >;

	beforeEach( () => {
		// jsdom has no playback.
		play = vi.spyOn( window.HTMLMediaElement.prototype, 'play' ).mockResolvedValue();
	} );

	afterEach( () => {
		// A test may have moved the address.
		window.history.pushState( {}, '', '/' );
		vi.restoreAllMocks();
	} );

	it( 'shows the upgrade prompt and no chat input', () => {
		renderTeaserPanel();

		expect( screen.getByRole( 'heading', { name: 'Meet the WordPress Agent' } ) ).toBeVisible();
		expect( screen.getByText( 'day-to-day tasks.' ).parentElement ).toHaveTextContent(
			'An AI agent, built right into your site. Ask it to refine your copy, update your design, or handle day-to-day tasks.'
		);
		expect(
			screen.getByRole( 'link', { name: 'Upgrade to use the WordPress Agent' } )
		).toHaveAttribute( 'href', UPGRADE_URL );
		expect( screen.getByText( 'money-back guarantee.' ).parentElement ).toHaveTextContent(
			'Included in every paid plan, with a money-back guarantee.'
		);
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	} );

	it( 'names the panel without a visible title in its header', () => {
		renderTeaserPanel();

		expect( screen.getByRole( 'region', { name: 'WordPress Agent' } ) ).toBeInTheDocument();
		expect( screen.queryByText( 'WordPress Agent' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the video and the tour link when their URLs are set', () => {
		const { container } = renderTeaserPanel( {
			upgradeUrl: UPGRADE_URL,
			videoUrl: VIDEO_URL,
			tourUrl: 'https://example.com/tour',
		} );

		expect( container.querySelector( 'video' ) ).toHaveAttribute( 'src', VIDEO_URL );
		expect( screen.getByRole( 'link', { name: TOUR_LINK_NAME } ) ).toHaveAttribute(
			'href',
			'https://example.com/tour'
		);
	} );

	it.each( [
		[ 'missing', {} ],
		[ 'empty', { videoUrl: '', tourUrl: '' } ],
	] )( 'hides the video and the tour link when their URLs are %s', ( _case, urls ) => {
		const { container } = renderTeaserPanel( { upgradeUrl: UPGRADE_URL, ...urls } );

		expect( container.querySelector( 'video' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: PLAY_BUTTON_NAME } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: TOUR_LINK_NAME } ) ).not.toBeInTheDocument();
	} );

	it( 'opens the video in a dialog named by its title, playing muted on a loop without controls', () => {
		// Autoplay policies judge the video as `play()` finds it.
		let isMutedAtPlay = false;
		play.mockImplementation( function ( this: HTMLMediaElement ) {
			isMutedAtPlay = this.muted;
			return Promise.resolve();
		} );
		renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL } );

		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );

		const video = screen
			.getByRole( 'dialog', { name: VIDEO_DIALOG_NAME } )
			.querySelector( 'video' );

		expect( video ).toHaveAttribute( 'src', VIDEO_URL );
		expect( isMutedAtPlay ).toBe( true );
		expect( video ).toHaveAttribute( 'loop' );
		expect( video ).not.toHaveAttribute( 'controls' );
		expect( video ).not.toHaveAttribute( 'autoplay' );
		expect( play ).toHaveBeenCalledTimes( 1 );
		expect( play.mock.contexts[ 0 ] ).toBe( video );
	} );

	it( 'starts the video once, and a re-render does not start it again', () => {
		const teaser = { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL };
		const { rerender } = renderTeaserPanel( teaser );
		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );
		const video = screen.getByRole( 'dialog' ).querySelector( 'video' );

		rerender( teaserPanel( { ...teaser } ) );

		expect( screen.getByRole( 'dialog' ).querySelector( 'video' ) ).toBe( video );
		expect( play ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'shows the controls when something pauses the playing video', () => {
		renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL } );
		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );
		const video = screen.getByRole( 'dialog' ).querySelector( 'video' ) as HTMLVideoElement;

		fireEvent( video, new Event( 'pause' ) );

		expect( video ).toHaveAttribute( 'controls' );
	} );

	it( 'logs a refused start and shows the controls, so the video can still be started', async () => {
		const error = new Error( 'NotAllowedError' );
		play.mockRejectedValue( error );
		const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL } );

		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );

		await waitFor( () =>
			expect( consoleError ).toHaveBeenCalledWith(
				'[AgentsManager] The teaser video did not play:',
				error
			)
		);
		expect( screen.getByRole( 'dialog' ).querySelector( 'video' ) ).toHaveAttribute( 'controls' );
	} );

	it( 'does not log a start that closing the dialog aborted', async () => {
		play.mockRejectedValue(
			new DOMException( 'The play() request was interrupted.', 'AbortError' )
		);
		const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL } );

		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );
		await act( async () => {} );

		expect( consoleError ).not.toHaveBeenCalledWith(
			'[AgentsManager] The teaser video did not play:',
			expect.anything()
		);
		expect( screen.getByRole( 'dialog' ).querySelector( 'video' ) ).not.toHaveAttribute(
			'controls'
		);
	} );

	it( 'closes the dialog with Escape, removing its video and returning focus to the play button', async () => {
		const onClose = vi.fn();
		renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL }, onClose );
		const playButton = screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } );
		// Like Safari's, and any on the floating panel, this click doesn't focus the button by itself.
		fireEvent.click( playButton );
		const dialog = screen.getByRole( 'dialog', { name: VIDEO_DIALOG_NAME } );

		fireEvent.keyDown( dialog, { key: 'Escape' } );

		await waitFor( () => expect( dialog ).not.toBeInTheDocument() );
		expect( document.querySelectorAll( 'video' ) ).toHaveLength( 1 );
		expect( playButton ).toHaveFocus();
		expect( onClose ).not.toHaveBeenCalled();
	} );

	it( 'shows the poster as the still and in the dialog when the host sends one', () => {
		const { container } = renderTeaserPanel( {
			upgradeUrl: UPGRADE_URL,
			videoUrl: VIDEO_URL,
			posterUrl: POSTER_URL,
		} );

		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );

		expect( container.querySelector( 'video' ) ).toHaveAttribute( 'poster', POSTER_URL );
		expect( screen.getByRole( 'dialog' ).querySelector( 'video' ) ).toHaveAttribute(
			'poster',
			POSTER_URL
		);
	} );

	describe( 'in the Site Editor, which changes page without a reload', () => {
		const pageA = '/wp-admin/site-editor.php?p=%2Fpage%2F10&canvas=edit';
		const pageB = '/wp-admin/site-editor.php?p=%2Fpage%2F20&canvas=edit';
		const addressOf = ( path: string ) => new URL( path, window.location.href ).href;

		// The link as the host builds it for the address the page loaded at, page A.
		function renderUpgradeLink() {
			const hostUpgradeUrl = new URL( UPGRADE_URL );
			hostUpgradeUrl.searchParams.set( 'redirect_to', `${ addressOf( pageA ) }&ai-open=true` );
			hostUpgradeUrl.searchParams.set( 'cancel_to', addressOf( pageA ) );
			renderTeaserPanel( { upgradeUrl: hostUpgradeUrl.href } );
			const upgradeLink = screen.getByRole< HTMLAnchorElement >( 'link', {
				name: 'Upgrade to use the WordPress Agent',
			} );
			// jsdom can't navigate.
			upgradeLink.addEventListener( 'click', ( event ) => event.preventDefault() );

			return upgradeLink;
		}

		const returnAddressesOf = ( upgradeLink: HTMLAnchorElement ) => {
			const { searchParams } = new URL( upgradeLink.href );
			return [ searchParams.get( 'cancel_to' ), searchParams.get( 'redirect_to' ) ];
		};
		const returnToPageB = [ addressOf( pageB ), `${ addressOf( pageB ) }&ai-open=true` ];

		it( 'returns the upgrade to the page the panel opens on', () => {
			window.history.pushState( {}, '', pageB );

			expect( returnAddressesOf( renderUpgradeLink() ) ).toEqual( returnToPageB );
		} );

		it.each( [
			[ 'pressed', fireEvent.pointerDown ],
			[ 'clicked', fireEvent.click ],
		] )(
			'returns the upgrade to the page the user moved to with the panel open, when the link is %s',
			( _, useTheLink ) => {
				window.history.pushState( {}, '', pageA );
				const upgradeLink = renderUpgradeLink();

				window.history.pushState( {}, '', pageB );
				useTheLink( upgradeLink );

				expect( returnAddressesOf( upgradeLink ) ).toEqual( returnToPageB );
			}
		);
	} );

	it( 'records the upgrade click with the section, by beacon so it survives the navigation, and drops the tab’s opener', () => {
		window.opener = window;
		renderTeaserPanel();

		const upgradeLink = screen.getByRole( 'link', { name: 'Upgrade to use the WordPress Agent' } );
		// jsdom can't navigate.
		upgradeLink.addEventListener( 'click', ( event ) => event.preventDefault() );

		fireEvent.click( upgradeLink );

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_teaser_upgrade_click',
			{ section: 'gutenberg-teaser', variation: 'wp_agent_promotion', use_beacon: true }
		);
		expect( window.opener ).toBeNull();
	} );
} );
