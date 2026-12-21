import { Button, Gridicon } from '@automattic/components';
import { localizeUrl } from '@automattic/i18n-utils';
import clsx from 'clsx';
import { isOutsideCalypso } from 'calypso/lib/url';

const PurchaseButton = ( {
	className,
	href,
	disabled,
	onClick,
	target,
	rel,
	text,
	primary = true,
} ) => {
	return (
		<Button
			className={ clsx( 'purchase-detail__button', className ) }
			disabled={ disabled }
			href={ localizeUrl( href ) }
			onClick={ onClick }
			target={ target }
			rel={ rel }
			primary={ primary }
		>
			{ text } { isOutsideCalypso( href ) && <Gridicon icon="external" /> }
		</Button>
	);
};

export default PurchaseButton;
