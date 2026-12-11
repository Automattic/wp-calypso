import { __ } from '@wordpress/i18n';
import { frustrationActions, useFrustrationPrototype } from '../../store';

import './style.scss';

/** Before and After for the frustration-led prototype, bottom right. Only on with the flag. */
export function FrustrationPrototypeSwitch() {
	const { mode, opened } = useFrustrationPrototype();

	return (
		<aside className="frustration-switch" aria-label={ __( 'Frustration-led prototype' ) }>
			<span className="frustration-switch__toggle" role="group">
				{ ( [ 'before', 'after' ] as const ).map( ( value ) => (
					<button
						key={ value }
						type="button"
						aria-pressed={ mode === value }
						onClick={ () => frustrationActions.setMode( value ) }
					>
						{ value === 'before' ? __( 'Before' ) : __( 'After' ) }
					</button>
				) ) }
			</span>
			<button
				type="button"
				className="frustration-switch__reset"
				disabled={ ! opened.length }
				onClick={ frustrationActions.reset }
			>
				{ __( 'Reset what I tried' ) }
			</button>
		</aside>
	);
}
