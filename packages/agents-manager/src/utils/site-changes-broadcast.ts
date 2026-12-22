/**
 * Announces the changes the agent saved from the backend, so a page that shows
 * them can catch up.
 *
 * wpcom puts a card under the reply that ends a turn in which a server tool
 * wrote to the site (`take_saved_changes_card()` in its
 * `class.wp-orchestrator-agent.php`). The card is an interactive UI surface, so
 * the chat renders it like any other; its surface ID is what tells it apart.
 * Only wpcom knows a tool call wrote: one tool ID covers a facade's reads and
 * its writes, so the stream's tool results can't say.
 */
import { broadcastSiteChanged } from './agent-activity-events';
import { isRecord } from './is-record';
import type { TaskUpdate } from '@automattic/agenttic-client';

/** Starts the card's surface ID. wpcom's `SAVED_CHANGES_SURFACE_PREFIX` is the same string. */
const SITE_CHANGES_SURFACE_PREFIX = 'site-changes-';

const A2UI_MIME_TYPE = 'application/a2ui+json';

/** Whether a surface is the card that lists what the agent saved. */
export function isSiteChangesSurface( surfaceId: string ): boolean {
	return surfaceId.startsWith( SITE_CHANGES_SURFACE_PREFIX );
}

type StreamedMessage = NonNullable< TaskUpdate[ 'agentMessage' ] >;

/** The cards announced since this page loaded, as a stream repeats a reply. */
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

			return typeof surfaceId === 'string' && isSiteChangesSurface( surfaceId )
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
			if ( ! announcedSurfaceIds.has( surfaceId ) ) {
				announcedSurfaceIds.add( surfaceId );
				broadcastSiteChanged( { surfaceId } );
			}
		}
	}
}
