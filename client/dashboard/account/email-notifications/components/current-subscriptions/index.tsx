import { readEmailSettingsMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useId, useRef } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Card, CardBody } from '../../../../components/card';
import { Text } from '../../../../components/text';

interface CurrentSubscriptionsProps {
	/**
	 * Whether the reader turned off emails earlier and hasn't turned them back on.
	 */
	isTurnedOff: boolean;
}

export const CurrentSubscriptions = ( { isTurnedOff }: CurrentSubscriptionsProps ) => {
	const descriptionId = useId();
	const turnedOffId = useId();
	const wrapperRef = useRef< HTMLDivElement >( null );

	const { mutate: turnOff, isPending: isTurningOff } = useMutation(
		withSnackbar( readEmailSettingsMutation(), {
			success: __( 'Emails from your current subscriptions are off.' ),
			error: __(
				'We couldn’t turn off emails for all current subscriptions. You can turn them off one site at a time, or check “Block all emails” below and save your changes.'
			),
		} )
	);
	const { mutate: turnOn, isPending: isTurningOn } = useMutation(
		withSnackbar( readEmailSettingsMutation(), {
			success: __( 'Your subscription emails are back on.' ),
			error: __( 'We couldn’t turn all your emails back on. Please try again.' ),
		} )
	);
	const isSaving = isTurningOff || isTurningOn;

	const handleTurnOn = () => {
		turnOn(
			{ switch_current_subscriptions: 'on' },
			// The button goes away once emails are back on, so keep keyboard focus nearby.
			{ onSuccess: () => wrapperRef.current?.focus() }
		);
	};

	return (
		<Card>
			<CardBody>
				<div ref={ wrapperRef } tabIndex={ -1 }>
					<Stack direction="column" gap="lg" align="start">
						<Button
							variant="secondary"
							isBusy={ isTurningOff }
							disabled={ isSaving }
							accessibleWhenDisabled
							aria-describedby={ descriptionId }
							onClick={ () => turnOff( { switch_current_subscriptions: 'off' } ) }
						>
							{ __( 'Turn off emails for all current subscriptions' ) }
						</Button>
						<Text variant="muted" id={ descriptionId }>
							{ __(
								'Stops post and comment emails from the sites you’re subscribed to now. You’ll still see their posts in the Reader, and new subscriptions aren’t affected.'
							) }
						</Text>
						{ isTurnedOff && (
							<>
								<Text id={ turnedOffId }>
									{ __( 'Emails you turned off earlier are still off.' ) }
								</Text>
								<Button
									variant="secondary"
									isBusy={ isTurningOn }
									disabled={ isSaving }
									accessibleWhenDisabled
									aria-describedby={ turnedOffId }
									onClick={ handleTurnOn }
								>
									{ __( 'Turn them back on' ) }
								</Button>
							</>
						) }
					</Stack>
				</div>
			</CardBody>
		</Card>
	);
};
