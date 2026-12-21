/**
 * Announces the changes the agent saved from the backend, so a page that shows
 * them can catch up.
 *
 * wpcom puts a card under the reply that ends a turn in which a server tool
 * wrote to the site (`queue_saved_changes_card()` in its
 * `class.wp-orchestrator-agent.php`). The card is an interactive UI surface, so
 * the chat renders it like any other; its surface ID is what tells it apart.
 * Only wpcom knows a tool call wrote: one tool ID covers a facade's reads and
 * its writes, so the stream's tool results can't say.
 */
import { broadcastSiteChanged } from './agent-activity-events';
import type { TaskUpdate } from '@automattic/agenttic-client';

/** Starts the card's surface ID. wpcom's `SAVED_CHANGES_SURFACE_PREFIX` is the same string. */
export const SITE_CHANGES_SURFACE_PREFIX = 'site-changes-';

const A2UI_MIME_TYPE = 'application/a2ui+json';
const SEEN_STORAGE_KEY = 'agents-manager-site-changes-seen';
const MAX_SEEN_SURFACES = 20;

type StreamedMessage = NonNullable< TaskUpdate[ 'agentMessage' ] >;

function isRecord( value: unknown ): value is Record< string, unknown > {
	return typeof value === 'object' && value !== null;
}

/**
 * The cards already announced. Kept for the tab, not the page: a reload is what
 * the announcement leads to, and a stream that replayed the same reply after it
 * must not lead to another.
 */
function readSeenSurfaceIds(): string[] {
	try {
		const stored: unknown = JSON.parse( window.sessionStorage.getItem( SEEN_STORAGE_KEY ) ?? '[]' );
		return Array.isArray( stored ) ? stored.filter( ( id ) => typeof id === 'string' ) : [];
	} catch {
		// Storage is blocked or holds something else: announce, as nothing was seen.
		return [];
	}
}

function rememberSurfaceId( surfaceId: string, seen: string[] ): void {
	try {
		window.sessionStorage.setItem(
			SEEN_STORAGE_KEY,
			JSON.stringify( [ ...seen, surfaceId ].slice( -MAX_SEEN_SURFACES ) )
		);
	} catch {
		// Without storage the in-memory set below still covers this page load.
	}
}

/** The cards announced since this page loaded, for when storage is unavailable. */
const announcedSurfaceIds = new Set< string >();

/** The saved-changes cards a streamed agent message carries, by surface ID. */
function getSiteChangesSurfaceIds( message: StreamedMessage | undefined ): string[] {
	if ( message?.role !== 'agent' || ! Array.isArray( message.parts ) ) {
		return [];
	}

	return message.parts.flatMap( ( part: unknown ): string[] => {
		if (
			! isRecord( part ) ||
			part.type !== 'data' ||
			! isRecord( part.metadata ) ||
			part.metadata.mimeType !== A2UI_MIME_TYPE ||
			! Array.isArray( part.data )
		) {
			return [];
		}

		return part.data.flatMap( ( operation: unknown ): string[] => {
			const surface = isRecord( operation ) ? operation.createSurface : undefined;
			const surfaceId = isRecord( surface ) ? surface.surfaceId : undefined;

			return typeof surfaceId === 'string' && surfaceId.startsWith( SITE_CHANGES_SURFACE_PREFIX )
				? [ surfaceId ]
				: [];
		} );
	} );
}

/**
 * Announce the saved-changes cards in a streamed update, each once.
 * @param update The task update, as `onTaskUpdate` receives it.
 */
export function broadcastTaskUpdateSiteChanges( update: TaskUpdate ): void {
	for ( const message of [ update.status?.message, update.agentMessage ] ) {
		for ( const surfaceId of getSiteChangesSurfaceIds( message ) ) {
			const seen = readSeenSurfaceIds();

			if ( announcedSurfaceIds.has( surfaceId ) || seen.includes( surfaceId ) ) {
				continue;
			}

			announcedSurfaceIds.add( surfaceId );
			rememberSurfaceId( surfaceId, seen );
			broadcastSiteChanged( { surfaceId } );
		}
	}
}
