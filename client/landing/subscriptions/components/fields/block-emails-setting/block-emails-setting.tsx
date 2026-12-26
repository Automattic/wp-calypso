import { FormLabel } from '@automattic/components';
import { useTranslate } from 'i18n-calypso';
import { ChangeEventHandler } from 'react';
import FormInputCheckbox from 'calypso/components/forms/form-checkbox';
import FormFieldset from 'calypso/components/forms/form-fieldset';
import FormSettingExplanation from 'calypso/components/forms/form-setting-explanation';
import './style.scss';

export type BlockEmailsSettingProps = {
	value?: boolean;
	onChange: ChangeEventHandler< HTMLInputElement >;
	/**
	 * Show this as the block that lasts, for readers who have a separate way to turn off their current emails.
	 */
	isLastingBlock?: boolean;
};

const BlockEmailsSetting = ( { value, onChange, isLastingBlock }: BlockEmailsSettingProps ) => {
	const translate = useTranslate();
	return (
		<FormFieldset className="block-emails-setting">
			<FormLabel htmlFor="blocked" className="title">
				{ isLastingBlock ? translate( 'Blocking' ) : translate( 'Pause emails' ) }
			</FormLabel>
			<FormLabel htmlFor="blocked">
				<div className="input-container">
					<FormInputCheckbox
						id="blocked"
						name="blocked"
						checked={ value }
						onChange={ onChange }
						aria-describedby={ isLastingBlock ? 'blocked-explanation' : undefined }
					/>
				</div>
				<span>
					{ isLastingBlock
						? translate( 'Block all emails' )
						: translate(
								'Pause all email updates from sites you’re subscribed to on WordPress.com'
							) }
				</span>
			</FormLabel>
			{ isLastingBlock && (
				<div id="blocked-explanation">
					<FormSettingExplanation>
						{ translate(
							'No site can send you subscription emails, and no one can sign up this address, including you. Use this if someone else keeps signing you up. You’ll still get emails about your account and your own sites.'
						) }
					</FormSettingExplanation>
				</div>
			) }
		</FormFieldset>
	);
};

export default BlockEmailsSetting;
