import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Modal } from '@wordpress/components';
import { MemoryRouter } from 'react-router-dom';
import { type MockInstance, vi } from 'vitest';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import { TeaserPanel } from '../teaser-dock/teaser-panel';
import type { AgentTeaserData } from '../teaser-dock/types';

const UPGRADE_URL = 'https://wordpress.com/setup/plan-upgrade?x=1';
const VIDEO_URL = 'https://example.com/demo.mp4';
const POSTER_URL = 'https://example.com/poster.jpg';
const TOUR_LINK_NAME = /^Curious\? Watch the full tour/;
const VIDEO_LABEL = 'See the WordPress Agent in action';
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
	return (
		<MemoryRouter>
			<TeaserPanel teaser={ teaser } isDocked isOpen onClose={ onClose } onExpand={ vi.fn() } />
		</MemoryRouter>
	);
}

function renderTeaserPanel(
	teaser: AgentTeaserData = { upgradeUrl: UPGRADE_URL },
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
		vi.restoreAllMocks();
	} );

	it( 'shows the upgrade prompt and no chat input', () => {
		renderTeaserPanel();

		expect( screen.getByRole( 'heading', { name: 'Meet the WordPress Agent' } ) ).toBeVisible();
		expect(
			screen.getByText(
				'Describe your site idea — the Agent builds it and helps you run it. Ask to swap colors, try a new layout, or rewrite a headline, and it happens.'
			)
		).toBeVisible();
		expect(
			screen.getByRole( 'link', { name: 'Upgrade to use the WordPress Agent' } )
		).toHaveAttribute( 'href', UPGRADE_URL );
		expect(
			screen.getByText(
				'Included in every paid plan. 14-days money back guarantee - no questions asked.'
			)
		).toBeVisible();
		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
	} );

	it( 'names the panel without a visible title in its header', () => {
		renderTeaserPanel();

		expect( screen.getByRole( 'region', { name: 'WordPress Agent' } ) ).toBeInTheDocument();
		expect( screen.queryByText( 'WordPress Agent' ) ).not.toBeInTheDocument();
	} );

	it( 'shows the video, its label and the tour link when their URLs are set', () => {
		const { container } = renderTeaserPanel( {
			upgradeUrl: UPGRADE_URL,
			videoUrl: VIDEO_URL,
			tourUrl: 'https://example.com/tour',
		} );

		expect( screen.getByText( VIDEO_LABEL ) ).toBeVisible();
		expect( container.querySelector( 'video' ) ).toHaveAttribute( 'src', VIDEO_URL );
		expect( screen.getByRole( 'link', { name: TOUR_LINK_NAME } ) ).toHaveAttribute(
			'href',
			'https://example.com/tour'
		);
	} );

	it( 'tells screen reader users that the tour link opens a new tab', () => {
		renderTeaserPanel( { upgradeUrl: UPGRADE_URL, tourUrl: 'https://example.com/tour' } );

		const tourLink = screen.getByRole( 'link', { name: TOUR_LINK_NAME } );

		expect( tourLink ).toHaveAttribute( 'target', '_blank' );
		expect( tourLink ).toHaveAccessibleName( 'Curious? Watch the full tour (opens in a new tab)' );
	} );

	it.each( [
		[ 'missing', {} ],
		[ 'empty', { videoUrl: '', tourUrl: '' } ],
	] )( 'hides the video and the tour link when their URLs are %s', ( _case, urls ) => {
		const { container } = renderTeaserPanel( { upgradeUrl: UPGRADE_URL, ...urls } );

		expect( container.querySelector( 'video' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( VIDEO_LABEL ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: PLAY_BUTTON_NAME } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: TOUR_LINK_NAME } ) ).not.toBeInTheDocument();
	} );

	it( 'never gives the still under the play button controls or autoplay', () => {
		const { container } = renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL } );
		// The dialog renders outside `container`, so this is always the still.
		const still = container.querySelector( 'video' );
		const expectStill = () => {
			expect( still ).not.toHaveAttribute( 'controls' );
			expect( still ).not.toHaveAttribute( 'autoplay' );
			expect( still ).toHaveAttribute( 'preload', 'metadata' );
		};

		expectStill();

		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );

		expectStill();
	} );

	it( 'hides the still from screen readers, next to the named play button', () => {
		const { container } = renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL } );

		expect( container.querySelector( 'video' ) ).toHaveAttribute( 'aria-hidden', 'true' );
		expect( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) ).toBeVisible();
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

		const video = screen.getByRole( 'dialog', { name: VIDEO_LABEL } ).querySelector( 'video' );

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

	it.each( [
		[
			'its close button',
			( dialog: HTMLElement ) =>
				fireEvent.click( within( dialog ).getByRole( 'button', { name: 'Close' } ) ),
		],
		[ 'Escape', ( dialog: HTMLElement ) => fireEvent.keyDown( dialog, { key: 'Escape' } ) ],
	] )(
		'closes the dialog with %s, removing its video and returning focus to the play button',
		async ( _case, close ) => {
			const onClose = vi.fn();
			renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL }, onClose );
			const playButton = screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } );
			// Like Safari's, and any on the floating panel, this click doesn't focus the button by itself.
			fireEvent.click( playButton );
			const dialog = screen.getByRole( 'dialog', { name: VIDEO_LABEL } );

			close( dialog );

			await waitFor( () => expect( dialog ).not.toBeInTheDocument() );
			expect( document.querySelectorAll( 'video' ) ).toHaveLength( 1 );
			expect( playButton ).toHaveFocus();
			expect( onClose ).not.toHaveBeenCalled();
		}
	);

	it( 'leaves focus with another dialog that closes this one by opening', async () => {
		renderTeaserPanel( { upgradeUrl: UPGRADE_URL, videoUrl: VIDEO_URL } );
		const playButton = screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } );
		fireEvent.click( playButton );

		render(
			<Modal title="Command palette" onRequestClose={ vi.fn() }>
				<input aria-label="Search" />
			</Modal>
		);

		await waitFor( () =>
			expect( screen.queryByRole( 'dialog', { name: VIDEO_LABEL } ) ).not.toBeInTheDocument()
		);
		expect( screen.getByRole( 'dialog', { name: 'Command palette' } ) ).toContainElement(
			document.activeElement as HTMLElement
		);
		expect( playButton ).not.toHaveFocus();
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

	it.each( [
		[ 'missing', {} ],
		[ 'empty', { posterUrl: '' } ],
	] )( 'leaves the poster out when its URL is %s', ( _case, poster ) => {
		const { container } = renderTeaserPanel( {
			upgradeUrl: UPGRADE_URL,
			videoUrl: VIDEO_URL,
			...poster,
		} );

		fireEvent.click( screen.getByRole( 'button', { name: PLAY_BUTTON_NAME } ) );

		expect( container.querySelector( 'video' ) ).not.toHaveAttribute( 'poster' );
		expect( screen.getByRole( 'dialog' ).querySelector( 'video' ) ).not.toHaveAttribute( 'poster' );
	} );

	it( 'records the upgrade click with the section, by beacon so it survives the navigation', () => {
		renderTeaserPanel();

		const upgradeLink = screen.getByRole( 'link', { name: 'Upgrade to use the WordPress Agent' } );
		// jsdom can't navigate.
		upgradeLink.addEventListener( 'click', ( event ) => event.preventDefault() );

		fireEvent.click( upgradeLink );

		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_teaser_upgrade_click',
			{ section: 'gutenberg-teaser', use_beacon: true }
		);
	} );
} );
