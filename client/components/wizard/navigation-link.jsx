import { Button, Gridicon } from '@automattic/components';
import { useTranslate } from 'i18n-calypso';

import './navigation-link.scss';

function NavigationLink( { direction, text, href, onClick } ) {
	const translate = useTranslate();
	const linkText =
		text || ( direction === 'back' ? translate( 'Back' ) : translate( 'Skip for now' ) );

	return (
		<Button
			compact
			borderless
			className="wizard__navigation-link"
			href={ href }
			onClick={ onClick }
		>
			{ direction === 'back' && <Gridicon icon="arrow-left" size={ 18 } /> }
			{ linkText }
			{ direction === 'forward' && <Gridicon icon="arrow-right" size={ 18 } /> }
		</Button>
	);
}

export default NavigationLink;
