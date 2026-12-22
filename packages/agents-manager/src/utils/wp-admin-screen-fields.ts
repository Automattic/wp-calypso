/**
 * Brings a wp-admin form with unsaved edits up to date in place: left stale, Save would send the old
 * values back and undo what the agent saved. The screen is fetched again and matched by field name,
 * so it works on any server-rendered form. Only values and option names are taken from it, never
 * markup.
 */

/** The screen's own content: the chat and the admin bar sit outside it. */
export const SCREEN_SELECTOR = '#wpbody-content';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** One setting on the screen: a control, or a radio group's. */
type Field = Control[];

// Not the user's settings: buttons, uploads and secrets.
const SKIPPED_INPUT_TYPES = new Set( [ 'button', 'file', 'image', 'password', 'reset', 'submit' ] );

// The actions that change nothing on load: opening an item's form, and a list's unset bulk action.
const SAFE_ACTIONS = new Set( [ 'edit', 'editcomment', '-1' ] );

const FETCH_TIMEOUT_MS = 10_000;

// What `wp_die()` answers for a screen WordPress can't show, such as a deleted item's.
const GONE_STATUS_CODES = new Set( [ 400, 403, 404, 409, 500 ] );

// Hidden state that changes by itself.
const SKIPPED_HIDDEN_NAME = /nonce|referer/i;

/** Screen Options: inside the screen, but its fields save themselves. */
export const SCREEN_OPTIONS_SELECTOR = '#screen-meta';

// A list's Quick Edit form is a template that no saved change shows in, and whose time fields hold
// the current time, so they'd look changed.
const SKIPPED_AREAS_SELECTOR = `${ SCREEN_OPTIONS_SELECTOR }, .inline-edit-row`;

// The fields whose edit would replace a saved change, by their first control. A later change that
// leaves them alone doesn't count them again. An entry lasts until its field takes the saved value or
// the page goes.
const conflictingControls = new WeakSet< Control >();

/** The fields where the user's edit stands over a saved change. */
export interface FieldConflict {
	/** What the screen calls the fields, when it has one name for them. */
	label?: string;
	/**
	 * Give the fields their saved values.
	 * @returns Puts the user's edits back, except in a field they edited again since.
	 */
	applySaved: () => () => void;
	/** Whether any of the fields holds its saved value. */
	hasSavedValue: () => boolean;
}

export interface RefreshedFields {
	/** How many fields took a fresh value. */
	refreshedCount: number;
	/** Whether a field is out of date in a way only a reload fixes: missing, changed or hidden. */
	hasStaleField: boolean;
	/** Whether a field the user edited has a newer saved value since the last refresh. */
	hasNewConflict: boolean;
	/** Every edit that Save would still replace a change with, or `null` without any. */
	conflict: FieldConflict | null;
}

/** The open screen, as the server has it now. */
export interface FetchedScreen {
	/**
	 * `gone` answers with an error page, as after deleting the item it edits, and `unknown` couldn't be
	 * reached or wasn't safe to fetch.
	 */
	status: 'available' | 'gone' | 'unknown';
	/** Its HTML. Unset when its fields aren't safe to refresh from it. */
	html?: string;
}

/**
 * Whether the open screen can be loaded again. Its URL may do something on load, as `post-new.php`
 * creates a draft: only the user should repeat that.
 */
export function isCurrentScreenRepeatable(): boolean {
	const url = new URL( window.location.href );
	const action = url.searchParams.get( 'action' );

	return (
		( action === null || SAFE_ACTIONS.has( action ) ) &&
		! Array.from( url.searchParams.keys() ).some( ( name ) => /nonce/i.test( name ) ) &&
		! url.pathname.endsWith( '/post-new.php' )
	);
}

/** Fetches the open screen again, unless only the user should repeat it. */
export async function fetchCurrentScreen(): Promise< FetchedScreen > {
	if ( ! isCurrentScreenRepeatable() ) {
		return { status: 'unknown' };
	}

	const url = new URL( window.location.href );
	const action = url.searchParams.get( 'action' );

	try {
		const response = await window.fetch( url.href, {
			credentials: 'same-origin',
			signal: AbortSignal.timeout?.( FETCH_TIMEOUT_MS ),
		} );

		// The login form, once the session has expired: a reload would take the chat away too.
		if ( response.redirected && ! new URL( response.url ).pathname.includes( '/wp-admin/' ) ) {
			return { status: 'unknown' };
		}

		if ( response.ok ) {
			// A redirect gives another screen, such as a list's new last page. An item's edit form keeps
			// more than its fields hold, such as a visual editor's text.
			const canRefresh = ! response.redirected && ! action;

			return { status: 'available', html: canRefresh ? await response.text() : undefined };
		}

		return { status: GONE_STATUS_CODES.has( response.status ) ? 'gone' : 'unknown' };
	} catch ( error ) {
		// eslint-disable-next-line no-console
		console.error( '[AgentsManager] Failed to fetch the wp-admin screen again:', error );
		return { status: 'unknown' };
	}
}

/** Whether the control is on or off, rather than holding a value. */
export function isChoice( control: Control ): control is HTMLInputElement {
	return (
		control instanceof HTMLInputElement &&
		( control.type === 'checkbox' || control.type === 'radio' )
	);
}

/** Whether the user can't see what the field holds. A visual editor covers its field with its own copy. */
function isHidden( [ control ]: Field ): boolean {
	return control.type === 'hidden' || control.closest( '.wp-editor-wrap' ) !== null;
}

/**
 * The screen's fields by name. Fields that share a name, such as a row's `title[]`, also go by their
 * place and number, so that they only match a screen with as many rows.
 */
function getFields( root: Document ): Map< string, Field > {
	const controlsByName = new Map< string, Control[] >();

	root
		.querySelector( SCREEN_SELECTOR )
		?.querySelectorAll< Control >( 'input[name], select[name], textarea[name]' )
		.forEach( ( control ) => {
			if (
				( control instanceof HTMLInputElement && SKIPPED_INPUT_TYPES.has( control.type ) ) ||
				( control instanceof HTMLSelectElement && control.options.length === 0 ) ||
				( control.type === 'hidden' && SKIPPED_HIDDEN_NAME.test( control.name ) ) ||
				control.closest( SKIPPED_AREAS_SELECTOR )
			) {
				return;
			}

			// Checkboxes that share a name are told apart by their value.
			const name =
				control.type === 'checkbox' ? `${ control.name }=${ control.value }` : control.name;
			const key = `${ control.type }:${ name }`;
			const controls = controlsByName.get( key );

			if ( controls ) {
				controls.push( control );
			} else {
				controlsByName.set( key, [ control ] );
			}
		} );

	const fields = new Map< string, Field >();

	controlsByName.forEach( ( controls, key ) => {
		if ( controls[ 0 ].type === 'radio' ) {
			fields.set( `${ key }#1/1`, controls );
			return;
		}

		controls.forEach( ( control, index ) => {
			fields.set( `${ key }#${ index + 1 }/${ controls.length }`, [ control ] );
		} );
	} );

	return fields;
}

/** Whether the field shares its name with others, by its key from `getFields()`. */
function isRepeated( key: string ): boolean {
	return ! key.endsWith( '#1/1' );
}

/** The options a dropdown is saved with. With none marked, it shows its first enabled one. */
function getSavedOptions( select: HTMLSelectElement ): HTMLOptionElement[] {
	const options = Array.from( select.options );
	const markedOptions = options.filter( ( option ) => option.defaultSelected );

	return markedOptions.length > 0 || select.multiple
		? markedOptions
		: options.filter( ( option ) => ! option.disabled ).slice( 0, 1 );
}

/** What a control holds, and what it was last known to be saved as, which is its default. */
function readControl( control: Control ): { current: string; saved: string } {
	if ( isChoice( control ) ) {
		return { current: String( control.checked ), saved: String( control.defaultChecked ) };
	}

	if ( control instanceof HTMLSelectElement ) {
		const getValues = ( options: Iterable< HTMLOptionElement > ) =>
			JSON.stringify( Array.from( options, ( { value } ) => value ) );

		return {
			current: getValues( control.selectedOptions ),
			saved: getValues( getSavedOptions( control ) ),
		};
	}

	// Read through a copy, as the browser tidies a value a field holds, such as a color's case.
	const savedControl = control.cloneNode() as typeof control;
	savedControl.value = control.defaultValue;

	return { current: control.value, saved: savedControl.value };
}

function readField( field: Field ): { current: string; saved: string } {
	const controls = field.map( readControl );

	return {
		current: controls.map( ( { current } ) => current ).join(),
		saved: controls.map( ( { saved } ) => saved ).join(),
	};
}

function hasSavedValue( field: Field ): boolean {
	const { current, saved } = readField( field );

	return current === saved;
}

/** What the screen's fields hold, to tell whether any changed. */
export function readScreenValues(): string {
	return JSON.stringify(
		Array.from( getFields( document ), ( [ key, field ] ) => [ key, readField( field ).current ] )
	);
}

/** Remembers what a field holds. Returns what puts it back. */
function captureField( field: Field ): () => void {
	const restores = field.map( ( control ) => {
		if ( isChoice( control ) ) {
			const { checked } = control;

			return () => ( control.checked = checked );
		}

		if ( control instanceof HTMLSelectElement ) {
			// By value, as a script can rebuild the options, such as a country's states.
			const selectedValues = Array.from( control.selectedOptions, ( option ) => option.value );

			return () =>
				Array.from( control.options ).forEach(
					( option ) => ( option.selected = selectedValues.includes( option.value ) )
				);
		}

		const { value } = control;

		return () => {
			// Setting a value, even the same one, would move the cursor of a user who is typing.
			if ( control.value !== value ) {
				control.value = value;
			}
		};
	} );

	return () => restores.forEach( ( restore ) => restore() );
}

/** Makes the fresh field's saved value this one's default, which can also change what it holds. */
function updateSavedValue( field: Field, fresh: Field ): void {
	field.forEach( ( control, index ) => {
		const freshControl = fresh[ index ];

		if ( isChoice( control ) ) {
			control.defaultChecked = ( freshControl as HTMLInputElement ).defaultChecked;
		} else if ( control instanceof HTMLSelectElement ) {
			const savedOptions = getSavedOptions( freshControl as HTMLSelectElement );
			const hasOption = ( options: Iterable< HTMLOptionElement >, value: string ) =>
				Array.from( options ).some( ( option ) => option.value === value );

			// The change can select something created after this screen loaded, such as a new page.
			savedOptions
				.filter( ( { value } ) => ! hasOption( control.options, value ) )
				.forEach( ( { text, value } ) => control.add( new Option( text, value ) ) );

			Array.from( control.options ).forEach( ( option ) => {
				option.defaultSelected = hasOption( savedOptions, option.value );
			} );
		} else {
			control.defaultValue = ( freshControl as HTMLInputElement ).defaultValue;
		}
	} );
}

/** Makes a field hold its saved value. */
function showSavedValue( field: Field ): void {
	field.forEach( ( control ) => {
		if ( isChoice( control ) ) {
			control.checked = control.defaultChecked;
		} else if ( control instanceof HTMLSelectElement ) {
			Array.from( control.options ).forEach(
				( option ) => ( option.selected = option.defaultSelected )
			);
		} else {
			control.value = control.defaultValue;
		}
	} );
}

/**
 * Tells the screen's own scripts about new values, such as a color picker that mirrors one. What they
 * set in the other fields in answer is undone, as it could replace the user's edits.
 */
function announceChanges( changed: Field[] ): void {
	const restores = Array.from( getFields( document ).values() )
		.filter( ( field ) => ! isHidden( field ) )
		.map( captureField );

	changed.forEach( ( field ) => {
		const checkedOption = field.find( ( control ) => isChoice( control ) && control.checked );

		( checkedOption ?? field[ 0 ] ).dispatchEvent( new Event( 'change', { bubbles: true } ) );
	} );

	restores.forEach( ( restore ) => restore() );
}

/** What the screen calls the fields: a control's label, or the legend around several controls. */
function getLabel( fields: Field[] ): string | undefined {
	const controls = fields.flat();
	const fieldset = controls[ 0 ].closest( 'fieldset' );
	const legend = controls.every( ( control ) => fieldset?.contains( control ) )
		? fieldset?.querySelector( 'legend' )
		: undefined;
	const element = controls.length === 1 ? controls[ 0 ].labels?.[ 0 ] : legend;
	const label = element?.cloneNode( true ) as Element | undefined;

	// A label can wrap its control, whose options aren't part of the name.
	label?.querySelectorAll( 'select, textarea' ).forEach( ( wrapped ) => wrapped.remove() );

	return (
		label?.textContent
			?.replace( /\s+/g, ' ' )
			.trim()
			.replace( /[:：]$/, '' ) || undefined
	);
}

function createConflict( fields: Field[] ): FieldConflict {
	return {
		label: getLabel( fields ),
		applySaved: () => {
			const edits = fields.map( ( field ) => ( { field, restore: captureField( field ) } ) );

			fields.forEach( ( field ) => {
				conflictingControls.delete( field[ 0 ] );
				showSavedValue( field );
			} );

			announceChanges( fields );

			return () => {
				const restorable = edits.filter( ( { field } ) => hasSavedValue( field ) );

				restorable.forEach( ( { restore } ) => restore() );
				fields.forEach( ( field ) => conflictingControls.add( field[ 0 ] ) );
				announceChanges( restorable.map( ( { field } ) => field ) );
			};
		},
		hasSavedValue: () => fields.some( hasSavedValue ),
	};
}

/** Whether both are the same field: a radio group has to offer the same choices. */
function isSameField( field: Field, fresh: Field ): boolean {
	return (
		field.length === fresh.length &&
		field.every(
			( control, index ) => ! isChoice( control ) || control.value === fresh[ index ].value
		)
	);
}

/**
 * Copies the values of `html`, the screen fetched again, into the fields the user hasn't edited.
 * Returns `null` when `html` isn't this screen.
 */
export function refreshFields( html: string ): RefreshedFields | null {
	const freshDocument = new DOMParser().parseFromString( html, 'text/html' );

	if ( ! freshDocument.querySelector( SCREEN_SELECTOR ) ) {
		return null;
	}

	const screenFields = getFields( document );
	const freshFields = getFields( freshDocument );
	const conflicts: Field[] = [];
	const refreshed: Field[] = [];
	let hasNewConflict = false;
	let hasStaleField = false;

	// A field that only this screen has isn't stale: a screen's scripts add their own.
	freshFields.forEach( ( fresh, key ) => {
		const field = screenFields.get( key );

		if ( ! field || ! isSameField( field, fresh ) ) {
			hasStaleField = true;
			return;
		}

		const { current, saved } = readField( field );
		const freshSaved = readField( fresh ).saved;

		if ( isHidden( field ) ) {
			hasStaleField ||= current !== freshSaved;
			return;
		}

		const isNewlySaved = freshSaved !== saved;

		// The rows can have moved, and a value in the wrong row would save to the wrong item.
		if ( isNewlySaved && isRepeated( key ) ) {
			hasStaleField = true;
			return;
		}

		const isEdited = current !== saved && current !== freshSaved;

		if ( isNewlySaved ) {
			const restore = captureField( field );

			updateSavedValue( field, fresh );
			restore();
		}

		if ( ! isEdited ) {
			conflictingControls.delete( field[ 0 ] );

			if ( isNewlySaved ) {
				refreshed.push( field );
			}

			return;
		}

		if ( isNewlySaved ) {
			conflictingControls.add( field[ 0 ] );
			hasNewConflict = true;
		}

		if ( conflictingControls.has( field[ 0 ] ) ) {
			conflicts.push( field );
		}
	} );

	refreshed.forEach( showSavedValue );
	announceChanges( refreshed );

	return {
		refreshedCount: refreshed.length,
		hasStaleField,
		hasNewConflict,
		conflict: conflicts.length > 0 ? createConflict( conflicts ) : null,
	};
}
