/**
 * Announces the changes the agent saved from the backend, so a page that shows
 * them can catch up.
 *
 * wpcom ends such a turn's reply with a card, from `take_saved_changes_card()`
 * in its `class.wp-orchestrator-agent.php`. The stream's tool results can't
 * say it instead, as one tool ID covers both reads and writes.
 */
import { broadcastSiteChanged } from './agent-activity-events';
import { isRecord } from './is-record';
import type { TaskUpdate } from '@automattic/agenttic-client';

/** Starts the card's surface ID. wpcom's `SAVED_CHANGES_SURFACE_PREFIX` is the same string. */
const SITE_CHANGES_SURFACE_PREFIX = 'site-changes-';

const A2UI_MIME_TYPE = 'application/a2ui+json';

export function isSiteChangesSurface( surfaceId: string ): boolean {
	return surfaceId.startsWith( SITE_CHANGES_SURFACE_PREFIX );
}

type StreamedMessage = NonNullable< TaskUpdate[ 'agentMessage' ] >;

/** The cards announced since this page loaded, as a stream repeats a reply. */
const announcedSurfaceIds = new Set< string >();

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

/** Announces each saved changes card in a streamed update, once. */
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
