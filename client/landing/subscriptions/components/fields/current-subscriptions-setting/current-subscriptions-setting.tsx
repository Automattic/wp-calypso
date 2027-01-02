import { Button } from '@automattic/components';
import { useTranslate } from 'i18n-calypso';
import { useRef } from 'react';
import FormSettingExplanation from 'calypso/components/forms/form-setting-explanation';
import './style.scss';

export type CurrentSubscriptionsSettingProps = {
	/**
	 * Whether the reader turned off emails earlier and hasn't turned them back on.
	 */
	isTurnedOff: boolean;
	disabled?: boolean;
	onTurnOff: () => void;
	onTurnOn: () => void;
};

const CurrentSubscriptionsSetting = ( {
	isTurnedOff,
	disabled,
	onTurnOff,
	onTurnOn,
}: CurrentSubscriptionsSettingProps ) => {
	const translate = useTranslate();
	const wrapper = useRef< HTMLDivElement >( null );

	const turnOn = () => {
		// The button goes away once emails are back on, so keep keyboard focus nearby.
		wrapper.current?.focus();
		onTurnOn();
	};

	return (
		<div className="current-subscriptions-setting" ref={ wrapper } tabIndex={ -1 }>
			<Button
				aria-disabled={ disabled }
				onClick={ disabled ? undefined : onTurnOff }
				aria-describedby="current-subscriptions-explanation"
			>
				{ translate( 'Turn off emails for all current subscriptions' ) }
			</Button>
			<div id="current-subscriptions-explanation">
				<FormSettingExplanation>
					{ translate(
						'Stops post and comment emails from the sites you’re subscribed to now. You’ll still see their posts in the Reader, and new subscriptions aren’t affected.'
					) }
				</FormSettingExplanation>
			</div>
			{ isTurnedOff && (
				<>
					<p className="current-subscriptions-setting__turned-off">
						{ translate( 'Emails you turned off earlier are still off.' ) }
					</p>
					<Button aria-disabled={ disabled } onClick={ disabled ? undefined : turnOn }>
						{ translate( 'Turn them back on' ) }
					</Button>
				</>
			) }
		</div>
	);
};

export default CurrentSubscriptionsSetting;
