import { getCreditsAdded, getCreditsAddedNotice, getTopUpCreditsPurchased } from '../credits-added';

describe( 'getCreditsAdded', () => {
	it( 'is the rise in top-up credits bought', () => {
		expect( getCreditsAdded( 100_000, 200_000 ) ).toBe( 100_000 );
	} );

	it.each( [
		[ 'the first balance', undefined, 100_000 ],
		[ 'an unreadable total', 100_000, undefined ],
		[ 'no change', 100_000, 100_000 ],
		[ 'a drop, as after a refund', 200_000, 100_000 ],
	] )( 'is undefined for %s', ( _, previous, purchased ) => {
		expect( getCreditsAdded( previous, purchased ) ).toBeUndefined();
	} );
} );

describe( 'getTopUpCreditsPurchased', () => {
	it( 'reads the total from a raw balance', () => {
		expect( getTopUpCreditsPurchased( { top_up_credits_purchased: 100_000 } ) ).toBe( 100_000 );
	} );

	it.each( [
		null,
		'text',
		{},
		{ top_up_credits_purchased: null },
		{ top_up_credits_purchased: '5' },
		{ top_up_credits_purchased: 1.5 },
		{ top_up_credits_purchased: -1 },
		{ top_up_credits_purchased: Number.MAX_SAFE_INTEGER + 2 },
	] )( 'is undefined when the balance does not say: %j', ( snapshot ) => {
		expect( getTopUpCreditsPurchased( snapshot ) ).toBeUndefined();
	} );
} );

describe( 'getCreditsAddedNotice', () => {
	it( 'says how many credits were added, with an optional action', () => {
		const action = { label: 'Continue', onClick: () => {} };
		expect( getCreditsAddedNotice( 1 ) ).toEqual( {
			message: '1 credit added',
			status: 'success',
			action: undefined,
		} );
		expect( getCreditsAddedNotice( 100_000, action ) ).toEqual( {
			message: '100,000 credits added',
			status: 'success',
			action,
		} );
	} );
} );
