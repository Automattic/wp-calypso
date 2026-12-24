import { Button } from '@automattic/components';
import { SubscriptionManager, Reader } from '@automattic/data-stores';
import { speak } from '@wordpress/a11y';
import { useState } from '@wordpress/element';
import { translate } from 'i18n-calypso';
import { FormEvent } from 'react';
import { EmailFormatInput } from '../fields';
import { BlockEmailsSetting } from '../fields/block-emails-setting';
import { CurrentSubscriptionsSetting } from '../fields/current-subscriptions-setting';
import { DeliveryWindowInput } from '../fields/delivery-window-input';
import { Notice, NoticeState, NoticeType } from '../notice';
import './styles.scss';

type UserSettingsProps = {
	value?: Reader.SubscriptionManagerUserSettings;
};

const DEFAULT_VALUE = {};

const UserSettings = ( { value = DEFAULT_VALUE }: UserSettingsProps ) => {
	// Only what the reader changed and hasn't saved, so a refetch doesn't undo it.
	const [ edits, setEdits ] = useState< Reader.SubscriptionManagerUserSettings >( {} );
	const { mutate, isPending } = SubscriptionManager.useUserSettingsMutation();
	const [ notice, setNotice ] = useState< NoticeState | null >( null );

	const { current_subscriptions_off: areCurrentEmailsOff, ...savedSettings } = value;
	const canTurnOffCurrentEmails = typeof areCurrentEmailsOff === 'boolean';
	const formState = { ...savedSettings, ...edits };

	const onChange = ( newState: Reader.SubscriptionManagerUserSettings ) => {
		setEdits( ( prevState ) => ( { ...prevState, ...newState } ) );
	};

	const showNotice = ( type: NoticeType, message: string ) => {
		setNotice( { type, message } );
		speak( message, type === NoticeType.Error ? 'assertive' : 'polite' );
	};

	// Leaves what the reader changed while the save was running.
	const clearSavedEdits = ( savedEdits: Reader.SubscriptionManagerUserSettings ) =>
		setEdits( ( currentEdits ) =>
			Object.fromEntries(
				Object.entries( currentEdits ).filter(
					( [ key, edit ] ) => edit !== savedEdits[ key as keyof typeof savedEdits ]
				)
			)
		);

	const onSubmit = () => {
		const { blocked, ...otherSettings } = formState;

		mutate(
			canTurnOffCurrentEmails
				? {
						...otherSettings,
						// Compared with the edits, not the saved value: a failed save can still have set it.
						...( edits.blocked !== undefined && { block_all_emails: edits.blocked } ),
					}
				: formState,
			{
				onSuccess: () => {
					clearSavedEdits( edits );
					showNotice( NoticeType.Success, translate( 'Settings saved' ) );
				},
				onError: ( error ) => showNotice( NoticeType.Error, error.message ),
			}
		);
	};

	const turnOffCurrentEmails = () =>
		mutate(
			{ switch_current_subscriptions: 'off' },
			{
				onSuccess: () =>
					showNotice(
						NoticeType.Success,
						translate( 'Emails from your current subscriptions are off.' )
					),
				onError: () =>
					showNotice(
						NoticeType.Error,
						translate(
							'We couldn’t turn off emails for all current subscriptions. You can turn them off one site at a time, or check “Block all emails” below and save your changes.'
						)
					),
			}
		);

	const turnOnCurrentEmails = () =>
		mutate(
			{ switch_current_subscriptions: 'on' },
			{
				onSuccess: () =>
					showNotice( NoticeType.Success, translate( 'Your subscription emails are back on.' ) ),
				onError: () =>
					showNotice(
						NoticeType.Error,
						translate( 'We couldn’t turn all your emails back on. Please try again.' )
					),
			}
		);

	return (
		<div className="user-settings">
			<Notice onClose={ () => setNotice( null ) } visible={ !! notice } type={ notice?.type }>
				{ notice?.message }
			</Notice>

			<EmailFormatInput
				value={ formState.mail_option ?? 'html' }
				onChange={ ( evt: FormEvent< HTMLSelectElement > ) =>
					onChange( { mail_option: evt.currentTarget.value as Reader.EmailFormatType } )
				}
			/>
			<DeliveryWindowInput
				dayValue={ formState.delivery_day ?? 0 }
				hourValue={ formState.delivery_hour ?? 0 }
				onDayChange={ ( evt: FormEvent< HTMLSelectElement > ) =>
					onChange( {
						delivery_day: parseInt( evt.currentTarget.value ) as Reader.DeliveryWindowDayType,
					} )
				}
				onHourChange={ ( evt: FormEvent< HTMLSelectElement > ) =>
					onChange( {
						delivery_hour: parseInt( evt.currentTarget.value ) as Reader.DeliveryWindowHourType,
					} )
				}
			/>
			{ canTurnOffCurrentEmails && ! savedSettings.blocked && (
				<CurrentSubscriptionsSetting
					isTurnedOff={ areCurrentEmailsOff }
					disabled={ isPending }
					onTurnOff={ turnOffCurrentEmails }
					onTurnOn={ turnOnCurrentEmails }
				/>
			) }
			<BlockEmailsSetting
				value={ formState.blocked ?? false }
				onChange={ ( evt ) => onChange( { blocked: evt.target.checked } ) }
				isLastingBlock={ canTurnOffCurrentEmails }
			/>
			<Button className="user-settings__submit-button" disabled={ isPending } onClick={ onSubmit }>
				{ translate( 'Save changes', {
					context: 'Save the subscription management user changes',
				} ) }
			</Button>
		</div>
	);
};

export default UserSettings;
