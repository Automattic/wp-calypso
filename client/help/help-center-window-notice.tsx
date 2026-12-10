import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import './help-center-window-notice.scss';

/**
 * What a Help Center window shows once a newer one has taken over.
 */
export default function HelpCenterWindowNotice() {
	const translate = useTranslate();

	return (
		<div className="help-center-window-notice" role="status">
			<p>{ translate( 'The Help Center is now open in another window.' ) }</p>
			{ /* Reloading makes this the newest window, on the screen the other one was showing. */ }
			<Button variant="primary" __next40pxDefaultSize onClick={ () => window.location.reload() }>
				{ translate( 'Use it here' ) }
			</Button>
		</div>
	);
}
