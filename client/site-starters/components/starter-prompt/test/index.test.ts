/**
 * @vitest-environment jsdom
 */
import { getStarterPrompt } from '../index';

const FIRST =
	'Use the WordPress.com connector to copy the neighbourhood-bakery starter site, and help me make it mine. Keep your replies short.';
const REST = [
	'While it copies, ask for a link to my website or a profile of mine, like Instagram or LinkedIn, and use it as a starting point. If I don’t have one, ask me about myself and the site instead. Once you have enough, make the edits right away, without summarizing my answers or asking me to confirm first. Anything on the site can change, not just the text: pages, layout and images. Suggest bigger changes if they’d suit me better. Don’t make up facts about me.',
	'When it’s ready, give me the preview link and tell me how to launch the site.',
].join( '\n\n' );
const PROMPT = `${ FIRST }\n\n${ REST }`;

describe( 'getStarterPrompt', () => {
	it( 'is the same for every starter when the visitor hasn’t typed anything', () => {
		expect( getStarterPrompt( { slug: 'neighbourhood-bakery' } ) ).toBe( PROMPT );
		expect( getStarterPrompt( { slug: 'neighbourhood-bakery', name: ' ', description: '' } ) ).toBe(
			PROMPT
		);
	} );

	it( 'adds the name and description the visitor typed after the first paragraph', () => {
		expect(
			getStarterPrompt( {
				slug: 'neighbourhood-bakery',
				name: ' Crumbs ',
				description: 'A bakery in town',
			} )
		).toBe(
			`${ FIRST }\n\nHere’s what I have so far:\nSite name: Crumbs\nSite description: A bakery in town\n\n${ REST }`
		);
	} );

	it( 'adds only what was typed', () => {
		expect( getStarterPrompt( { slug: 'neighbourhood-bakery', description: 'A bakery' } ) ).toBe(
			`${ FIRST }\n\nHere’s what I have so far:\nSite description: A bakery\n\n${ REST }`
		);
	} );
} );
