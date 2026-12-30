import clsx from 'clsx';
import targets from './screens/targets.json';
import { Cursor, type StepMediaItem } from './step-media';
import type { CSSProperties } from 'react';

// Without a target, nothing is clicked: the screen is just shown.
type Screen = { src: string; target?: keyof typeof targets };
type Screens = [ Screen ] | [ Screen, Screen ];

// Where the cursor clicks, in order, as percentages of the screen.
const getPoints = ( screens: Screen[] ) =>
	screens.flatMap( ( { target } ) => {
		if ( ! target ) {
			return [];
		}
		const { x, y, width, height } = targets[ target ];
		return [ { x: x + width / 2, y: y + height / 2 } ];
	} );

// The second screen's target is where the first click already is.
const isInPlace = ( [ first, second ]: Screen[] ) => !! second && second.target === first.target;

/**
 * A step on their current site, as an illustrated wp-admin: the cursor comes in and clicks what the step says to, and
 * a second screen, if there is one, shows what that click leads to before it clicks again.
 */
function ScreenPreview( { address, screens }: { address: string; screens: Screens } ) {
	const [ first, last = first ] = getPoints( screens );
	return (
		<figure
			className="site-window wordpress-migration-screen-preview"
			aria-hidden="true"
			inert
			style={
				first &&
				( {
					'--from-x': first.x,
					'--from-y': first.y,
					'--to-x': last.x,
					'--to-y': last.y,
				} as CSSProperties )
			}
		>
			<div className="site-window__bar">
				<span className="site-window__dots" />
				<span className="site-window__address">{ address }</span>
			</div>
			<div
				className={ clsx( 'wordpress-migration-screen-preview__page', {
					'has-two-screens': screens.length > 1,
					// What the first click led to is where it clicks next.
					'is-in-place': isInPlace( screens ),
				} ) }
			>
				{ screens.map( ( { src } ) => (
					<img
						key={ src }
						className="wordpress-migration-screen-preview__screen"
						src={ src }
						alt=""
						draggable={ false }
						decoding="async"
					/>
				) ) }
				{ first && <Cursor className="wordpress-migration-screen-preview__cursor" /> }
			</div>
		</figure>
	);
}

/**
 * A step's screens, with how long the tour shows them: as long as the CSS plays them, which ends on the last click.
 */
export const screenMedia = ( address: string, screens: Screens ): StepMediaItem => {
	let duration = 2500;
	if ( screens.length > 1 ) {
		duration = isInPlace( screens ) ? 3400 : 4000;
	} else if ( screens[ 0 ].target ) {
		duration = 2300;
	}
	return {
		content: <ScreenPreview address={ address } screens={ screens } />,
		duration,
		cursor: getPoints( screens ).at( -1 ),
	};
};
