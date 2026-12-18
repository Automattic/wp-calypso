/**
 * @vitest-environment jsdom
 */

import { getOmnibarLinkLocation } from '../navigation';

const click = { button: 0, metaKey: false, altKey: false, ctrlKey: false, shiftKey: false };

describe( 'getOmnibarLinkLocation', () => {
	test( 'returns the path of a link to the current origin', () => {
		const href = `${ window.location.origin }/sites?search=test#top`;

		expect( getOmnibarLinkLocation( click, { href }, '/' ) ).toBe( '/sites?search=test#top' );
	} );

	test.each( [
		[ 'another origin', { href: 'https://wordpress.com/reader' }, click ],
		[ 'a new tab', { href: '/sites', target: '_blank' }, click ],
		[ 'a modified click', { href: '/sites' }, { ...click, metaKey: true } ],
		[ 'a middle click', { href: '/sites' }, { ...click, button: 1 } ],
		[ 'a path outside the basepath', { href: '/reader' }, click, '/v2' ],
	] )( 'leaves %s to the browser', ( _, node, event, basepath = '/' ) => {
		expect( getOmnibarLinkLocation( event, node, basepath ) ).toBeNull();
	} );

	test( 'keeps the basepath in the path', () => {
		expect( getOmnibarLinkLocation( click, { href: '/v2/sites' }, '/v2' ) ).toBe( '/v2/sites' );
	} );
} );
