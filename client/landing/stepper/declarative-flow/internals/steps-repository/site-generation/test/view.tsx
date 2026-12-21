/**
 * @vitest-environment jsdom
 */

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { initialStreamState } from '../stream/reducer';
import { SiteGenerationView, TINT_HOLD_MS } from '../view';
import type { BuildHtmlPreviewProps } from '../stream/html-preview';
import type { BuildWowStreamView } from '../stream/use-build-wow-stream';
import type { SiteGenerationState, SiteGenerationStep } from '../use-site-generation';

vi.mock( 'i18n-calypso', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		localize: ( Component: unknown ) => Component,
		useTranslate: () => ( text: string, options?: { args?: Record< string, string | number > } ) =>
			Object.entries( options?.args ?? {} ).reduce(
				( translated, [ key, value ] ) =>
					translated
						.replace( `%(${ key })s`, String( value ) )
						.replace( `%(${ key })d`, String( value ) ),
				text
			),
	} )
);

const previewProps = vi.hoisted( () => ( {
	current: null as BuildHtmlPreviewProps | null,
} ) );

vi.mock( '../stream/html-preview', () => ( {
	BuildHtmlPreview: ( props: BuildHtmlPreviewProps ) => {
		previewProps.current = props;
		return null;
	},
} ) );

const idleState = {
	retryBuild: null,
	isRetryingBuild: false,
};

const progressStream: BuildWowStreamView = {
	info: {
		protocol: 1,
		blogId: 123,
		runId: 'run-1',
		graph: 'dsl',
		capabilities: [ 'progress' ],
		eventsUrl: 'https://example.com/events',
		snapshotUrl: 'https://example.com/snapshot',
	},
	state: {
		...initialStreamState( 'run-1' ),
		phases: { prepare: 1 },
		currentStep: 'Validate the exported DSL theme',
	},
};

function fireTransitionEnd( element: HTMLElement, propertyName: string ) {
	const event = new Event( 'transitionend', { bubbles: true } );
	Object.defineProperty( event, 'propertyName', { value: propertyName } );
	fireEvent( element, event );
}

describe( 'SiteGenerationView progress and fallback states', () => {
	it( 'uses live graph progress for an opted-in build and keeps the synthetic preview out', () => {
		const { container } = render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [] } }
				stream={ progressStream }
			/>
		);

		expect( screen.getByRole( 'region', { name: 'Live site build' } ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { name: 'Your site is taking shape' } ) ).toBeVisible();
		// The host checklist owns progress; raw Engine step messages stay out of the canvas.
		expect( screen.queryByText( 'Validate the exported DSL theme' ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.site-generation__page-preview' ) ).toBeNull();
		expect( screen.queryByText( 'Colors' ) ).not.toBeInTheDocument();
	} );

	it( 'keeps the existing synthetic preview when there is no active stream', () => {
		const { container } = render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [] } }
			/>
		);

		expect( container.querySelector( '.site-generation__page-preview' ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'region', { name: 'Live site build' } ) ).not.toBeInTheDocument();
	} );

	it( 'uses the live canvas empty state immediately when streaming is opted in', () => {
		const { container } = render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [] } }
				streamRequested
			/>
		);

		const liveCanvas = within( screen.getByRole( 'region', { name: 'Live site build' } ) );
		expect(
			liveCanvas.getByRole( 'heading', { name: 'Your site is taking shape' } )
		).toBeVisible();
		expect( liveCanvas.getByRole( 'heading', { name: 'Typography' } ) ).toBeVisible();
		expect( liveCanvas.getByRole( 'heading', { name: 'Palette' } ) ).toBeVisible();
		expect( liveCanvas.queryByRole( 'button' ) ).not.toBeInTheDocument();
		expect( container.querySelector( '.site-generation__page-preview' ) ).toBeNull();
	} );

	it( 'hands off to the starter deck before a real preview can trigger the completion delay', () => {
		const onPreviewReady = vi.fn();
		const info = {
			...progressStream.info,
			graph: 'starter',
			capabilities: [ 'progress', 'images', 'preview:dsl-html' ],
			previewUrl: 'https://example.com/preview',
		};
		const { container } = render(
			<SiteGenerationView
				onPreviewReady={ onPreviewReady }
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [], streamInfo: info } }
				stream={ { ...progressStream, info } }
				streamRequested
			/>
		);
		const placeholder = () => container.querySelector( '.site-generation__page-preview' );

		expect( placeholder() ).toBeVisible();
		expect( screen.queryByText( 'Your site is taking shape' ) ).not.toBeInTheDocument();

		act( () => previewProps.current?.onHomeReady?.( false, true ) );
		expect( placeholder() ).not.toBeInTheDocument();
		expect( onPreviewReady ).not.toHaveBeenCalledWith( true );
		expect( screen.getByRole( 'region', { name: 'Live site build' } ) ).toBeVisible();
		expect( screen.queryByRole( 'radio' ) ).not.toBeInTheDocument();

		act( () => previewProps.current?.onHomeReady?.( true ) );
		expect( onPreviewReady ).toHaveBeenLastCalledWith( true );
		act( () => previewProps.current?.onHomeReady?.( false ) );
		expect( placeholder() ).toBeVisible();
	} );

	it( 'shows the planned pages and image slots in the brief, but not section names', () => {
		const stream: BuildWowStreamView = {
			...progressStream,
			info: {
				...progressStream.info,
				capabilities: [ 'progress', 'planning', 'design', 'sections', 'images' ],
			},
			state: {
				...progressStream.state,
				plan: {
					status: 'completed',
					title: 'A garden for everyone',
					direction: 'Quiet and welcoming',
					palette: [],
					typography: [],
					images: [ { query: 'A sunlit garden path', aspectRatio: null } ],
					pages: [ { slug: 'home', title: 'Home', sections: [ 'Welcome' ] } ],
				},
				images: {
					'hero-image.png': {
						status: 'ready',
						url: '/wp-content/themes/demo/assets/hero-image.png',
						query: 'A sunlit garden path',
						aspectRatio: '16:9',
					},
				},
				sections: { home: { 0: { kind: 'content', name: 'Welcome', partial: true } } },
			},
		};

		render(
			<SiteGenerationView
				onReload={ vi.fn() }
				siteSlug="example.wpcomstaging.com"
				state={ { ...idleState, status: 'working', steps: [] } }
				stream={ stream }
			/>
		);

		const liveCanvas = within( screen.getByRole( 'region', { name: 'Live site build' } ) );
		expect( liveCanvas.getByRole( 'heading', { name: 'A garden for everyone' } ) ).toBeVisible();
		expect( liveCanvas.getByText( 'Quiet and welcoming' ) ).toBeVisible();
		expect( liveCanvas.getByRole( 'heading', { name: 'Pages' } ) ).toBeVisible();
		expect( liveCanvas.getByText( '1 section' ) ).toBeVisible();
		expect( liveCanvas.getByRole( 'heading', { name: 'Images' } ) ).toBeVisible();
		expect( liveCanvas.getByText( '1 of 1 ready' ) ).toBeVisible();
		expect( liveCanvas.queryByText( 'Welcome' ) ).not.toBeInTheDocument();
		expect( liveCanvas.queryByRole( 'img' ) ).not.toBeInTheDocument();
		expect( liveCanvas.queryByRole( 'tab' ) ).not.toBeInTheDocument();
		// [] means the plan decided on none, so nothing waits for these fields.
		expect( liveCanvas.queryByRole( 'heading', { name: 'Typography' } ) ).not.toBeInTheDocument();
		expect( liveCanvas.queryByRole( 'heading', { name: 'Palette' } ) ).not.toBeInTheDocument();
	} );

	it( 'reveals design details only when the graph advertises those capabilities', () => {
		const stream: BuildWowStreamView = {
			...progressStream,
			info: {
				...progressStream.info,
				capabilities: [ 'progress', 'planning', 'design', 'sections', 'images' ],
			},
			state: {
				...progressStream.state,
				directions: [ 'Garden journal' ],
				plan: {
					status: 'developing',
					title: 'A garden for everyone',
					direction: 'Quiet and welcoming',
					palette: [ { name: 'Accent', color: '#176B45' } ],
					typography: [
						{ name: 'Source Serif 4', family: '"Source Serif 4", serif', role: 'heading' },
						{ name: 'DM Sans', family: "'DM Sans', sans-serif", role: 'body' },
					],
					pages: [ { slug: 'home', title: 'Home', sections: [ 'Welcome', 'Visit' ] } ],
					images: null,
				},
			},
		};

		render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [] } }
				stream={ stream }
			/>
		);

		const liveCanvas = within( screen.getByRole( 'region', { name: 'Live site build' } ) );
		expect( liveCanvas.getByRole( 'heading', { name: 'A garden for everyone' } ) ).toBeVisible();
		expect( liveCanvas.getByText( 'Quiet and welcoming' ) ).toBeVisible();
		expect( liveCanvas.getByText( 'Accent, #176B45' ) ).toBeVisible();
		const fontStylesheets = document.head.querySelectorAll(
			'link[href^="https://fonts-api.wp.com/css2?"]'
		);
		expect( fontStylesheets ).toHaveLength( 2 );
		expect( fontStylesheets[ 0 ] ).toHaveAttribute(
			'href',
			expect.stringContaining( 'Source+Serif+4' )
		);
		expect( fontStylesheets[ 1 ] ).toHaveAttribute( 'href', expect.stringContaining( 'DM+Sans' ) );
		expect( liveCanvas.getByText( 'Source Serif 4' ) ).toBeVisible();
		expect( liveCanvas.getByText( 'DM Sans' ) ).toBeVisible();
		expect( liveCanvas.queryByText( 'Welcome' ) ).not.toBeInTheDocument();

		const sidebar = screen.getByRole( 'complementary', { name: 'Site generation progress' } );
		expect( within( sidebar ).queryByText( 'A garden for everyone' ) ).not.toBeInTheDocument();
		expect( within( sidebar ).queryByText( 'Quiet and welcoming' ) ).not.toBeInTheDocument();
		expect( within( sidebar ).queryByText( 'Accent, #176B45' ) ).not.toBeInTheDocument();
		expect(
			within( sidebar ).getByText(
				'Hello! I’m the WordPress Agent, and I’m building your site right now.'
			)
		).toBeVisible();
	} );

	it( 'hides undecided design fields when the graph does not advertise design', () => {
		render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [] } }
				stream={ {
					...progressStream,
					info: { ...progressStream.info, capabilities: [ 'progress', 'planning' ] },
					state: {
						...progressStream.state,
						directions: [ 'Garden journal' ],
						plan: {
							status: 'developing',
							title: 'A garden for everyone',
							direction: null,
							palette: null,
							typography: null,
							pages: null,
							images: null,
						},
					},
				} }
			/>
		);

		const liveCanvas = within( screen.getByRole( 'region', { name: 'Live site build' } ) );
		expect( liveCanvas.getByText( 'Garden journal' ) ).toBeVisible();
		expect( liveCanvas.queryByText( 'Source Serif 4' ) ).not.toBeInTheDocument();
	} );

	it( 'shows structured Engine data when an older host advertises progress only', () => {
		const stream: BuildWowStreamView = {
			...progressStream,
			state: {
				...progressStream.state,
				currentStep: null,
				plan: {
					status: 'completed',
					title: 'Goat Moat',
					direction: 'Playful editorial layouts',
					palette: [ { name: 'Berry', color: '#B91D60' } ],
					typography: [ { name: 'Fredoka', family: 'Fredoka', role: 'heading' } ],
					pages: [ { slug: 'home', title: 'Home', sections: [ 'Welcome', 'Animal preview' ] } ],
					images: null,
				},
			},
		};

		render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ {
					...idleState,
					status: 'working',
					steps: [ { id: 'polish', label: 'Polishing your site', status: 'active' } ],
				} }
				stream={ stream }
			/>
		);

		const liveCanvas = within( screen.getByRole( 'region', { name: 'Live site build' } ) );
		expect( liveCanvas.getByRole( 'heading', { name: 'Goat Moat' } ) ).toBeVisible();
		expect( liveCanvas.getByText( 'Playful editorial layouts' ) ).toBeVisible();
		expect( liveCanvas.getByText( 'Berry, #B91D60' ) ).toBeVisible();
		expect( liveCanvas.getByText( 'Fredoka' ) ).toBeVisible();
		expect( liveCanvas.queryByText( 'Polishing your site' ) ).not.toBeInTheDocument();
		const sidebar = screen.getByRole( 'complementary', { name: 'Site generation progress' } );
		expect( within( sidebar ).getAllByText( 'Polishing your site' ).length ).toBeGreaterThan( 0 );
	} );

	it( 'clears the brief when a retry drops the previous plan', () => {
		const stream: BuildWowStreamView = {
			...progressStream,
			info: {
				...progressStream.info,
				capabilities: [ 'progress', 'planning', 'design', 'sections' ],
			},
			state: {
				...progressStream.state,
				plan: {
					status: 'developing',
					title: 'A garden for everyone',
					direction: 'Quiet and welcoming',
					palette: [ { name: 'Leaf', color: '#176B45' } ],
					typography: null,
					pages: [ { slug: 'home', title: 'Home', sections: [ 'Welcome' ] } ],
					images: null,
				},
			},
		};
		const { rerender } = render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [] } }
				stream={ stream }
			/>
		);

		expect( screen.getByRole( 'heading', { name: 'A garden for everyone' } ) ).toBeVisible();
		expect( screen.getByText( 'Leaf, #176B45' ) ).toBeVisible();

		rerender(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: [] } }
				stream={ progressStream }
			/>
		);

		expect( screen.getByRole( 'heading', { name: 'Your site is taking shape' } ) ).toBeVisible();
		expect( screen.queryByText( 'A garden for everyone' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Quiet and welcoming' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Leaf, #176B45' ) ).not.toBeInTheDocument();
	} );

	it( 'shows an accessible elapsed time for the active step and updates it every second', () => {
		vi.useFakeTimers();
		vi.setSystemTime( new Date( '2026-08-07T12:00:00Z' ) );

		try {
			const { getByText, rerender } = render(
				<SiteGenerationView
					onReload={ vi.fn() }
					state={ {
						...idleState,
						status: 'working',
						steps: [
							{
								id: 'preparing',
								label: 'Preparing the site',
								status: 'active',
								startedAt: Date.now() - 12000,
							},
						],
					} }
				/>
			);

			expect( getByText( '12s' ) ).toHaveAttribute( 'aria-label', 'Elapsed time: 12s' );
			expect( getByText( '12s' ) ).toHaveAttribute( 'aria-live', 'off' );

			rerender(
				<SiteGenerationView
					onReload={ vi.fn() }
					state={ {
						...idleState,
						status: 'working',
						steps: [
							{
								id: 'preparing',
								label: 'Preparing the site',
								status: 'active',
								startedAt: Date.now() - 192000,
							},
						],
					} }
				/>
			);

			expect( getByText( '3m 12s' ) ).toBeVisible();

			act( () => vi.advanceTimersByTime( 1000 ) );

			expect( getByText( '3m 13s' ) ).toBeVisible();
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'uses the calm reload fallback for failed builds and timeouts', () => {
		const onReload = vi.fn();
		const { getByRole, getByText, rerender } = render(
			<SiteGenerationView
				onReload={ onReload }
				state={ {
					...idleState,
					status: 'failed',
					failureReason: 'build-failed',
					steps: [ { id: 'preparing', label: 'Preparing the site', status: 'active' } ],
				} }
			/>
		);

		expect( getByRole( 'heading', { name: 'This is taking longer than expected' } ) ).toBeVisible();
		expect( getByText( 'Your brief is saved.' ) ).toBeVisible();
		expect( getByRole( 'button', { name: 'Check again' } ) ).toBeVisible();

		rerender(
			<SiteGenerationView
				onReload={ onReload }
				state={ {
					...idleState,
					status: 'failed',
					failureReason: 'timed-out',
					steps: [ { id: 'preparing', label: 'Preparing the site', status: 'active' } ],
				} }
			/>
		);

		expect( getByRole( 'heading', { name: 'This is taking longer than expected' } ) ).toBeVisible();
		expect( getByRole( 'button', { name: 'Check again' } ) ).toBeVisible();
	} );

	it( 'announces the active step, since the step list itself never changes text', () => {
		const labels = [ 'Preparing the site', 'Choosing the design', 'Building the pages' ];
		const steps = ( activeIndex: number ) =>
			labels.map( ( label, index ) => {
				let status: SiteGenerationStep[ 'status' ] = 'idle';
				if ( index < activeIndex ) {
					status = 'done';
				} else if ( index === activeIndex ) {
					status = 'active';
				}
				return { id: `step-${ index }`, label, status };
			} );

		const { getAllByRole, getByRole, rerender } = render(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: steps( 0 ) } }
			/>
		);

		expect( getByRole( 'status' ) ).toHaveTextContent( 'Preparing the site' );

		rerender(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ { ...idleState, status: 'working', steps: steps( 2 ) } }
			/>
		);

		expect( getByRole( 'status' ) ).toHaveTextContent( 'Building the pages' );

		rerender(
			<SiteGenerationView
				onReload={ vi.fn() }
				state={ {
					...idleState,
					status: 'failed',
					failureReason: 'build-failed',
					steps: steps( 2 ),
				} }
			/>
		);

		expect(
			getAllByRole( 'status' ).some( ( region ) =>
				region.textContent?.includes( 'Building the pages' )
			)
		).toBe( false );
	} );
} );

const failedState: SiteGenerationState = {
	status: 'failed',
	failureReason: 'build-failed',
	failureLabel: 'We couldn’t finish building your site',
	failureDetail: 'You can start the build again right away.',
	steps: [],
	retryBuild: vi.fn(),
	isRetryingBuild: false,
};

describe( 'SiteGenerationView wait estimate', () => {
	const workingState: SiteGenerationState = {
		...idleState,
		status: 'working',
		steps: [ { id: 'prepare', label: 'Preparing your site', status: 'active' } ],
	};

	it( 'promises up to 4 minutes on the DSL graph', () => {
		render( <SiteGenerationView graph="dsl" onReload={ vi.fn() } state={ workingState } /> );

		expect( screen.getByText( /This can take up to 4 minutes\./ ) ).toBeInTheDocument();
	} );

	it.each( [ 'blocks-first' as const, undefined ] )(
		'promises a few minutes when the graph is %s',
		( graph ) => {
			render( <SiteGenerationView graph={ graph } onReload={ vi.fn() } state={ workingState } /> );

			expect( screen.getByText( /This usually takes a few minutes\./ ) ).toBeVisible();
		}
	);
} );

describe( 'SiteGenerationView server recovery', () => {
	it( 'offers a reload when the site is ready but the editor is unavailable', async () => {
		const onReload = vi.fn();
		render(
			<SiteGenerationView
				state={ { ...idleState, status: 'failed', failureReason: 'editor-unavailable', steps: [] } }
				onReload={ onReload }
			/>
		);

		expect(
			screen.getByRole( 'heading', { name: 'Your site is ready, but we couldn’t open the editor' } )
		).toBeVisible();
		expect( screen.getByText( 'Reload this page to try again.' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Start again' } ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'Reload' } ) );
		expect( onReload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'renders the server failure copy and starts the rebuild', async () => {
		const retryBuild = vi.fn();
		render( <SiteGenerationView state={ { ...failedState, retryBuild } } onReload={ vi.fn() } /> );

		expect( screen.getByText( 'We couldn’t finish building your site' ) ).toBeVisible();
		expect( screen.getByText( 'You can start the build again right away.' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Start again' } ) );
		expect( retryBuild ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'falls back to reload when no server retry is offered', async () => {
		const onReload = vi.fn();
		render(
			<SiteGenerationView state={ { ...failedState, retryBuild: null } } onReload={ onReload } />
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Check again' } ) );
		expect( onReload ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps the timed-out copy when the ui block carried no text', () => {
		render(
			<SiteGenerationView
				state={ {
					...failedState,
					failureReason: 'timed-out',
					failureLabel: undefined,
					failureDetail: undefined,
					retryBuild: null,
				} }
				onReload={ vi.fn() }
			/>
		);

		expect( screen.getByText( 'This is taking longer than expected' ) ).toBeVisible();
		expect( screen.getByText( 'Your brief is saved.' ) ).toBeVisible();
	} );

	it( 'disables the rebuild button while the retry request is in flight', () => {
		render(
			<SiteGenerationView
				state={ { ...failedState, isRetryingBuild: true } }
				onReload={ vi.fn() }
			/>
		);

		expect( screen.getByRole( 'button', { name: 'Start again' } ) ).toBeDisabled();
	} );
} );

describe( 'SiteGenerationView canvas tint', () => {
	const workingState: SiteGenerationState = {
		...idleState,
		status: 'working',
		steps: [ { id: 'preparing', label: 'Preparing the site', status: 'active' } ],
	};

	it( 'tints the canvas with a new hue on every tap of the preview', () => {
		const { container } = render(
			<SiteGenerationView onReload={ vi.fn() } state={ workingState } />
		);
		const editor = screen.getByRole( 'region', { name: 'Site generation' } );
		const preview = container.querySelector( '.site-generation__page-preview' ) as HTMLElement;

		expect( editor ).toHaveAttribute( 'data-tinted', 'false' );
		expect( container.querySelector( '.site-generation__tint' ) ).toBeNull();

		fireEvent.pointerUp( preview );

		const firstHue = editor.style.getPropertyValue( '--site-generation-hue' );
		expect( editor ).toHaveAttribute( 'data-tinted', 'true' );
		expect( firstHue ).not.toBe( '' );
		expect( container.querySelector( '.site-generation__tint' ) ).toBeVisible();

		fireEvent.pointerUp( preview );

		expect( editor ).toHaveAttribute( 'data-tinted', 'true' );
		expect( editor.style.getPropertyValue( '--site-generation-hue' ) ).not.toBe( firstHue );
	} );

	it( 'holds the tint, then fades it back to the default palette', () => {
		vi.useFakeTimers();

		try {
			const { container } = render(
				<SiteGenerationView onReload={ vi.fn() } state={ workingState } />
			);
			const editor = screen.getByRole( 'region', { name: 'Site generation' } );
			const preview = container.querySelector( '.site-generation__page-preview' ) as HTMLElement;

			fireEvent.pointerUp( preview );
			act( () => vi.advanceTimersByTime( TINT_HOLD_MS - 1 ) );
			expect( editor ).toHaveAttribute( 'data-tinted', 'true' );
			expect( editor ).toHaveAttribute( 'data-tint-fading', 'false' );

			act( () => vi.advanceTimersByTime( 1 ) );
			expect( editor ).toHaveAttribute( 'data-tinted', 'false' );
			expect( editor ).toHaveAttribute( 'data-tint-fading', 'true' );
			expect( container.querySelector( '.site-generation__tint' ) ).toBeVisible();

			fireTransitionEnd(
				container.querySelector( '.site-generation__tint' ) as HTMLElement,
				'background-color'
			);
			expect( editor ).toHaveAttribute( 'data-tint-fading', 'false' );
			expect( editor.style.getPropertyValue( '--site-generation-hue' ) ).toBe( '' );
			expect( container.querySelector( '.site-generation__tint' ) ).toBeNull();
		} finally {
			vi.useRealTimers();
		}
	} );
} );
