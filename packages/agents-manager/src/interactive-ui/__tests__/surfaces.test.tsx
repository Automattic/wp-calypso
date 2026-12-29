import { render, screen } from '@testing-library/react';
import { InteractiveUiSurfaces } from '../surfaces';
import type { InteractiveUiPresentation } from '../use-interactive-ui';
import type { ReactNode } from 'react';

/** Render a message with one surface the renderer can't show, or whose root the runtime rejected. */
function renderFailedSurface( surfaceId: string, isRejected: boolean ): void {
	const surface = { rootId: 'root', componentsModel: new Set( isRejected ? [] : [ 'root' ] ) };
	const presentation = {
		runtime: { getSurfaceIds: () => [ surfaceId ], getSurface: () => surface },
		renderer: {
			InteractiveUiSurface: ( { fallback }: { fallback: ReactNode } ) =>
				isRejected ? null : fallback,
		},
		staleSurfaceIds: new Set(),
		rejectedMessageIds: new Set( isRejected ? [ 'message-1' ] : [] ),
		restoredMessageIds: new Set(),
	} as unknown as InteractiveUiPresentation;

	render( <InteractiveUiSurfaces messageId="message-1" presentation={ presentation } /> );
}

describe( 'InteractiveUiSurfaces', () => {
	describe.each( [
		[ 'can’t render', false ],
		[ 'was rejected', true ],
	] )( 'when a surface %s', ( _case, isRejected ) => {
		it( 'says to ask again', () => {
			renderFailedSurface( 'card-1', isRejected );

			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'Couldn’t show this. Try asking again.'
			);
		} );

		it( 'says that a change was saved, rather than to ask for it again', () => {
			renderFailedSurface( 'site-changes-1', isRejected );

			expect( screen.getByRole( 'status' ) ).toHaveTextContent(
				'The change was saved, but its details can’t be shown.'
			);
		} );
	} );
} );
