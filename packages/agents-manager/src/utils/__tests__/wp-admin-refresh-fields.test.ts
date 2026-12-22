import { vi } from 'vitest';
import { fetchCurrentScreen, refreshFields } from '../wp-admin-refresh-fields';

const FIELDS = ( values: { title: string; search: boolean; format: string; role: string } ) => `
	<input name="blogname" value="${ values.title }">
	<input type="checkbox" name="blog_public" value="0" ${ values.search ? 'checked' : '' }>
	<input type="radio" name="date_format" value="F j, Y" ${ values.format === 'long' ? 'checked' : '' }>
	<input type="radio" name="date_format" value="Y-m-d" ${ values.format === 'iso' ? 'checked' : '' }>
	<select name="default_role">
		<option value="subscriber" ${ values.role === 'subscriber' ? 'selected' : '' }>Subscriber</option>
		<option value="editor" ${ values.role === 'editor' ? 'selected' : '' }>Editor</option>
	</select>
	<input type="hidden" name="_wpnonce" value="nonce-${ values.title }">
	<input type="password" name="pass1" value="${ values.title }">`;

const BEFORE = { title: 'Old', search: false, format: 'long', role: 'subscriber' };
const AFTER = { title: 'New', search: true, format: 'iso', role: 'editor' };

function screenHtml( fields: string, extra = '' ): string {
	return `<div id="wpbody-content"><form>${ fields }</form>${ extra }</div>`;
}

function field< T extends Element = HTMLInputElement >( selector: string ): T {
	return document.querySelector< T >( `#wpbody-content ${ selector }` )!;
}

describe( 'refreshFields', () => {
	beforeEach( () => {
		document.body.innerHTML = screenHtml( FIELDS( BEFORE ) );
	} );

	it( 'gives text fields, checkboxes, radios and selects their saved values', () => {
		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ) ).toEqual( {
			refreshed: 5,
			conflicts: 0,
			hasConflict: false,
		} );

		expect( field( '[name=blogname]' ).value ).toBe( 'New' );
		expect( field( '[name=blog_public]' ).checked ).toBe( true );
		expect( field( '[name=date_format][value="Y-m-d"]' ).checked ).toBe( true );
		expect( field( '[name=date_format][value="F j, Y"]' ).checked ).toBe( false );
		expect( field< HTMLSelectElement >( '[name=default_role]' ).value ).toBe( 'editor' );
	} );

	it( 'leaves nonces and passwords as they were', () => {
		refreshFields( screenHtml( FIELDS( AFTER ) ) );

		expect( field( '[name=_wpnonce]' ).value ).toBe( 'nonce-Old' );
		expect( field( '[name=pass1]' ).value ).toBe( 'Old' );
	} );

	it( 'skips a list’s Quick Edit form, whose time is always the current one', () => {
		const quickEdit = ( minute: string ) =>
			`<table><tr class="inline-edit-row"><td><input name="mn" value="${ minute }"></td></tr></table>`;
		document.body.innerHTML = screenHtml( '', quickEdit( '27' ) );

		expect( refreshFields( screenHtml( '', quickEdit( '28' ) ) ).refreshed ).toBe( 0 );
	} );

	it( 'keeps a field the user edited, and counts it when its saved value changed too', () => {
		field( '[name=blogname]' ).value = 'Mine';

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ) ).toEqual( {
			refreshed: 4,
			conflicts: 1,
			hasConflict: true,
		} );
		expect( field( '[name=blogname]' ).value ).toBe( 'Mine' );
	} );

	it( 'counts a conflict once, until the saved value changes again, such as back', () => {
		field( '[name=blogname]' ).value = 'Mine';
		refreshFields( screenHtml( FIELDS( AFTER ) ) );

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ).conflicts ).toBe( 0 );
		expect(
			refreshFields( screenHtml( FIELDS( { ...AFTER, title: BEFORE.title } ) ) ).conflicts
		).toBe( 1 );
		expect( field( '[name=blogname]' ).value ).toBe( 'Mine' );
	} );

	it( 'has no conflict when the user typed the value that was saved', () => {
		field( '[name=blogname]' ).value = AFTER.title;

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ) ).toMatchObject( {
			conflicts: 0,
			hasConflict: false,
		} );
	} );

	it( 'refreshes an untouched dropdown that marks no option as selected', () => {
		const dropdown = ( selected: string ) =>
			screenHtml(
				`<select name="layout"><option value="a">A</option><option value="b" ${ selected }>B</option></select>`
			);
		document.body.innerHTML = dropdown( '' );

		expect( refreshFields( dropdown( 'selected' ) ) ).toMatchObject( {
			refreshed: 1,
			conflicts: 0,
		} );
		expect( field< HTMLSelectElement >( '[name=layout]' ).value ).toBe( 'b' );
	} );

	it( 'keeps a field the user has the cursor in', () => {
		field( '[name=blogname]' ).focus();

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ).conflicts ).toBe( 1 );
		expect( field( '[name=blogname]' ).value ).toBe( 'Old' );
	} );

	it( 'refreshes a field the user only had the cursor in once they leave it', () => {
		field( '[name=blogname]' ).focus();
		refreshFields( screenHtml( FIELDS( AFTER ) ) );
		field( '[name=blogname]' ).blur();

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ) ).toEqual( {
			refreshed: 1,
			conflicts: 0,
			hasConflict: false,
		} );
		expect( field( '[name=blogname]' ).value ).toBe( 'New' );
	} );

	it( 'treats a refreshed field as unedited from then on', () => {
		refreshFields( screenHtml( FIELDS( AFTER ) ) );

		expect( refreshFields( screenHtml( FIELDS( BEFORE ) ) ) ).toEqual( {
			refreshed: 5,
			conflicts: 0,
			hasConflict: false,
		} );
		expect( field( '[name=blogname]' ).value ).toBe( 'Old' );
	} );

	it( 'tells the screen’s own scripts about a refreshed field', () => {
		const onChange = vi.fn();
		field( '[name=blogname]' ).addEventListener( 'change', onChange );

		refreshFields( screenHtml( FIELDS( AFTER ) ) );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'takes values only, never the fetched page’s markup or scripts', () => {
		const html = screenHtml(
			FIELDS( { ...BEFORE, title: '<img src=x onerror=alert(1)>'.replace( /"/g, '' ) } ),
			'<script>window.fetchedScriptRan = true;</script><p id="injected">Hi</p>'
		);

		refreshFields( html );

		expect( document.querySelector( '#injected' ) ).toBeNull();
		expect( document.querySelector( '#wpbody-content img' ) ).toBeNull();
		expect( ( window as { fetchedScriptRan?: boolean } ).fetchedScriptRan ).toBeUndefined();
	} );

	it( 'does nothing when the fetched page is not this screen', () => {
		expect(
			refreshFields( '<form id="loginform"><input name="blogname" value="New"></form>' )
		).toEqual( { refreshed: 0, conflicts: 0, hasConflict: false } );
	} );
} );

describe( 'fetchCurrentScreen', () => {
	const fetch = vi.fn();

	function visit( path: string ): void {
		window.history.replaceState( null, '', path );
	}

	beforeEach( () => {
		fetch.mockReset();
		vi.stubGlobal( 'fetch', fetch );
		onTestFinished( () => {
			vi.unstubAllGlobals();
			visit( '/' );
		} );
	} );

	it( 'fetches the screen the user has open', async () => {
		visit( '/wp-admin/options-general.php' );
		fetch.mockResolvedValue( { ok: true, url: window.location.href, text: async () => '<html>' } );

		await expect( fetchCurrentScreen() ).resolves.toBe( '<html>' );
		expect( fetch ).toHaveBeenCalledWith( window.location.href, { credentials: 'same-origin' } );
	} );

	it.each( [ '?action=delete&id=5', '?page=tool&_wpnonce=abc' ] )(
		'does not fetch a URL that may act on load: `%s`',
		async ( query ) => {
			visit( `/wp-admin/admin.php${ query }` );

			await expect( fetchCurrentScreen() ).resolves.toBeNull();
			expect( fetch ).not.toHaveBeenCalled();
		}
	);

	it( 'gives nothing when the request lands on another screen, such as the login form', async () => {
		visit( '/wp-admin/options-general.php' );
		fetch.mockResolvedValue( {
			ok: true,
			url: `${ window.location.origin }/wp-login.php`,
			text: async () => '<html>',
		} );

		await expect( fetchCurrentScreen() ).resolves.toBeNull();
	} );

	it( 'gives nothing when the request fails', async () => {
		visit( '/wp-admin/options-general.php' );
		fetch.mockRejectedValue( new Error( 'offline' ) );

		await expect( fetchCurrentScreen() ).resolves.toBeNull();
	} );
} );
