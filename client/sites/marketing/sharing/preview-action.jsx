import { Gridicon } from '@automattic/components';
import clsx from 'clsx';

const SharingButtonsPreviewAction = ( {
	active = true,
	position = 'top-left',
	icon,
	onClick = () => {},
	children,
	...props
} ) => {
	const classes = clsx( 'sharing-buttons-preview-action', {
		'is-active': active,
		'is-top': position.startsWith( 'top' ),
		'is-right': position.endsWith( '-right' ),
		'is-bottom': position.startsWith( 'bottom' ),
		'is-left': position.endsWith( '-left' ),
	} );

	return (
		<button type="button" className={ classes } onClick={ onClick } { ...props }>
			{ icon && <Gridicon icon={ icon } size={ 18 } /> }
			{ children }
		</button>
	);
};

export default SharingButtonsPreviewAction;
