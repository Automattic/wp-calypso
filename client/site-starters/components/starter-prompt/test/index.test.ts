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
		expect( prompt ).toContain( 'up to three' );
		expect( prompt ).toContain( 'wait for my reply' );
		expect( prompt ).toContain( 'Don’t make up facts' );
		expect( prompt ).toContain( 'give me the preview link' );
		expect( prompt ).toContain( 'how to launch the site' );
		expect( prompt ).not.toMatch( /\n{3}/ );
	} );

	it( 'ends with the numbered questions', () => {
		const prompt = getStarterPrompt( 'bakery', [
			question,
			{ ...question, id: 'town', label: 'Your town' },
		] );

		expect( prompt.endsWith( '\n\nQuestions:\n\n1. Your bakery’s name\n2. Your town' ) ).toBe(
			true
		);
	} );

	it( 'treats a starter with only blank questions as one without questions', () => {
		expect( getStarterPrompt( 'bakery', [ { ...question, label: ' ' } ] ) ).toBe(
			getStarterPrompt( 'bakery', [] )
		);
	} );
} );
