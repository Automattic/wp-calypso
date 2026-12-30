export const STARTER_HANDOFF_STORAGE_KEY = 'wpcom_site_spec_starter_handoff';

export interface StarterAnswer {
	title: string;
	answer: string;
}

export interface StarterDetails {
	answers: StarterAnswer[];
	prompt: string;
}

function toText( value: unknown ): string {
	return typeof value === 'string' ? value.replace( /\r\n?/g, '\n' ).trim() : '';
}

/**
 * The starter decides what it asks, so any title is accepted. Only unusable entries are dropped.
 */
export function normalizeStarterDetails( input: unknown ): StarterDetails {
	const { answers, prompt } = ( input ?? {} ) as { answers?: unknown; prompt?: unknown };

	// A form body with many or sparse indexes is parsed into an object instead of an array.
	const entries = answers && typeof answers === 'object' ? Object.values( answers ) : [];

	return {
		answers: entries
			.map( ( entry ) => ( {
				title: toText( entry?.title ),
				answer: toText( entry?.answer ),
			} ) )
			.filter( ( { title, answer } ) => title && answer ),
		prompt: toText( prompt ),
	};
}

export interface StarterHandoff extends StarterDetails {
	starter: string;
	/** Set once a build was asked for, so that a reload doesn't ask for another site. */
	isStarted: boolean;
	/** The site that the starter is being copied to. */
	siteId: number | null;
	/** Whether the copy is a preview held for a visitor without an account. */
	isAnonymous?: boolean;
}

/**
 * Null when the visitor didn't come from the starter's form.
 */
export function readStarterHandoff( starter: string ): StarterHandoff | null {
	try {
		const stored = JSON.parse(
			window.sessionStorage.getItem( STARTER_HANDOFF_STORAGE_KEY ) ?? 'null'
		);
		if ( stored?.starter !== starter ) {
			return null;
		}
		return {
			starter,
			...normalizeStarterDetails( stored ),
			isStarted: stored.isStarted === true,
			siteId: Number.isSafeInteger( stored.siteId ) ? stored.siteId : null,
			isAnonymous: stored.isAnonymous === true,
		};
	} catch {
		return null;
	}
}

export function readStarterDetails( starter: string ): StarterDetails {
	return normalizeStarterDetails( readStarterHandoff( starter ) );
}

export function saveStarterHandoff( handoff: StarterHandoff ): void {
	try {
		window.sessionStorage.setItem( STARTER_HANDOFF_STORAGE_KEY, JSON.stringify( handoff ) );
	} catch {
		// Ignore storage failures in restricted browsing contexts.
	}
}

export function clearStarterDetails(): void {
	try {
		window.sessionStorage.removeItem( STARTER_HANDOFF_STORAGE_KEY );
	} catch {
		// Ignore storage failures in restricted browsing contexts.
	}
}
