/**
 * Brings the fields of a wp-admin screen up to date without reloading it, for a screen that holds
 * unsaved edits: left stale, its form would send the old values back on Save and undo what the
 * agent just saved.
 *
 * The screen is fetched again and each field the user hasn't touched takes its fresh value, by
 * field name, so it works on any server-rendered form without knowing what the fields mean. Fields
 * the user edited are left alone. Nothing of the fetched page is inserted into this one: it is
 * parsed inert and only field values are read from it.
 */

/** The screen's own content: the chat and the admin bar sit outside it. */
export const SCREEN_SELECTOR = '#wpbody-content';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// Not the user's settings: buttons, uploads, secrets, and hidden state such as nonces.
const SKIPPED_INPUT_TYPES = new Set( [
	'hidden',
	'password',
	'file',
	'submit',
	'button',
	'reset',
	'image',
] );

// A list's Quick Edit form: a template that no saved change shows in, and whose time fields hold the
// current time, so they'd look changed.
const QUICK_EDIT_SELECTOR = '.inline-edit-row';

// The saved value each conflict was last counted for, so a later, unrelated change doesn't count it
// again. Kept until the field is refreshed or the page goes.
const conflictValues = new WeakMap< Field, string >();

export interface RefreshedFields {
	/** Fields that took a fresh value. */
	refreshed: number;
	/**
	 * Fields the user edited whose saved value also changed since the last refresh: theirs is kept,
	 * and Save replaces the change.
	 */
	conflicts: number;
	/** Whether Save would still replace a change, counted now or by an earlier refresh. */
	hasConflict: boolean;
}

/**
 * The current screen's HTML, or `null` when fetching it isn't safe or didn't give this screen back.
 * A URL that carries an action may do something on load, which a silent fetch must not repeat.
 */
export async function fetchCurrentScreen(): Promise< string | null > {
	const url = new URL( window.location.href );

	if ( url.searchParams.has( 'action' ) || url.searchParams.has( '_wpnonce' ) ) {
		return null;
	}

	try {
		const response = await window.fetch( url.href, { credentials: 'same-origin' } );

		// A redirect means another screen, such as the login form.
		if ( ! response.ok || new URL( response.url || url.href ).pathname !== url.pathname ) {
			return null;
		}

		return await response.text();
	} catch {
		return null;
	}
}

function isChoice( field: Field ): field is HTMLInputElement {
	return (
		field instanceof HTMLInputElement && ( field.type === 'checkbox' || field.type === 'radio' )
	);
}

/** The screen's settings fields by name, with a count where a name repeats, such as `tags[]`. */
function getFields( screen: Element ): Map< string, Field > {
	const fields = new Map< string, Field >();
	const seen = new Map< string, number >();

	screen
		.querySelectorAll< Field >( 'input[name], select[name], textarea[name]' )
		.forEach( ( field ) => {
			if (
				( field instanceof HTMLInputElement && SKIPPED_INPUT_TYPES.has( field.type ) ) ||
				field.closest( QUICK_EDIT_SELECTOR )
			) {
				return;
			}

			// A choice is one of several fields with its name, told apart by its value.
			const name = isChoice( field ) ? `${ field.name }=${ field.value }` : field.name;
			const count = seen.get( name ) ?? 0;

			seen.set( name, count + 1 );
			fields.set( `${ name }#${ count }`, field );
		} );

	return fields;
}

/** What a field holds, and what it held when the screen loaded. */
function readField( field: Field ): { current: string; initial: string } {
	if ( isChoice( field ) ) {
		return { current: String( field.checked ), initial: String( field.defaultChecked ) };
	}

	if ( field instanceof HTMLSelectElement ) {
		const options = Array.from( field.options );
		// With no option marked, a dropdown shows its first enabled one.
		const initialOption =
			field.type === 'select-one' && ! options.some( ( option ) => option.defaultSelected )
				? options.find( ( option ) => ! option.disabled )
				: undefined;

		return {
			current: options.map( ( option ) => option.selected ).join(),
			initial: options
				.map( ( option ) => option === initialOption || option.defaultSelected )
				.join(),
		};
	}

	return { current: field.value, initial: field.defaultValue };
}

/** Gives a field the fresh field's value, as both what it holds and what it loaded with. */
function writeField( field: Field, fresh: Field ): void {
	if ( isChoice( field ) ) {
		field.checked = field.defaultChecked = ( fresh as HTMLInputElement ).defaultChecked;
	} else if ( field instanceof HTMLSelectElement ) {
		const freshOptions = Array.from( ( fresh as HTMLSelectElement ).options );

		Array.from( field.options ).forEach( ( option ) => {
			const freshOption = freshOptions.find( ( candidate ) => candidate.value === option.value );

			option.selected = option.defaultSelected = freshOption?.defaultSelected ?? false;
		} );
	} else {
		field.value = field.defaultValue = ( fresh as HTMLInputElement ).defaultValue;
	}

	// For the screen's own scripts that mirror a field, such as a color picker's swatch.
	field.dispatchEvent( new Event( 'change', { bubbles: true } ) );
}

/**
 * Copy the fresh values of `html`, the screen fetched again, into this screen's untouched fields.
 * @param html The screen's HTML as the server now renders it.
 * @returns How many fields were refreshed, and how many of the user's edits now stand over a change.
 */
export function refreshFields( html: string ): RefreshedFields {
	const result: RefreshedFields = { refreshed: 0, conflicts: 0, hasConflict: false };
	const screen = document.querySelector( SCREEN_SELECTOR );
	const freshScreen = new DOMParser()
		.parseFromString( html, 'text/html' )
		.querySelector( SCREEN_SELECTOR );

	if ( ! screen || ! freshScreen ) {
		return result;
	}

	const freshFields = getFields( freshScreen );
	// Read every field before writing any: checking one radio unchecks the rest of its group, which
	// would then look edited.
	const writes: Array< () => void > = [];

	getFields( screen ).forEach( ( field, key ) => {
		const fresh = freshFields.get( key );

		if ( ! fresh || fresh.tagName !== field.tagName ) {
			return;
		}

		const { current, initial } = readField( field );
		const saved = readField( fresh ).initial;

		// A field with the cursor in it is being edited, even before its first keystroke.
		if ( current !== saved && ( current !== initial || field === document.activeElement ) ) {
			if ( saved !== ( conflictValues.get( field ) ?? initial ) ) {
				conflictValues.set( field, saved );
				result.conflicts++;
			}

			result.hasConflict ||= conflictValues.has( field );

			return;
		}

		conflictValues.delete( field );

		if ( saved === initial ) {
			return;
		}

		writes.push( () => writeField( field, fresh ) );
		result.refreshed++;
	} );

	writes.forEach( ( write ) => write() );

	return result;
}
