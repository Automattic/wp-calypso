/**
 * @vitest-environment jsdom
 */

import { openLinksInNewTab } from '../links';

describe( 'links on the page of the embedded Help Center', () => {
	let stop: () => void;

	function click(
		html: string,
		handled = false
	): { link: HTMLAnchorElement; isLeftToBrowser: boolean } {
		document.body.innerHTML = html;
		const link = document.querySelector( 'a' ) as HTMLAnchorElement;
		let isLeftToBrowser = false;

		if ( handled ) {
			link.addEventListener( 'click', ( event ) => event.preventDefault() );
		}
		// Last to hear of the click: jsdom can't follow a link, so nothing is left for it to try.
		window.addEventListener(
			'click',
			( event ) => {
				isLeftToBrowser = ! event.defaultPrevented;
				event.preventDefault();
			},
			{ once: true }
		);
		// The click lands on what is inside the link.
		( link.firstElementChild ?? link ).dispatchEvent(
			new MouseEvent( 'click', { bubbles: true, cancelable: true } )
		);

		return { link, isLeftToBrowser };
	}

	beforeEach( () => {
		stop = openLinksInNewTab();
	} );

	afterEach( () => {
		stop();
		document.body.replaceChildren();
	} );

	it.each( [
		[ 'a link with no target', '<a href="https://wordpress.com/plans/">Plans</a>' ],
		[
			'a link the chat aims at this page',
			'<a href="https://example.com/" target="_self">My site</a>',
		],
		[
			'a link aimed at the page around a frame',
			'<a href="https://example.com/" target="_top">Top</a>',
		],
		[
			'a link around an image',
			'<a href="https://example.com/a.png"><img alt="" src="a.png"></a>',
		],
	] )( 'opens %s in a new tab, and leaves following it to the browser', ( _name, html ) => {
		const { link, isLeftToBrowser } = click( html );

		expect( link.target ).toBe( '_blank' );
		expect( link.relList.contains( 'noopener' ) ).toBe( true );
		expect( isLeftToBrowser ).toBe( true );
	} );

	it.each( [
		[ 'a link to another part of the page', '<a href="#section">Section</a>', false ],
		[ 'an email link', '<a href="mailto:someone@example.com">Email</a>', false ],
		[
			'a file to save',
			'<a href="https://example.com/file.zip" download="file.zip">File</a>',
			false,
		],
		[
			'a link to a window of its own',
			'<a href="https://example.com/" target="chat">Chat</a>',
			false,
		],
		[
			'a link the Help Center opens itself',
			'<a href="https://wordpress.com/support/domains/">Domains</a>',
			true,
		],
	] )( 'leaves %s as it is', ( _name, html, handled ) => {
		const { link } = click( html, handled );

		expect( link.target ).not.toBe( '_blank' );
	} );
} );
