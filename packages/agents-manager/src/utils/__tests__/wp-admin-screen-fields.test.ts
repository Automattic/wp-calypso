import { vi } from 'vitest';
import { fetchCurrentScreen, refreshFields } from '../wp-admin-screen-fields';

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
			refreshedCount: 4,
			hasStaleField: false,
			hasNewConflict: false,
			conflict: null,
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

	it.each( [
		[ 'text field', '[name=blogname]', 'value', 'Mine', 'New' ],
		[ 'dropdown', '[name=default_role]', 'value', 'author', 'editor' ],
		[ 'radio group', '[value="c"]', 'checked', true, false ],
	] as const )(
		'switches an edited %s to the saved value and back',
		( _case, selector, property, mine, saved ) => {
			const fields = ( values: typeof BEFORE ) =>
				screenHtml(
					FIELDS( values ).replace(
						'</select>',
						'<option value="author">Author</option></select>'
					),
					'<input type="radio" name="date_format" value="c">'
				);
			document.body.innerHTML = fields( BEFORE );
			Object.assign( field( selector ), { [ property ]: mine } );

			const { conflict } = refreshFields( fields( AFTER ) )!;
			expect( field( selector ) ).toHaveProperty( property, mine );

			const restoreEdits = conflict!.applySaved();
			expect( field( selector ) ).toHaveProperty( property, saved );

			restoreEdits();
			expect( field( selector ) ).toHaveProperty( property, mine );
			expect( refreshFields( fields( AFTER ) )?.conflict ).not.toBeNull();
		}
	);

	it.each( [
		[
			'its label',
			( saved: string ) =>
				`<label for="f">Tagline</label><input id="f" name="f" value="${ saved }">`,
			() => ( field( '[name=f]' ).value = 'b' ),
			'Tagline',
		],
		[
			'the text of a label around it',
			( saved: string ) =>
				`<label>Posts page: <select name="f">${ [ 'a', 'b', 'c' ]
					.map( ( value ) => `<option ${ value === saved ? 'selected' : '' }>${ value }</option>` )
					.join( '' ) }</select></label>`,
			() => ( field( '[name=f]' ).value = 'b' ),
			'Posts page',
		],
		[
			'a radio group’s legend',
			( saved: string ) =>
				`<fieldset><legend>Feed</legend>${ [ 'a', 'b', 'c' ]
					.map(
						( value ) =>
							`<label><input type="radio" name="f" value="${ value }" ${ value === saved ? 'checked' : '' }> ${ value }</label>`
					)
					.join( '' ) }</fieldset>`,
			() => ( field( '[value=b]' ).checked = true ),
			'Feed',
		],
		[
			'the legend around several conflicting fields',
			( saved: string ) =>
				`<fieldset><legend>Time Format</legend><input name="f" value="${ saved }"><input name="custom" value="${ saved }"></fieldset>`,
			() => ( field( '[name=f]' ).value = field( '[name=custom]' ).value = 'b' ),
			'Time Format',
		],
		[
			'nothing without a label',
			( saved: string ) => `<input name="f" value="${ saved }">`,
			() => ( field( '[name=f]' ).value = 'b' ),
			undefined,
		],
	] )( 'names a conflicting field by %s', ( _case, getHtml, edit, label ) => {
		document.body.innerHTML = screenHtml( getHtml( 'a' ) );
		edit();

		const { conflict } = refreshFields( screenHtml( getHtml( 'c' ) ) )!;

		expect( conflict ).not.toBeNull();
		expect( conflict?.label ).toBe( label );
	} );

	it( 'adds the saved option a dropdown doesn’t have yet, such as a page the agent just created', () => {
		document.body.innerHTML = screenHtml(
			'<select name="page_on_front"><option value="1" selected>Home</option></select>'
		);

		refreshFields(
			screenHtml(
				'<select name="page_on_front"><option value="1">Home</option><option value="2" selected>About</option></select>'
			)
		);

		const dropdown = field< HTMLSelectElement >( '[name=page_on_front]' );
		expect( dropdown.value ).toBe( '2' );
		expect( dropdown.selectedOptions[ 0 ].text ).toBe( 'About' );
	} );

	it( 'leaves a radio group alone when its options changed', () => {
		const option = ( value: string, attribute = '' ) =>
			`<input type="radio" name="front" value="${ value }" ${ attribute }>`;
		document.body.innerHTML = screenHtml( option( 'a', 'checked' ) );

		expect(
			refreshFields( screenHtml( option( 'a' ) + option( 'b', 'checked' ) ) )?.refreshedCount
		).toBe( 0 );
		expect( field( '[value=a]' ).checked ).toBe( true );
	} );

	it.each( [
		[
			'a list’s Quick Edit form, whose time is always the current one',
			( value: string ) =>
				`<table><tr class="inline-edit-row"><td><input name="mn" value="${ value }"></td></tr></table>`,
		],
		[
			'Screen Options, which save themselves',
			( value: string ) =>
				`<div id="screen-meta"><input name="wp_screen_options[value]" value="${ value }"></div>`,
		],
	] )( 'skips %s', ( _case, getHtml ) => {
		document.body.innerHTML = screenHtml( getHtml( '01' ) );

		expect( refreshFields( screenHtml( getHtml( '02' ) ) )?.refreshedCount ).toBe( 0 );
	} );

	it.each( [
		[ 'site_icon', true ],
		[ '_wpnonce', false ],
	] )( 'reports whether a hidden setting is out of date: `%s`', ( name, isReported ) => {
		const hidden = ( value: string ) =>
			screenHtml( `<input type="hidden" name="${ name }" value="${ value }">` );
		document.body.innerHTML = hidden( '10' );

		expect( refreshFields( hidden( '20' ) )?.hasStaleField ).toBe( isReported );
	} );

	it( 'reports a field the screen lacks, such as an item the agent just added', () => {
		expect(
			refreshFields( screenHtml( FIELDS( AFTER ), '<input name="added" value="1">' ) )
		).toMatchObject( { refreshedCount: 4, hasStaleField: true } );
	} );

	it( 'leaves alone a dropdown that the server renders empty and a script fills', () => {
		const dropdown = ( option: string ) =>
			screenHtml( `<select name="menu-item-order">${ option }</select>` );
		document.body.innerHTML = dropdown(
			'<option value="1">1</option><option value="2">2</option>'
		);
		field( '[name=menu-item-order]' ).value = '2';

		expect( refreshFields( dropdown( '' ) ) ).toMatchObject( {
			refreshedCount: 0,
			conflict: null,
		} );
		expect( field( '[name=menu-item-order]' ).value ).toBe( '2' );
	} );

	it.each( [
		[ 'has another number of them', [ 'New', 'One', 'Two' ] ],
		[ 'orders them differently', [ 'Two', 'One' ] ],
	] )( 'leaves rows alone when the fresh screen %s', ( _case, freshTitles ) => {
		const rows = ( titles: string[] ) =>
			screenHtml(
				titles.map( ( title ) => `<input name="title[]" value="${ title }">` ).join( '' )
			);
		document.body.innerHTML = rows( [ 'One', 'Two' ] );

		expect( refreshFields( rows( freshTitles ) ) ).toMatchObject( {
			refreshedCount: 0,
			hasStaleField: true,
		} );
		expect( field( '[name="title[]"]' ).value ).toBe( 'One' );
	} );

	it( 'keeps the user’s choices in a list whose values hold commas', () => {
		const list = ( selected: string ) =>
			screenHtml(
				`<select multiple name="f">${ [ 'a,b', 'a', 'b', 'c' ]
					.map(
						( value ) => `<option ${ value === selected ? 'selected' : '' }>${ value }</option>`
					)
					.join( '' ) }</select>`
			);
		document.body.innerHTML = list( 'a,b' );
		const options = Array.from( field< HTMLSelectElement >( '[name=f]' ).options );
		options.forEach( ( option ) => ( option.selected = [ 'a', 'b' ].includes( option.value ) ) );

		expect( refreshFields( list( 'c' ) )?.hasNewConflict ).toBe( true );
		expect( options.map( ( option ) => option.selected ) ).toEqual( [ false, true, true, false ] );
	} );

	it( 'keeps a dropdown’s choice when the screen’s script rebuilds its options', () => {
		const address = ( country: string, state: string ) =>
			screenHtml(
				`<input name="country" value="${ country }"><select name="state"><option>AB</option><option>MB</option><option selected>${ state }</option></select>`
			);
		document.body.innerHTML = address( 'US', 'NY' );
		field( '[name=country]' ).addEventListener( 'change', () => {
			document.querySelector( 'select' )!.innerHTML =
				'<option>AB</option><option>BC</option><option>MB</option><option>ON</option>';
		} );

		refreshFields( address( 'CA', 'ON' ) );

		expect( field( '[name=state]' ).value ).toBe( 'ON' );
	} );

	it( 'refreshes an untouched field whose value the browser tidied', () => {
		const color = ( value: string ) =>
			screenHtml( `<input type="color" name="accent" value="${ value }">` );
		document.body.innerHTML = color( '#FFAABB' );

		expect( refreshFields( color( '#000000' ) )?.conflict ).toBeNull();
		expect( field( '[name=accent]' ).value ).toBe( '#000000' );
	} );

	it( 'keeps the user’s edit when the screen’s script answers a refreshed field by setting it', () => {
		field( '[name=blogname]' ).value = 'Mine';
		field( '[name=default_role]' ).addEventListener(
			'change',
			() => ( field( '[name=blogname]' ).value = 'Set by the script' )
		);

		refreshFields( screenHtml( FIELDS( { ...AFTER, title: BEFORE.title } ) ) );

		expect( field( '[name=default_role]' ).value ).toBe( 'editor' );
		expect( field( '[name=blogname]' ).value ).toBe( 'Mine' );
	} );

	it( 'keeps a field the user edited, and counts it when its saved value changed too', () => {
		field( '[name=blogname]' ).value = 'Mine';

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ) ).toMatchObject( {
			refreshedCount: 3,
			hasNewConflict: true,
		} );
		expect( field( '[name=blogname]' ).value ).toBe( 'Mine' );
	} );

	it( 'counts a conflict once, until the saved value changes again, such as back', () => {
		field( '[name=blogname]' ).value = 'Mine';
		refreshFields( screenHtml( FIELDS( AFTER ) ) );

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ) ).toMatchObject( {
			hasNewConflict: false,
			conflict: expect.anything(),
		} );
		expect(
			refreshFields( screenHtml( FIELDS( { ...AFTER, title: BEFORE.title } ) ) )?.hasNewConflict
		).toBe( true );
		expect( field( '[name=blogname]' ).value ).toBe( 'Mine' );
	} );

	it( 'has no conflict when the user typed the value that was saved', () => {
		field( '[name=blogname]' ).value = AFTER.title;

		expect( refreshFields( screenHtml( FIELDS( AFTER ) ) ) ).toMatchObject( {
			hasNewConflict: false,
			conflict: null,
		} );
	} );

	it( 'refreshes an untouched dropdown that marks no option as selected', () => {
		const dropdown = ( selected: string ) =>
			screenHtml(
				`<select name="layout"><option value="a">A</option><option value="b" ${ selected }>B</option></select>`
			);
		document.body.innerHTML = dropdown( '' );

		expect( refreshFields( dropdown( 'selected' ) ) ).toMatchObject( {
			refreshedCount: 1,
			conflict: null,
		} );
		expect( field< HTMLSelectElement >( '[name=layout]' ).value ).toBe( 'b' );
	} );

	it( 'shows a saved option that is new to a dropdown and not marked as selected', () => {
		document.body.innerHTML = screenHtml(
			'<select name="layout"><option value="b" selected>B</option></select>'
		);

		refreshFields(
			screenHtml(
				'<select name="layout"><option value="a">A</option><option value="b">B</option></select>'
			)
		);

		expect( field< HTMLSelectElement >( '[name=layout]' ).value ).toBe( 'a' );
	} );

	it( 'treats a refreshed field as unedited from then on', () => {
		refreshFields( screenHtml( FIELDS( AFTER ) ) );

		expect( refreshFields( screenHtml( FIELDS( BEFORE ) ) ) ).toMatchObject( {
			refreshedCount: 4,
			conflict: null,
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
			FIELDS( { ...BEFORE, title: '<img src=x onerror=alert(1)>' } ),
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
		).toBeNull();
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

	it.each( [
		[ 'options-general.php', '<html>' ],
		[ 'comment.php?action=editcomment&c=5', undefined ],
		[ 'edit.php?s=tee&action=-1', undefined ],
	] )(
		'fetches the screen the user has open, with its HTML only without an action: `%s`',
		async ( page, html ) => {
			visit( `/wp-admin/${ page }` );
			fetch.mockResolvedValue( new Response( '<html>' ) );

			await expect( fetchCurrentScreen() ).resolves.toEqual( {
				status: 'available',
				html,
			} );
			expect( fetch ).toHaveBeenCalledWith(
				window.location.href,
				expect.objectContaining( { credentials: 'same-origin' } )
			);
		}
	);

	it.each( [
		'admin.php?action=delete&id=5',
		'admin.php?page=tool&_wpnonce=abc',
		'admin.php?page=tool&run=1&_tool_nonce=abc',
		'post-new.php?post_type=product',
	] )( 'does not fetch a URL that may act on load: `%s`', async ( page ) => {
		visit( `/wp-admin/${ page }` );

		await expect( fetchCurrentScreen() ).resolves.toEqual( { status: 'unknown' } );
		expect( fetch ).not.toHaveBeenCalled();
	} );

	it.each( [
		[ 'gone', 'of a plugin that is off', { status: 403 } ],
		[ 'gone', 'of a post type that is off', { status: 400 } ],
		[ 'gone', 'of a deleted item', { status: 500 } ],
		[ 'unknown', 'of a server in trouble', { status: 502 } ],
		[
			'available',
			'that redirects, such as a list whose last page is gone',
			{ status: 200, redirected: true, url: 'https://example.com/wp-admin/edit.php?paged=1' },
		],
		[
			'unknown',
			'that redirects to the login form',
			{ status: 200, redirected: true, url: 'https://example.com/wp-login.php?reauth=1' },
		],
	] )( 'finds %s a screen %s', async ( status, _case, response ) => {
		fetch.mockResolvedValue( { ok: response.status === 200, ...response } );

		await expect( fetchCurrentScreen() ).resolves.toEqual( { status } );
	} );

	it( 'finds unknown a screen whose request fails', async () => {
		fetch.mockRejectedValue( new Error( 'offline' ) );
		const logged = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		onTestFinished( () => logged.mockRestore() );

		await expect( fetchCurrentScreen() ).resolves.toEqual( { status: 'unknown' } );
		expect( logged ).toHaveBeenCalledOnce();
	} );
} );
