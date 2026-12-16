import { __experimentalInputControl as InputControl } from '@wordpress/components';
import { Icon, info } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useEffect, useState, type ComponentProps } from 'react';
import { Text } from '../../../../components/text';
import { MailboxProvider } from '../../../types';
import { MailboxForm as MailboxFormEntity } from '../../utils/mailbox-form';
import { MailboxFormFieldBase, TextMailboxFormField } from '../../utils/mailbox-form-types';

export const MailboxInput = ( {
	fieldName,
	mailboxEntity,
	onBlur,
	onChange,
	lowerCaseChangeValue = false,
	...inputControlProps
}: {
	fieldName: 'mailbox' | 'password' | 'passwordResetEmail' | 'firstName' | 'lastName';
	mailboxEntity: MailboxFormEntity< MailboxProvider >;
	lowerCaseChangeValue?: boolean;
	onBlur: ( args: { field: MailboxFormFieldBase< string > } ) => void;
	onChange: ( args: {
		value: string | undefined;
		field: MailboxFormFieldBase< string >;
		lowerCaseChangeValue?: boolean;
	} ) => void;
} & Omit< ComponentProps< typeof InputControl >, 'onBlur' | 'onChange' > ) => {
	// @ts-expect-error -- mailboxEntity.formFields will never include firstName or lastName for Titan.
	const originalField = mailboxEntity.formFields[ fieldName ] as TextMailboxFormField;

	const [ { field }, setFieldState ] = useState( { field: originalField } );

	useEffect( () => {
		field.dispatchState = () => {
			setFieldState( { field } );
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps -- We only want this to run once
	}, [] );

	return (
		<Stack direction="column" gap="sm" className="mailbox-input">
			<InputControl
				__next40pxDefaultSize
				value={ mailboxEntity.getFieldValue( fieldName ) }
				onBlur={ () => {
					onBlur( { field: originalField } );
				} }
				onChange={ ( value ) => {
					onChange( {
						value,
						field: originalField,
						lowerCaseChangeValue,
					} );
				} }
				{ ...inputControlProps }
			/>

			{ mailboxEntity.getFieldError( fieldName ) && (
				<Text render={ <p /> } className="error-message" intent="error">
					<Icon size={ 20 } icon={ info } />
					<div>{ mailboxEntity.getFieldError( fieldName ) }</div>
				</Text>
			) }
		</Stack>
	);
};
