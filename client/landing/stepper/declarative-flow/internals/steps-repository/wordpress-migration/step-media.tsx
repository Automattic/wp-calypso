import clsx from 'clsx';
import { useState, type CSSProperties, type ReactNode } from 'react';

type Point = { x: number; y: number };

/**
 * What a step shows in the panel beside it.
 */
export type StepMediaItem = {
	content: ReactNode;
	// How long the tour of the steps stays on it, in milliseconds: as long as it plays, which ends on its last click.
	duration: number;
	// Where its cursor comes to rest, as a percentage of the screen, so the next one's can carry on from there.
	cursor?: Point;
};

// How long a cursor carried over waits for its picture to fade in over the last one, in milliseconds.
export const CURSOR_CARRY_DELAY = 350;

// Its ::before and ::after ripple out from the tip as it clicks.
export const Cursor = ( { className }: { className: string } ) => (
	<span className={ clsx( 'wordpress-migration-step__cursor', className ) }>
		<svg viewBox="0 0 16 24" xmlns="http://www.w3.org/2000/svg">
			<path
				d="M1 1v18l4.5-4.3 3 7 3-1.3-3-6.9H15z"
				fill="#000"
				stroke="#fff"
				strokeWidth="1.5"
				strokeLinejoin="round"
			/>
		</svg>
	</span>
);

/**
 * Every step's media, stacked, so switching steps crossfades between them.
 */
export function StepMedia( {
	media,
	selected,
	isStill,
}: {
	media: ( StepMediaItem | undefined )[];
	selected: number;
	// Shows the selected one as it ends, without playing it again.
	isStill?: boolean;
} ) {
	// Kept from when the selection last changed, so it holds while the new one plays. Only going on to a later step
	// carries the cursor over; going back starts that step afresh.
	const [ shown, setShown ] = useState< { selected: number; from?: Point } >( { selected } );
	if ( shown.selected !== selected ) {
		setShown( {
			selected,
			from: shown.selected < selected ? media[ shown.selected ]?.cursor : undefined,
		} );
	}

	return (
		<div className={ clsx( 'wordpress-migration-step__media', { 'is-still': isStill } ) }>
			{ media.map( ( item, index ) => {
				if ( ! item ) {
					return null;
				}
				const isSelected = index === selected;
				// Its cursor sets off from where the last one stopped, rather than coming in from outside.
				const from = isSelected && item.cursor ? shown.from : undefined;
				return (
					<div
						key={ index }
						className={ clsx( 'wordpress-migration-step__media-item', {
							'is-selected': isSelected,
						} ) }
						style={
							from &&
							( {
								'--enter-left': `${ from.x }%`,
								'--enter-top': `${ from.y }%`,
								'--enter-opacity': 1,
								'--enter-delay': `${ CURSOR_CARRY_DELAY }ms`,
							} as CSSProperties )
						}
					>
						{ item.content }
					</div>
				);
			} ) }
		</div>
	);
}
