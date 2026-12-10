import {
	A2uiError,
	DataModel,
	MessageProcessor,
	RELAXED_VALIDATION,
	SpecVersion,
} from '@a2ui/web_core';
import { getInteractiveUiOperation } from './operation';
import type { InteractiveUiActionMode } from '../capabilities';
import type { InteractiveUiCatalog } from './catalog';
import type { ReactComponentImplementation } from '@a2ui/react';
import type { A2uiErrorPayload, ActionPayload, SurfaceModel } from '@a2ui/web_core';
import type { AgentToRendererMessage } from '@a2ui/web_core/v1_0';

type WithLegacyVersion< Message > = Message extends unknown
	? Omit< Message, 'version' > & { version: 'v1.0' }
	: never;

/** An A2UI v1.0 message as wpcom sends it, tagged `v1.0`. A2UI itself now uses `1.0`. */
export type InteractiveUiMessage = WithLegacyVersion< AgentToRendererMessage >;

type SurfaceError = [ error: A2uiErrorPayload, ownerId: string ];

/** A2UI's renderer data model, which a host sends the agent as `a2uiRendererDataModel` metadata. */
export interface InteractiveUiDataModel {
	version: 'v1.0';
	/** Each surface's data model, by its ID. */
	surfaces: Record< string, Record< string, unknown > >;
}

export interface InteractiveUiRuntimeOptions {
	/** From `createInteractiveUiCatalog()`. Each surface renders with the one its messages name. */
	catalogs: InteractiveUiCatalog[];
	actionMode?: InteractiveUiActionMode;
	/** Handles actions in the selected mode; tool execution must reject on failure. */
	onAction: ( action: ActionPayload ) => Promise< void >;
	/**
	 * Reports each error with the owner of its batch or surface, and the surface's ID when known:
	 * a message the runtime rejects, or a surface's own error, such as a component its catalog
	 * lacks, a render failure or a failed function call.
	 */
	onError: ( error: A2uiErrorPayload, ownerId: string ) => void;
}

/**
 * The message as A2UI takes it, versioned `1.0`. The agent's messages aren't validated, so a
 * malformed one passes through for A2UI to reject.
 */
function toA2uiMessage( message: InteractiveUiMessage ) {
	return (
		message?.version === 'v1.0' ? { ...message, version: SpecVersion.V1_0 } : message
	) as AgentToRendererMessage;
}

/**
 * The data model paths a surface's obscured TextFields bind to, or `undefined` when one binds a
 * relative path, which a List template resolves per item, so it can't be left out.
 */
function getObscuredPaths( surface: SurfaceModel< ReactComponentImplementation > ) {
	const paths: string[] = [];

	for ( const { type, properties } of surface.componentsModel.values ) {
		const path: unknown = properties.value?.[ '@path' ];

		if ( type !== 'TextField' || properties.variant !== 'obscured' || typeof path !== 'string' ) {
			continue;
		}

		if ( ! path.startsWith( '/' ) ) {
			return undefined;
		}

		paths.push( path );
	}

	return paths;
}

/**
 * Turns A2UI messages into surfaces, grouped by the owner the host shows them next to,
 * such as a chat message.
 */
export function createInteractiveUiRuntime( options: InteractiveUiRuntimeOptions ) {
	const { catalogs, onError } = options;
	const surfaceOwnerIds = new Map< string, string >();
	let currentOwnerId = '';
	let heldSurfaceErrors: SurfaceError[] | undefined;

	// Relaxed validation still rejects cycles and over-deep layouts, which would never finish
	// rendering, even across updates.
	const processor = new MessageProcessor< ReactComponentImplementation >(
		catalogs,
		async ( action ) => {
			if ( options.actionMode !== 'tool-call' ) {
				await options.onAction( action );
				return;
			}

			const ownerId = surfaceOwnerIds.get( action.surfaceId ) ?? '';

			try {
				await options.onAction( action );
			} catch ( error ) {
				onError(
					{
						code: 'TOOL_CALL_FAILED',
						message: error instanceof Error ? error.message : String( error ),
						surfaceId: action.surfaceId,
						expression: action.name,
					},
					ownerId
				);
			}
		},
		{ validationConfig: RELAXED_VALIDATION }
	);

	// A surface disposes its error subscription along with itself.
	const createdSubscription = processor.onSurfaceCreated( ( surface ) => {
		const ownerId = currentOwnerId;

		surfaceOwnerIds.set( surface.id, ownerId );
		surface.onError.subscribe( ( error ) => {
			if ( heldSurfaceErrors ) {
				heldSurfaceErrors.push( [ error, ownerId ] );
			} else {
				onError( error, ownerId );
			}
		} );
	} );

	const deletedSubscription = processor.onSurfaceDeleted( ( id ) => surfaceOwnerIds.delete( id ) );

	return {
		/**
		 * Applies a batch in order and returns the messages it applied, reporting each one A2UI
		 * rejects through `onError` instead of throwing. Unlike A2UI's A2A binding, once an
		 * operation on a surface fails, the batch's later operations on that surface are skipped, so
		 * a rejected `createSurface` can't let its updates change an earlier surface with the same ID,
		 * and a rejected message leaves no surface it created.
		 */
		processMessages: (
			messages: InteractiveUiMessage[],
			ownerId: string
		): InteractiveUiMessage[] => {
			const applied: InteractiveUiMessage[] = [];
			const failedSurfaceIds = new Set< string >();

			currentOwnerId = ownerId;

			for ( const message of messages ) {
				const surfaceId = getInteractiveUiOperation( message )?.surfaceId;

				if ( surfaceId !== undefined && failedSurfaceIds.has( surfaceId ) ) {
					continue;
				}

				const isNewSurface = surfaceId !== undefined && ! processor.getSurface( surfaceId );
				const surfaceErrors: SurfaceError[] = [];

				heldSurfaceErrors = surfaceErrors;

				try {
					processor.processMessages( [ toA2uiMessage( message ) ] );
					applied.push( message );
				} catch ( error ) {
					const errorMessage = error instanceof Error ? error.message : String( error );
					const lastSurfaceError = surfaceErrors.at( -1 )?.[ 0 ];

					// A2UI also sends this error to the message's surface, last. Drop that copy, so only
					// the batch reports it.
					if (
						surfaceId !== undefined &&
						lastSurfaceError?.surfaceId === surfaceId &&
						lastSurfaceError.message === errorMessage
					) {
						surfaceErrors.pop();
					}

					if ( surfaceId !== undefined ) {
						failedSurfaceIds.add( surfaceId );
					}

					if ( isNewSurface && processor.getSurface( surfaceId ) ) {
						processor.model.deleteSurface( surfaceId );
					}

					onError(
						{
							code: error instanceof A2uiError ? error.code : 'UNKNOWN_ERROR',
							message: errorMessage,
							surfaceId,
						},
						ownerId
					);
				} finally {
					heldSurfaceErrors = undefined;
				}

				surfaceErrors.forEach( ( [ error, surfaceOwnerId ] ) => onError( error, surfaceOwnerId ) );
			}

			return applied;
		},
		/**
		 * A2UI's renderer data model for those of these surfaces that set `sendDataModel`, or
		 * `undefined` if none do. Unlike A2UI's, it covers only the surfaces given, such as those the
		 * user can still change, and leaves out the values obscured TextFields bind to, or the whole
		 * surface when it can't place one.
		 */
		getDataModel: ( surfaceIds: string[] ): InteractiveUiDataModel | undefined => {
			const surfaces: InteractiveUiDataModel[ 'surfaces' ] = {};

			for ( const surfaceId of surfaceIds ) {
				const surface = processor.getSurface( surfaceId );

				if ( ! surface?.sendDataModel ) {
					continue;
				}

				const obscuredPaths = getObscuredPaths( surface );

				if ( obscuredPaths === undefined ) {
					continue;
				}

				// A copy, as the surface's data model is live. It's JSON, as A2UI's sync sends it.
				const redacted = new DataModel(
					JSON.parse( JSON.stringify( surface.dataModel.get( '/' ) ) )
				);

				obscuredPaths.forEach( ( path ) => redacted.delete( path ) );
				surfaces[ surfaceId ] = redacted.get< Record< string, unknown > >( '/' );
			}

			return Object.keys( surfaces ).length > 0 ? { version: 'v1.0', surfaces } : undefined;
		},
		getSurface: ( id: string ) => processor.getSurface( id ),
		getSurfaceIds: ( ownerId: string ) =>
			[ ...surfaceOwnerIds ].filter( ( [ , owner ] ) => owner === ownerId ).map( ( [ id ] ) => id ),
		dispose: () => {
			createdSubscription.unsubscribe();
			deletedSubscription.unsubscribe();
			processor.dispose();
		},
	};
}

export type InteractiveUiRuntime = ReturnType< typeof createInteractiveUiRuntime >;
