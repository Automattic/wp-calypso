/**
 * @vitest-environment jsdom
 */
import { isInSupportSession } from '../utils';

describe( 'isInSupportSession', () => {
	afterEach( () => {
		document.body.innerHTML = '';
		document.body.className = '';
	} );

	it( 'returns false when the page has no support session markers', () => {
		expect( isInSupportSession() ).toBeFalsy();
	} );

	it.each( [
		'<div id="wp-admin-bar-support-session-details"></div>',
		'<div id="a8c-support-session-overlay"></div>',
		'<div id="wpcom"><div class="is-support-session"></div></div>',
	] )( 'returns true when the page contains %s', ( html ) => {
		document.body.innerHTML = html;
		expect( isInSupportSession() ).toBeTruthy();
	} );

	it( 'returns true when the body has the support-session class', () => {
		document.body.classList.add( 'support-session' );
		expect( isInSupportSession() ).toBeTruthy();
	} );

	it( 'ignores a support session class deeper than a direct child of #wpcom', () => {
		document.body.innerHTML =
			'<div id="wpcom"><div><div class="is-support-session"></div></div></div>';
		expect( isInSupportSession() ).toBeFalsy();
	} );
} );
