import { act, render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { creditSnapshot } from '../../utils/__tests__/fixtures/credit-snapshot';
import { buildLiveCreditsStatus } from '../../utils/live-credits';
import { CreditsAnswer, CreditsMessage } from '../credits-answer';

vi.mock( 'i18n-calypso', () => ( { getBrowserSafeLocale: () => 'en' } ) );

const status = buildLiveCreditsStatus(
	creditSnapshot( {
		credits_limit: 15000,
		credits_used: 3000,
		credits_remaining: 12000,
		credits_available: 72000,
		top_up_credits_purchased: 100000,
		top_up_credits_remaining: 60000,
	} )
);
const personal = buildLiveCreditsStatus(
	creditSnapshot( {
		plan_tier: 'personal',
		credits_limit: 10000,
		credits_used: 2000,
		credits_remaining: 8000,
		upgrade_plan_tier: 'premium',
		upgrade_credits_limit: 30000,
		upgrade_plan_name: 'Premium',
	} )
);
const upgrade = {
	kind: 'upgrade' as const,
	label: 'Upgrade',
	href: 'https://example.com/plans',
	target: '_blank',
	rel: 'noopener noreferrer',
	onClick: vi.fn(),
};
const addCredits = {
	...upgrade,
	kind: 'top_up' as const,
	label: 'Add credits',
	href: 'https://example.com/checkout',
};
const answer = {
	status,
	actions: [],
	createdAt: 0,
};

describe( 'CreditsAnswer', () => {
	it( 'shows the popover’s details: the total, then the plan with its date, percent and detail', () => {
		render( <CreditsAnswer { ...answer } /> );

		expect( screen.getByText( '72k credits left' ) ).toBeVisible();
		const plan = screen.getByRole( 'group', {
			name: 'Monthly plan, 80% left, Resets Oct 1 (UTC)',
		} );
		expect( within( plan ).getByText( '80%' ) ).toBeVisible();
		expect( within( plan ).getByText( '12k of 15k credits left' ) ).toBeVisible();
		expect( screen.queryByRole( 'table' ) ).not.toBeInTheDocument();
	} );

	it( 'names the card after its title', () => {
		render( <CreditsAnswer { ...answer } /> );

		expect( screen.getByRole( 'group', { name: 'Site credits' } ) ).toHaveTextContent(
			/^Site credits72k credits left/
		);
	} );

	// The chat sets its own text size on everything in a message that doesn't opt out.
	it( 'opts the card out of the chat’s message text', () => {
		render( <CreditsAnswer { ...answer } /> );

		expect( screen.getByRole( 'group', { name: 'Site credits' } ) ).toHaveAttribute(
			'data-agenttic-isolated'
		);
	} );

	it( 'shows the top-ups left as their own row', () => {
		render( <CreditsAnswer { ...answer } /> );

		expect( screen.getByRole( 'group', { name: 'Top-ups, 60k credits left' } ) ).toBeVisible();
	} );

	it( 'leaves out the top-ups row once they are used up', () => {
		const usedUp = buildLiveCreditsStatus(
			creditSnapshot( { top_up_credits_purchased: 1000, top_up_credits_remaining: 0 } )
		);
		render( <CreditsAnswer { ...answer } status={ usedUp } /> );

		expect( screen.queryByText( 'Top-ups' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'group', { name: /^Monthly plan/ } ) ).toBeVisible();
	} );

	// Unreadable top-up purchases get no row, so only the total shows what they add.
	it( 'leads with the combined balance when more is available than the plan holds', () => {
		const unknownTopUps = buildLiveCreditsStatus(
			creditSnapshot( {
				credits_limit: 15000,
				credits_used: 4200,
				credits_remaining: 10800,
				credits_available: 77800,
				top_up_credits_purchased: null,
				top_up_credits_remaining: 67000,
			} )
		);
		render( <CreditsAnswer { ...answer } status={ unknownTopUps } /> );

		expect( screen.getByText( '77.8k credits left' ) ).toBeVisible();
		expect( screen.queryByText( 'Top-ups' ) ).not.toBeInTheDocument();
	} );

	it( 'says the site’s credits are used up at zero', () => {
		const exhausted = buildLiveCreditsStatus(
			creditSnapshot( {
				credits_used: 2500,
				credits_remaining: 0,
				credits_available: 0,
				exhausted: true,
			} )
		);
		render( <CreditsAnswer { ...answer } status={ exhausted } /> );

		expect( screen.getByText( 'You’ve used all your site credits.' ) ).toBeVisible();
		expect( screen.getByText( '0%' ) ).toHaveClass(
			'agents-manager-credits-details__pool-percent--exhausted'
		);
	} );

	it( 'says what Upgrade and Add credits get, as links that open a new tab and record the click', () => {
		render(
			<CreditsAnswer { ...answer } status={ personal } actions={ [ upgrade, addCredits ] } />
		);

		expect(
			screen.getByText(
				'Upgrade to Premium plan with 30k monthly credits included, or add 100k one-time credits.'
			)
		).toBeVisible();
		expect( screen.queryByText( /hosting plan|Need more/ ) ).not.toBeInTheDocument();
		const link = screen.getByRole( 'link', { name: 'Upgrade' } );
		expect( link ).toHaveAttribute( 'href', upgrade.href );
		expect( link ).toHaveAttribute( 'target', '_blank' );
		expect( screen.getByRole( 'link', { name: 'Add credits' } ) ).toHaveAttribute(
			'href',
			addCredits.href
		);
		act( () => link.click() );
		expect( upgrade.onClick ).toHaveBeenCalledTimes( 1 );
	} );

	// A renamed plan needs no change here.
	it( 'names the plan as the server does, with its monthly credits', () => {
		const premium = buildLiveCreditsStatus(
			creditSnapshot( {
				plan_tier: 'premium',
				credits_limit: 30000,
				credits_used: 2000,
				credits_remaining: 28000,
				upgrade_plan_tier: 'business',
				upgrade_credits_limit: 100000,
				upgrade_plan_name: 'Creator',
			} )
		);
		render( <CreditsAnswer { ...answer } status={ premium } actions={ [ upgrade ] } /> );

		expect(
			screen.getByText( 'Upgrade to Creator plan with 100k monthly credits included.' )
		).toBeVisible();
	} );

	// A balance from before the server named the plan, or one whose plan it couldn't name.
	it( 'offers a general upgrade when the balance names no plan', () => {
		const unnamed = buildLiveCreditsStatus(
			creditSnapshot( {
				plan_tier: 'personal',
				credits_limit: 10000,
				upgrade_plan_tier: 'premium',
				upgrade_credits_limit: 30000,
			} )
		);
		render(
			<CreditsAnswer { ...answer } status={ unnamed } actions={ [ upgrade, addCredits ] } />
		);

		expect(
			screen.getByText(
				'Upgrade to a higher plan with more monthly credits included, or add 100k one-time credits.'
			)
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Upgrade' } ) ).toBeVisible();
	} );

	// An admin who didn't buy the plan: the balance names an upgrade they can't buy.
	it( 'offers only a credits pack to someone who can’t upgrade', () => {
		render( <CreditsAnswer { ...answer } status={ personal } actions={ [ addCredits ] } /> );

		expect( screen.getByText( 'Add 100k one-time credits.' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Add credits' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link', { name: /Upgrade/ } ) ).not.toBeInTheDocument();
	} );

	it( 'draws Upgrade as the primary button and Add credits as the secondary one', () => {
		render(
			<CreditsAnswer { ...answer } status={ personal } actions={ [ upgrade, addCredits ] } />
		);

		expect( screen.getByRole( 'link', { name: 'Upgrade' } ) ).toHaveClass( 'is-primary' );
		expect( screen.getByRole( 'link', { name: 'Add credits' } ) ).toHaveClass( 'is-secondary' );
	} );

	it( 'draws a lone button as primary', () => {
		render( <CreditsAnswer { ...answer } status={ personal } actions={ [ addCredits ] } /> );

		expect( screen.getByRole( 'link', { name: 'Add credits' } ) ).toHaveClass( 'is-primary' );
	} );

	it( 'says who to ask instead of showing a button', () => {
		render( <CreditsAnswer { ...answer } purchaseHint="Ask a site admin to add more." /> );

		expect( screen.getByText( 'Ask a site admin to add more.' ) ).toBeVisible();
		expect( screen.queryByText( /one-time/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	it( 'offers nothing when it isn’t known who may buy', () => {
		render( <CreditsAnswer { ...answer } /> );

		expect( screen.queryByText( /monthly credits|one-time/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	it( 'announces a new answer to screen readers', () => {
		render( <CreditsAnswer { ...answer } createdAt={ Date.now() } /> );

		expect( screen.getByRole( 'status' ) ).toHaveTextContent( /^72k credits left\. Resets Oct 1/ );
	} );

	it( 'stays quiet when an old answer comes back with the chat', () => {
		render( <CreditsAnswer { ...answer } createdAt={ Date.now() - 60000 } /> );

		expect( screen.getByRole( 'status' ) ).toBeEmptyDOMElement();
	} );
} );

describe( 'CreditsMessage', () => {
	it( 'announces a fresh reply, and draws nothing else', () => {
		const { container } = render(
			<CreditsMessage text="Still loading." createdAt={ Date.now() } />
		);

		expect( screen.getByRole( 'status' ).textContent ).toBe( 'Still loading.' );
		expect( container.textContent ).toBe( 'Still loading.' );
	} );

	it( 'does not announce an old reply again when the chat remounts', () => {
		render( <CreditsMessage text="Still loading." createdAt={ Date.now() - 60000 } /> );

		expect( screen.getByRole( 'status' ).textContent ).toBe( '' );
	} );
} );
