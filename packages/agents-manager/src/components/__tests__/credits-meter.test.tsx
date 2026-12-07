import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from '@wordpress/element';
import { type MockInstance, vi } from 'vitest';
import { creditSnapshot } from '../../utils/__tests__/fixtures/credit-snapshot';
import { localNumber } from '../../utils/__tests__/fixtures/local-number';
import { buildMockCreditsStatus } from '../../utils/credits';
import { buildLiveCreditsStatus, parseCreditSnapshot } from '../../utils/live-credits';
import CreditsMeter from '../credits-meter';
import type { CreditsStatus } from '../../utils/credits';
import type { CreditSnapshot } from '../../utils/live-credits';

// agenttic-ui ships ESM only, which jest can't load here; its own tests cover the ring.
vi.mock( '@automattic/agenttic-ui', () => ( {
	ProgressRing: ( {
		percent,
		tone,
		size,
		className,
	}: {
		percent: number;
		tone?: string;
		size?: number;
		className?: string;
	} ) => (
		<svg
			data-testid="credits-ring"
			data-percent={ percent }
			data-tone={ tone }
			data-size={ size }
			className={ className }
		/>
	),
} ) );
vi.mock( 'i18n-calypso', () => ( { getBrowserSafeLocale: () => 'en' } ) );

const freeFine: CreditsStatus = {
	plan: 'free',
	percent: 80,
	pools: [ { id: 'free', label: 'Free credits', percent: 80 } ],
};

const paid: CreditsStatus = {
	plan: 'paid',
	percent: 72,
	remaining: 11600,
	pools: [
		{
			id: 'plan',
			label: 'Monthly plan',
			percent: 72,
			dateLabel: 'Resets 17 Oct',
			remaining: 10800,
			total: 15000,
		},
		{ id: 'topups', label: 'Top-ups', remaining: 800 },
	],
};

const freeOut: CreditsStatus = {
	plan: 'free',
	percent: 0,
	pools: [ { id: 'free', label: 'Free credits', percent: 0 } ],
};

const upgrade = {
	label: 'Upgrade',
	href: 'https://wordpress.com/plans/example.wordpress.com',
	target: '_blank',
	rel: 'noopener noreferrer',
};

// Shaped like buildLiveCreditsStatus output for an 80,000-credit plan.
const livePaid = ( remaining: number ): CreditsStatus => {
	const percent = ( 100 * remaining ) / 80000;
	return {
		plan: 'paid',
		planTier: 'business',
		percent,
		remaining,
		pools: [
			{
				id: 'plan',
				label: 'Monthly plan',
				percent,
				remaining,
				total: 80000,
				dateLabel: 'Resets Oct 8 (UTC)',
			},
		],
	};
};

describe( 'CreditsMeter', () => {
	it.each( [
		[ 'Upgrade', upgrade ],
		[
			'Add credits',
			{
				...upgrade,
				label: 'Add credits',
				href: 'https://wordpress.com/checkout/example.wordpress.com/ai-credits-lifetime:-q-100000',
			},
		],
	] )(
		'shows the %s action as a primary link while preserving the current editor',
		( name, action ) => {
			render( <CreditsMeter status={ paid } isOpen onToggle={ () => {} } action={ action } /> );
			const link = screen.getByRole( 'link', { name } );
			expect( link ).toHaveAttribute( 'href', action.href );
			expect( link ).toHaveAttribute( 'target', '_blank' );
			expect( link ).toHaveAttribute( 'rel', 'noopener noreferrer' );
			expect( link ).toHaveClass( 'is-primary' );
			expect( screen.getAllByRole( 'link' ) ).toHaveLength( 1 );
			expect(
				screen.queryByRole( 'button', { name: /Upgrade|Add credits/ } )
			).not.toBeInTheDocument();
			expect( screen.getByText( 'Resets 17 Oct' ) ).toBeInTheDocument();
		}
	);

	it( 'shows Add credits as a secondary link after Upgrade', () => {
		const addCredits = { ...upgrade, label: 'Add credits', href: 'https://example.com/top-up' };
		render(
			<CreditsMeter
				status={ paid }
				isOpen
				onToggle={ () => {} }
				action={ upgrade }
				secondaryAction={ addCredits }
			/>
		);
		const [ first, second ] = screen.getAllByRole( 'link' );
		expect( first ).toHaveTextContent( 'Upgrade' );
		expect( first ).toHaveClass( 'is-primary' );
		expect( second ).toHaveTextContent( 'Add credits' );
		expect( second ).toHaveAttribute( 'href', addCredits.href );
		expect( second ).toHaveClass( 'is-secondary' );
	} );

	it( 'puts Upgrade and Add credits in one row', () => {
		const addCredits = { ...upgrade, label: 'Add credits', href: 'https://example.com/top-up' };
		render(
			<CreditsMeter
				status={ paid }
				isOpen
				onToggle={ () => {} }
				action={ upgrade }
				secondaryAction={ addCredits }
			/>
		);
		const row = screen.getByRole( 'link', { name: 'Upgrade' } ).parentElement;
		expect( row ).toHaveClass( 'agents-manager-credits-details__actions' );
		expect( screen.getByRole( 'link', { name: 'Add credits' } ).parentElement ).toBe( row );
	} );

	it( 'puts the demo CTA in the button row', () => {
		render(
			<CreditsMeter status={ freeOut } isOpen onToggle={ () => {} } onAction={ () => {} } />
		);
		expect( screen.getByRole( 'button', { name: 'Upgrade' } ).parentElement ).toHaveClass(
			'agents-manager-credits-details__actions'
		);
	} );

	// An empty row would still take a gap in the popover's column.
	it( 'leaves out the button row when there is no button', () => {
		render(
			<CreditsMeter
				status={ livePaid( 0 ) }
				isOpen
				onToggle={ () => {} }
				purchaseHint="Ask a site admin to add more."
			/>
		);
		expect(
			screen
				.getByRole( 'dialog', { name: 'Site credits' } )
				.querySelector( '.agents-manager-credits-details__actions' )
		).toBeNull();
	} );

	it( 'runs the action’s click handler without stopping the link from opening', () => {
		const onClick = vi.fn();
		render(
			<CreditsMeter
				status={ livePaid( 0 ) }
				isOpen
				onToggle={ () => {} }
				action={ { ...upgrade, onClick } }
			/>
		);
		const link = screen.getByRole( 'link', { name: 'Upgrade' } );
		expect( fireEvent.click( link ) ).toBe( true );
		expect( onClick ).toHaveBeenCalledTimes( 1 );
		expect( link ).toHaveAttribute( 'href', upgrade.href );
		expect( link ).toHaveAttribute( 'target', '_blank' );
	} );

	it( 'keeps the demo CTA on its own handler, with no link', () => {
		const onAction = vi.fn();
		render(
			<CreditsMeter status={ freeOut } isOpen onToggle={ () => {} } onAction={ onAction } />
		);
		fireEvent.click( screen.getByRole( 'button', { name: 'Upgrade' } ) );
		expect( onAction ).toHaveBeenCalledTimes( 1 );
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	describe( 'keyboard focus', () => {
		let getClientRectsSpy: MockInstance;

		beforeEach( () => {
			// jsdom has no layout, so the popover's constrained tabbing finds nothing tabbable and blocks Tab.
			getClientRectsSpy = vi
				.spyOn( HTMLElement.prototype, 'getClientRects' )
				.mockReturnValue( [ {} ] as unknown as DOMRectList );
		} );

		afterEach( () => {
			getClientRectsSpy.mockRestore();
		} );

		it.each( [ 'click', 'Enter', 'Space' ] )(
			'focuses the popover on %s, keeps Upgrade keyboard accessible, and restores focus on Escape',
			async ( input ) => {
				const user = userEvent.setup();
				function Meter() {
					const [ isOpen, setIsOpen ] = useState( false );
					return (
						<CreditsMeter
							status={ paid }
							isOpen={ isOpen }
							onToggle={ setIsOpen }
							action={ upgrade }
						/>
					);
				}
				render( <Meter /> );
				const toggle = screen.getByRole( 'button', {
					name: `${ localNumber( 11.6 ) }k credits left`,
				} );
				if ( input === 'click' ) {
					await user.click( toggle );
				} else {
					await user.tab();
					await user.keyboard( input === 'Enter' ? '{Enter}' : ' ' );
				}
				const dialog = screen.getByRole( 'dialog', { name: 'Site credits' } );
				await waitFor( () => expect( dialog ).toHaveFocus() );
				const action = screen.getByRole( 'link', { name: 'Upgrade' } );
				expect( action ).not.toHaveFocus();
				await user.tab();
				expect( action ).toHaveFocus();
				await user.keyboard( '{Escape}' );
				expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument();
				await waitFor( () => expect( toggle ).toHaveFocus() );
			}
		);
	} );

	it( 'labels the toggle with the balance sentence and toggles the popover', () => {
		const onToggle = vi.fn();
		render( <CreditsMeter status={ paid } isOpen={ false } onToggle={ onToggle } /> );
		const toggle = screen.getByRole( 'button', { name: `${ localNumber( 11.6 ) }k credits left` } );
		expect( toggle ).not.toHaveAccessibleDescription();
		fireEvent.click( toggle );
		expect( onToggle ).toHaveBeenCalledWith( true );
	} );

	it( 'draws the ring from the plan share, not the balance left', () => {
		render(
			<CreditsMeter
				status={ { ...livePaid( 0 ), remaining: 67000 } }
				isOpen={ false }
				onToggle={ () => {} }
			/>
		);
		const toggle = screen.getByRole( 'button', { name: `${ localNumber( 67 ) }k credits left` } );
		expect( within( toggle ).getByTestId( 'credits-ring' ) ).toHaveAttribute( 'data-percent', '0' );
	} );

	it( 'draws the ring in the primary blue', () => {
		render( <CreditsMeter status={ paid } isOpen={ false } onToggle={ () => {} } /> );
		expect( screen.getByTestId( 'credits-ring' ) ).toHaveAttribute( 'data-tone', 'primary' );
	} );

	it( 'draws the ring at 16 px', () => {
		render( <CreditsMeter status={ paid } isOpen={ false } onToggle={ () => {} } /> );
		expect( screen.getByTestId( 'credits-ring' ) ).toHaveAttribute( 'data-size', '16' );
	} );

	it( 'draws the ring from the free pool on a free plan', () => {
		render( <CreditsMeter status={ freeFine } isOpen={ false } onToggle={ () => {} } /> );
		const toggle = screen.getByRole( 'button', { name: '80% of free credits left' } );
		expect( within( toggle ).getByTestId( 'credits-ring' ) ).toHaveAttribute(
			'data-percent',
			'80'
		);
	} );

	it.each( [
		[ 'low', livePaid( 8000 ), '10', `Low on credits: ${ localNumber( 8 ) }k credits left` ],
		[ 'out', livePaid( 0 ), '0', `Out of credits: ${ localNumber( 0 ) } credits left` ],
	] )(
		'keeps the one ring when credits are %s, with the state in the tooltip',
		async ( _state, status, percent, name ) => {
			render( <CreditsMeter status={ status } isOpen={ false } onToggle={ () => {} } /> );
			const toggle = screen.getByRole( 'button', { name } );
			expect( toggle.querySelectorAll( 'svg' ) ).toHaveLength( 1 );
			expect( within( toggle ).getByTestId( 'credits-ring' ) ).toHaveAttribute(
				'data-percent',
				percent
			);
			await userEvent.hover( toggle );
			expect( await screen.findByRole( 'tooltip' ) ).toHaveTextContent( name );
			expect( toggle ).not.toHaveAccessibleDescription();
		}
	);

	it( 'marks the ring as empty at exactly 0, not with a credit left', () => {
		const ring = () => within( screen.getByRole( 'button' ) ).getByTestId( 'credits-ring' );
		const { rerender } = render(
			<CreditsMeter status={ livePaid( 0 ) } isOpen={ false } onToggle={ () => {} } />
		);
		expect( ring() ).toHaveClass( 'agents-manager-credits-meter__ring--empty' );

		rerender( <CreditsMeter status={ livePaid( 1 ) } isOpen={ false } onToggle={ () => {} } /> );
		expect( ring() ).toHaveClass( 'agents-manager-credits-meter__ring' );
		expect( ring() ).not.toHaveClass( 'agents-manager-credits-meter__ring--empty' );
	} );

	it( 'leads the popover with the combined balance, above the pools', () => {
		render( <CreditsMeter status={ paid } isOpen onToggle={ () => {} } /> );
		const total = screen.getByText( `${ localNumber( 11.6 ) }k credits left` );
		const planRow = screen.getByRole( 'group', { name: /^Monthly plan/ } );
		expect( total.compareDocumentPosition( planRow ) ).toBe( Node.DOCUMENT_POSITION_FOLLOWING );
	} );

	it( 'leads the popover with the share left on a free plan', () => {
		render( <CreditsMeter status={ freeFine } isOpen onToggle={ () => {} } /> );
		expect( screen.getByText( '80% of free credits left' ) ).toBeInTheDocument();
	} );

	it( 'keeps the total at zero, ahead of the used-all message', () => {
		render( <CreditsMeter status={ livePaid( 0 ) } isOpen onToggle={ () => {} } /> );
		const total = screen.getByText( `${ localNumber( 0 ) } credits left` );
		const message = screen.getByText( 'You’ve used all your site credits.' );
		expect( total.compareDocumentPosition( message ) ).toBe( Node.DOCUMENT_POSITION_FOLLOWING );
	} );

	it( 'asks the chat for the balance from the popover header', () => {
		const onShowCredits = vi.fn();
		const { rerender } = render(
			<CreditsMeter status={ paid } isOpen onToggle={ () => {} } onShowCredits={ onShowCredits } />
		);
		fireEvent.click( screen.getByRole( 'button', { name: 'Show my credits in the chat' } ) );
		expect( onShowCredits ).toHaveBeenCalledTimes( 1 );

		rerender( <CreditsMeter status={ paid } isOpen onToggle={ () => {} } /> );
		expect(
			screen.queryByRole( 'button', { name: 'Show my credits in the chat' } )
		).not.toBeInTheDocument();
	} );

	it( 'lists each pool with its figures and a secondary CTA on paid plans', () => {
		const onAction = vi.fn();
		render( <CreditsMeter status={ paid } isOpen onToggle={ () => {} } onAction={ onAction } /> );
		expect( screen.getByText( 'Site credits' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Monthly plan' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Resets 17 Oct' ) ).toBeInTheDocument();
		expect(
			screen.getByText( `${ localNumber( 10.8 ) }k of ${ localNumber( 15 ) }k credits left` )
		).toBeInTheDocument();
		expect( screen.getByText( 'Top-ups' ) ).toBeInTheDocument();
		expect( screen.getByText( `${ localNumber( 800 ) } credits left` ) ).toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Manage' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Add credits' } ) ).toHaveClass( 'is-secondary' );
		fireEvent.click( screen.getByRole( 'button', { name: 'Add credits' } ) );
		expect( onAction ).toHaveBeenCalled();
	} );

	it( 'renders real fractional allowance details without inventing purchase or manage actions', () => {
		const status: CreditsStatus = {
			plan: 'paid',
			percent: 0.04,
			remaining: 1,
			pools: [
				{
					id: 'plan',
					label: 'Monthly plan',
					percent: 0.04,
					remaining: 1,
					total: 2500,
					dateLabel: 'Resets Oct 1 (UTC)',
				},
			],
		};
		render( <CreditsMeter status={ status } isOpen onToggle={ () => {} } /> );
		expect(
			screen.getByRole( 'button', { name: `Low on credits: ${ localNumber( 1 ) } credit left` } )
		).toBeInTheDocument();
		expect( screen.getByText( '<1%' ) ).toBeInTheDocument();
		expect(
			screen.getByText( `${ localNumber( 1 ) } of ${ localNumber( 2.5 ) }k credits left` )
		).toBeInTheDocument();
		expect(
			screen.getByRole( 'group', { name: 'Monthly plan, <1% left, Resets Oct 1 (UTC)' } )
		).toBeInTheDocument();
		expect( screen.queryByRole( 'button', { name: 'Add credits' } ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Manage' ) ).not.toBeInTheDocument();
		expect( screen.queryByText( 'Top-ups' ) ).not.toBeInTheDocument();
	} );

	it( 'replaces the detail with the used-all message on a paid plan at exactly zero', () => {
		render(
			<CreditsMeter status={ livePaid( 0 ) } isOpen onToggle={ () => {} } action={ upgrade } />
		);
		expect(
			screen.getByRole( 'button', { name: `Out of credits: ${ localNumber( 0 ) } credits left` } )
		).toBeInTheDocument();
		// Screen readers don't see the bar, so only the row's name says "left".
		const row = screen.getByRole( 'group', { name: 'Monthly plan, 0% left, Resets Oct 8 (UTC)' } );
		expect( within( row ).getByText( '0%' ) ).toHaveClass(
			'agents-manager-credits-details__pool-percent--exhausted'
		);
		expect( screen.getByText( 'You’ve used all your site credits.' ) ).toHaveClass(
			'agents-manager-credits-details__message'
		);
		expect(
			screen.queryByText( `of ${ localNumber( 80 ) }k credits left`, { exact: false } )
		).not.toBeInTheDocument();
		expect( screen.queryByText( /used all your free credits/ ) ).not.toBeInTheDocument();
		expect( screen.getByText( 'Monthly plan' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Resets Oct 8 (UTC)' ) ).toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: 'Upgrade' } ) ).toHaveClass( 'is-primary' );
	} );

	it( 'shows the purchase hint instead of a CTA to someone who can’t buy', () => {
		const purchaseHint = 'Ask a site admin to add more.';
		render(
			<CreditsMeter
				status={ livePaid( 0 ) }
				isOpen
				onToggle={ () => {} }
				purchaseHint={ purchaseHint }
			/>
		);
		expect( screen.getByText( 'You’ve used all your site credits.' ) ).toBeInTheDocument();
		expect( screen.getByText( purchaseHint ) ).toHaveClass(
			'agents-manager-credits-details__message'
		);
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: /Upgrade|Add credits/ } )
		).not.toBeInTheDocument();
	} );

	it( 'keeps the detail and neutral percent on a paid plan with one credit left', () => {
		render(
			<CreditsMeter status={ livePaid( 1 ) } isOpen onToggle={ () => {} } action={ upgrade } />
		);
		expect( screen.getByText( '<1%' ) ).not.toHaveClass(
			'agents-manager-credits-details__pool-percent--exhausted'
		);
		expect(
			screen.getByText( `${ localNumber( 1 ) } of ${ localNumber( 80 ) }k credits left` )
		).toBeInTheDocument();
		expect( screen.queryByText( /used all your/ ) ).not.toBeInTheDocument();
	} );

	it( 'gives the combined balance in the tooltip when only top-ups are left', () => {
		render(
			<CreditsMeter
				status={ { ...livePaid( 0 ), remaining: 67000 } }
				isOpen
				onToggle={ () => {} }
			/>
		);
		expect(
			screen.getByRole( 'button', { name: `${ localNumber( 67 ) }k credits left` } )
		).toBeInTheDocument();
		expect( screen.getByText( '0%' ) ).not.toHaveClass(
			'agents-manager-credits-details__pool-percent--exhausted'
		);
		expect(
			screen.getByText( `${ localNumber( 0 ) } of ${ localNumber( 80 ) }k credits left` )
		).toBeInTheDocument();
		expect( screen.queryByText( /used all your/ ) ).not.toBeInTheDocument();
	} );

	describe( 'top-ups', () => {
		// A live site with 10,800 of 15,000 plan credits left, through the real parser.
		const liveStatus = ( overrides: Partial< CreditSnapshot > = {} ) =>
			buildLiveCreditsStatus(
				parseCreditSnapshot(
					creditSnapshot( {
						credits_limit: 15000,
						credits_used: 4200,
						credits_remaining: 10800,
						credits_available: 10800,
						...overrides,
					} ),
					123
				)!
			);
		const topUps = {
			credits_available: 77800,
			top_up_credits_purchased: 100000,
			top_up_credits_used: 33000,
			top_up_credits_remaining: 67000,
		};
		const balanceOnly = ( name: string, amount: string ) => {
			const row = screen.getByRole( 'group', { name } );
			expect( row ).toHaveClass( 'agents-manager-credits-details__pool--balance-only' );
			expect( within( row ).getByText( 'Top-ups' ) ).toHaveClass(
				'agents-manager-credits-details__pool-label'
			);
			expect( within( row ).getByText( amount ) ).toHaveClass(
				'agents-manager-credits-details__pool-balance'
			);
			expect( within( row ).getByText( amount ) ).not.toHaveClass(
				'agents-manager-credits-details__pool-percent--exhausted'
			);
			expect( within( row ).queryByText( /%/ ) ).not.toBeInTheDocument();
			expect( row.querySelector( '.agents-manager-credits-details__bar' ) ).toBeNull();
		};

		it( 'shows bought top-ups as their balance under a muted label', () => {
			render( <CreditsMeter status={ liveStatus( topUps ) } isOpen onToggle={ () => {} } /> );
			const amount = `${ localNumber( 67 ) }k credits left`;
			balanceOnly( `Top-ups, ${ amount }`, amount );
			expect(
				screen.getByRole( 'group', { name: 'Monthly plan, 72% left, Resets Oct 1 (UTC)' } )
			).not.toHaveClass( 'agents-manager-credits-details__pool--balance-only' );
			expect( screen.getByText( '72%' ) ).toBeInTheDocument();
			expect(
				screen.getByText( `${ localNumber( 10.8 ) }k of ${ localNumber( 15 ) }k credits left` )
			).toBeInTheDocument();
			expect(
				screen.getByRole( 'button', { name: `${ localNumber( 77.8 ) }k credits left` } )
			).toBeInTheDocument();
		} );

		it( 'has no top-ups row once the pack is used up', () => {
			render(
				<CreditsMeter
					status={ liveStatus( {
						credits_used: 15000,
						credits_remaining: 0,
						credits_available: 0,
						exhausted: true,
						top_up_credits_purchased: 100000,
						top_up_credits_used: 100000,
						top_up_credits_remaining: 0,
					} ) }
					isOpen
					onToggle={ () => {} }
				/>
			);
			expect( screen.queryByText( 'Top-ups' ) ).not.toBeInTheDocument();
			expect( screen.getByText( '0%' ) ).toHaveClass(
				'agents-manager-credits-details__pool-percent--exhausted'
			);
			expect( screen.getByText( /used all your site credits/ ) ).toBeInTheDocument();
		} );

		it( 'has no top-ups row once the pack is used up, with plan credits left', () => {
			render(
				<CreditsMeter
					status={ liveStatus( {
						top_up_credits_purchased: 100000,
						top_up_credits_used: 100000,
						top_up_credits_remaining: 0,
					} ) }
					isOpen
					onToggle={ () => {} }
				/>
			);
			expect( screen.queryByText( 'Top-ups' ) ).not.toBeInTheDocument();
			expect( screen.getByText( '72%' ) ).toBeInTheDocument();
		} );

		it( 'keeps the top-ups row when only the plan is used up', () => {
			render(
				<CreditsMeter
					status={ liveStatus( {
						...topUps,
						credits_used: 15000,
						credits_remaining: 0,
						credits_available: 67000,
					} ) }
					isOpen
					onToggle={ () => {} }
				/>
			);
			const amount = `${ localNumber( 67 ) }k credits left`;
			balanceOnly( `Top-ups, ${ amount }`, amount );
			expect( screen.getByText( '0%' ) ).not.toHaveClass(
				'agents-manager-credits-details__pool-percent--exhausted'
			);
			expect( screen.queryByText( /used all your/ ) ).not.toBeInTheDocument();
		} );

		it.each( [
			[ 'not enrolled in top-ups', {} ],
			[
				'with unreadable purchases',
				{
					top_up_credits_purchased: null,
					top_up_credits_used: 33000,
					top_up_credits_remaining: null,
				},
			],
			[
				'that never bought top-ups',
				{ top_up_credits_purchased: 0, top_up_credits_used: 0, top_up_credits_remaining: 0 },
			],
			[ 'with top-ups that disagree with its balance', { ...topUps, credits_available: 77799 } ],
		] as const )( 'has no top-ups row for a site %s', ( _, overrides ) => {
			render( <CreditsMeter status={ liveStatus( overrides ) } isOpen onToggle={ () => {} } /> );
			expect( screen.queryByText( 'Top-ups' ) ).not.toBeInTheDocument();
			expect( screen.getByText( 'Monthly plan' ) ).toBeInTheDocument();
		} );

		it( 'gives demo top-ups the same balance-only row', () => {
			render(
				<CreditsMeter
					status={ buildMockCreditsStatus( 'paid', 50 ) }
					isOpen
					onToggle={ () => {} }
					onAction={ () => {} }
				/>
			);
			const amount = `${ localNumber( 1 ) }k credits left`;
			balanceOnly( `Top-ups, ${ amount }`, amount );
			expect(
				screen.getByRole( 'group', { name: 'Monthly plan, 46% left, Resets 17 Oct' } )
			).toBeInTheDocument();
		} );
	} );

	it( 'labels a spendable fraction as under one percent, not exhausted', () => {
		const freeFraction: CreditsStatus = {
			plan: 'free',
			percent: 0.4,
			pools: [ { id: 'free', label: 'Free credits', percent: 0.4 } ],
		};
		render( <CreditsMeter status={ freeFraction } isOpen onToggle={ () => {} } /> );
		expect(
			screen.getByRole( 'button', { name: 'Low on credits: <1% of free credits left' } )
		).toBeInTheDocument();
		expect( screen.getByText( '<1%' ) ).toBeInTheDocument();
		expect( screen.queryByText( /used all your free credits/ ) ).not.toBeInTheDocument();
	} );

	it( 'shows the out-of-credits message and Upgrade on an exhausted free plan', () => {
		render(
			<CreditsMeter
				status={ freeOut }
				isOpen
				onToggle={ () => {} }
				onAction={ () => {} }
				manageUrl="/credits"
			/>
		);
		expect( screen.getByText( '0%' ) ).toHaveClass(
			'agents-manager-credits-details__pool-percent--exhausted'
		);
		expect( screen.getByText( 'You’ve used all your free credits.' ) ).toHaveClass(
			'agents-manager-credits-details__message'
		);
		expect( screen.queryByText( /used all your site credits/ ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Upgrade' } ) ).toHaveClass( 'is-primary' );
		expect( screen.getByRole( 'link', { name: 'Manage' } ) ).toHaveAttribute( 'href', '/credits' );
	} );
} );
