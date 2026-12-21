import { SITE_CHANGED_EVENT, type SiteChangedDetail } from '../agent-activity-events';
import { broadcastTaskUpdateSiteChanges } from '../site-changes-broadcast';
import type { TaskUpdate } from '@automattic/agenttic-client';

function listen(): SiteChangedDetail[] {
	const events: SiteChangedDetail[] = [];
	const listener = ( event: Event ) => {
		events.push( ( event as CustomEvent< SiteChangedDetail > ).detail );
	};

	window.addEventListener( SITE_CHANGED_EVENT, listener );
	onTestFinished( () => window.removeEventListener( SITE_CHANGED_EVENT, listener ) );

	return events;
}

/** A reply as the stream delivers it, with one surface in its A2UI part. */
function replyWithSurface( surfaceId: string, role = 'agent' ): TaskUpdate {
	return {
		agentMessage: {
			role,
			parts: [
				{ type: 'text', text: 'Updated the title.' },
				{
					type: 'data',
					data: [
						{ version: 'v1.0', createSurface: { surfaceId, catalogId: 'basic' } },
						{ version: 'v1.0', updateComponents: { surfaceId, components: [] } },
					],
					metadata: { mimeType: 'application/a2ui+json' },
				},
			],
		},
	} as unknown as TaskUpdate;
}

describe( 'broadcastTaskUpdateSiteChanges', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
	} );

	it( 'announces a reply that carries the saved-changes card', () => {
		const events = listen();

		broadcastTaskUpdateSiteChanges( replyWithSurface( 'site-changes-announced' ) );

		expect( events ).toEqual( [ { surfaceId: 'site-changes-announced' } ] );
	} );

	it( 'announces a card once, however often the stream repeats its reply', () => {
		const events = listen();

		broadcastTaskUpdateSiteChanges( replyWithSurface( 'site-changes-repeated' ) );
		broadcastTaskUpdateSiteChanges( replyWithSurface( 'site-changes-repeated' ) );

		expect( events ).toHaveLength( 1 );
	} );

	it( 'stays quiet about a card an earlier page load announced, so a reload never leads to another', () => {
		window.sessionStorage.setItem(
			'agents-manager-site-changes-seen',
			JSON.stringify( [ 'site-changes-before-reload' ] )
		);
		const events = listen();

		broadcastTaskUpdateSiteChanges( replyWithSurface( 'site-changes-before-reload' ) );

		expect( events ).toEqual( [] );
	} );

	it( 'ignores other surfaces, such as a picker or a form the agent composed', () => {
		const events = listen();

		broadcastTaskUpdateSiteChanges( replyWithSurface( 'color-palette-1' ) );

		expect( events ).toEqual( [] );
	} );

	it( 'ignores the client echoing history back as a user message', () => {
		const events = listen();

		broadcastTaskUpdateSiteChanges( replyWithSurface( 'site-changes-echoed', 'user' ) );

		expect( events ).toEqual( [] );
	} );
} );
