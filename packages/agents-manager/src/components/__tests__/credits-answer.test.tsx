import { act, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { creditSnapshot } from '../../utils/__tests__/fixtures/credit-snapshot';
import { localNumber } from '../../utils/__tests__/fixtures/local-number';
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
	resetDate: 'Oct 17',
	actions: [],
	createdAt: 0,
};

describe( 'CreditsAnswer', () => {
	it( 'tabulates the plan, the top-ups and the total', () => {
		render( <CreditsAnswer { ...answer } /> );

		const rows = screen.getAllByRole( 'row' ).map( ( row ) => row.textContent );
		expect( rows ).toEqual( [
			'SourceRemainingResets',
			'Monthly plan12kOct 17 (UTC)',
			'Top-ups60kNever expires',
			'Total72k',
		] );
	} );

	it( 'leaves out the top-ups and the total for a site with none left', () => {
		const usedUp = buildLiveCreditsStatus(
			creditSnapshot( { top_up_credits_purchased: 1000, top_up_credits_remaining: 0 } )
		);
		render( <CreditsAnswer { ...answer } status={ usedUp } /> );

		expect( screen.queryByRole( 'rowheader', { name: 'Top-ups' } ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'rowheader', { name: 'Total' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows the total when more is available than the plan holds, even with no top-ups row', () => {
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

		expect( screen.getAllByRole( 'row' ).map( ( row ) => row.textContent ) ).toEqual( [
			'SourceRemainingResets',
			'Monthly plan10.8kOct 17 (UTC)',
			'Total77.8k',
		] );
	} );

	it( 'says what Upgrade and Add credits get, as links that open a new tab and record the click', () => {
		render(
			<CreditsAnswer { ...answer } status={ personal } actions={ [ upgrade, addCredits ] } />
		);

		expect( screen.getByText( 'Need more credits? Choose an option:' ) ).toBeVisible();
		expect( screen.getByText( /all Premium features/ ) ).toHaveTextContent(
			`Upgrade to Premium: ${ localNumber( 30000 ) } credits every month instead of ${ localNumber(
				10000
			) }, plus all Premium features.`
		);
		expect( screen.getByText( /one time/ ) ).toHaveTextContent(
			`Add credits: ${ localNumber( 100000 ) } extra credits, one time. They never expire.`
		);
		expect( screen.queryByText( /hosting plan|Need more\?/ ) ).not.toBeInTheDocument();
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

	it( 'names Business and its monthly credits on a Premium site', () => {
		const premium = buildLiveCreditsStatus(
			creditSnapshot( {
				plan_tier: 'premium',
				credits_limit: 30000,
				credits_used: 2000,
				credits_remaining: 28000,
				upgrade_plan_tier: 'business',
				upgrade_credits_limit: 100000,
			} )
		);
		render( <CreditsAnswer { ...answer } status={ premium } actions={ [ upgrade ] } /> );

		expect( screen.getByText( /all Business features/ ) ).toHaveTextContent(
			`Upgrade to Business: ${ localNumber( 100000 ) } credits every month instead of ${ localNumber(
				30000
			) }, plus all Business features.`
		);
	} );

	// A balance from before the server named the plan.
	it( 'offers a general upgrade when the balance names no plan', () => {
		render( <CreditsAnswer { ...answer } actions={ [ upgrade ] } /> );

		expect( screen.getByText( /more credits every month/ ) ).toHaveTextContent(
			'Upgrade your plan: more credits every month.'
		);
		expect( screen.getByRole( 'link', { name: 'Upgrade' } ) ).toBeVisible();
	} );

	it( 'offers only a credits pack where there is no upgrade', () => {
		render( <CreditsAnswer { ...answer } actions={ [ addCredits ] } /> );

		expect( screen.getByText( /one time/ ) ).toHaveTextContent(
			`Add credits: ${ localNumber( 100000 ) } extra credits, one time. They never expire.`
		);
		expect( screen.getByRole( 'link', { name: 'Add credits' } ) ).toBeVisible();
		expect( screen.queryByText( /Choose an option/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link', { name: /Upgrade/ } ) ).not.toBeInTheDocument();
	} );

	it( 'says who to ask instead of showing a button', () => {
		render( <CreditsAnswer { ...answer } purchaseHint="Ask a site admin to add more." /> );

		expect( screen.getByText( 'Ask a site admin to add more.' ) ).toBeVisible();
		expect( screen.queryByText( /They never expire/ ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	it( 'offers nothing when it isn’t known who may buy', () => {
		render( <CreditsAnswer { ...answer } /> );

		expect( screen.queryByText( /every month|They never expire/ ) ).not.toBeInTheDocument();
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
