/**
 * @vitest-environment jsdom
 */
import { getStarterPrompt } from '../index';
import type { SiteStarterQuestion } from '@automattic/api-core';

const question: SiteStarterQuestion = {
	id: 'name',
	type: 'text',
	label: 'Your bakery’s name',
	help: '',
	placeholder: '',
	required: true,
};

describe( 'getStarterPrompt', () => {
	it.each( [
		[ 'with questions', [ question ] ],
		[ 'without questions', [] ],
	] )( 'covers copying, asking, editing and next steps %s', ( _, questions ) => {
		const prompt = getStarterPrompt( 'neighbourhood-bakery', questions );

		expect( prompt ).toContain( 'copy the neighbourhood-bakery starter site' );
		expect( prompt ).toContain( 'give me the full preview link' );
		expect( prompt ).toContain( 'up to three questions at a time' );
		expect( prompt ).toContain( 'Wait for my answers' );
		expect( prompt ).toContain( 'Don’t make up facts' );
		expect( prompt ).toContain( 'current expiry date' );
		expect( prompt ).toContain( 'Give me the launch link' );
		expect( prompt ).not.toMatch( /\n{3}/ );
	} );

	it( 'treats a starter with only blank questions as one without questions', () => {
		expect( getStarterPrompt( 'bakery', [ { ...question, label: ' ' } ] ) ).toBe(
			getStarterPrompt( 'bakery', [] )
		);
	} );
} );
