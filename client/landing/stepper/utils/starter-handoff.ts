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

export function readStarterDetails( starter: string ): StarterDetails {
	try {
		const stored = JSON.parse(
			window.sessionStorage.getItem( STARTER_HANDOFF_STORAGE_KEY ) ?? 'null'
		);
		return normalizeStarterDetails( stored?.starter === starter ? stored : null );
	} catch {
		return normalizeStarterDetails( null );
	}
}

export function clearStarterDetails(): void {
	try {
		window.sessionStorage.removeItem( STARTER_HANDOFF_STORAGE_KEY );
	} catch {
		// Ignore storage failures in restricted browsing contexts.
	}
}
