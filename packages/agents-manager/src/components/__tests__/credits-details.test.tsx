import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { creditSnapshot } from '../../utils/__tests__/fixtures/credit-snapshot';
import { buildLiveCreditsStatus } from '../../utils/live-credits';
import { CreditsDetails } from '../credits-details';

vi.mock( 'i18n-calypso', () => ( { getBrowserSafeLocale: () => 'en' } ) );

const status = buildLiveCreditsStatus(
	creditSnapshot( { credits_limit: 15000, credits_used: 3000, credits_remaining: 12000 } )
);
const link = {
	label: 'Upgrade',
	href: 'https://example.com/plans',
	target: '_blank',
	rel: 'noopener noreferrer',
};

describe( 'CreditsDetails', () => {
	it( 'puts the offer between the balance and the buttons', () => {
		render(
			<CreditsDetails
				status={ status }
				offer="Add 100k one-time credits."
				buttons={ [ { ...link, variant: 'primary' } ] }
			/>
		);

		const offer = screen.getByText( 'Add 100k one-time credits.' );
		expect(
			screen.getByRole( 'group', { name: /^Monthly plan/ } ).compareDocumentPosition( offer )
		).toBe( Node.DOCUMENT_POSITION_FOLLOWING );
		expect( offer.compareDocumentPosition( screen.getByRole( 'link', { name: 'Upgrade' } ) ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
	} );

	// The demo's lone Add credits is secondary, so no rule such as "the first is primary" holds.
	it( 'gives each button the variant it was given', () => {
		render(
			<CreditsDetails
				status={ status }
				buttons={ [
					{ ...link, label: 'Add credits', variant: 'secondary' },
					{ label: 'Upgrade', variant: 'primary', onClick: () => {} },
				] }
			/>
		);

		expect( screen.getByRole( 'link', { name: 'Add credits' } ) ).toHaveClass( 'is-secondary' );
		expect( screen.getByRole( 'button', { name: 'Upgrade' } ) ).toHaveClass( 'is-primary' );
	} );
} );
