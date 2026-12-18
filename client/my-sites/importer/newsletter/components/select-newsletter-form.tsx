import { Card } from '@automattic/components';
import { useI18n } from '@wordpress/react-i18n';
import clsx from 'clsx';
import { useState } from 'react';
import FormTextInputWithAction from 'calypso/components/forms/form-text-input-with-action';
import { isValidUrl, parseUrl } from 'calypso/lib/importer/url-validation';

interface SelectNewsletterFormProps {
	value: string;
	isError: boolean;
	onContinue: ( fromSite: string ) => void;
	onChange?: () => void;
}

type ValidationError = 'email' | 'invalid_url';

const EMAIL_PATTERN = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;

export default function SelectNewsletterForm( {
	value,
	isError,
	onContinue = () => {},
	onChange,
}: SelectNewsletterFormProps ) {
	const { __ } = useI18n();
	const [ validationError, setValidationError ] = useState< ValidationError | null >( null );

	const handleAction = ( fromSite: string ) => {
		const trimmed = fromSite.trim();
		if ( EMAIL_PATTERN.test( trimmed ) ) {
			setValidationError( 'email' );
			return;
		}

		if ( ! isValidUrl( trimmed ) ) {
			setValidationError( 'invalid_url' );
			return;
		}

		const { username, password, hostname } = parseUrl( trimmed );
		if ( username || password || /^\d+(?:\.\d+)*$/.test( hostname ) ) {
			setValidationError( 'invalid_url' );
			return;
		}

		onContinue( trimmed );
	};

	const handleChange = () => {
		setValidationError( null );
		onChange?.();
	};

	const hasError = Boolean( validationError ) || isError;

	let helpMessage: string;
	if ( validationError === 'email' ) {
		helpMessage = __(
			'That looks like an email address. Enter your Substack newsletter URL, like example.substack.com.'
		);
	} else if ( validationError === 'invalid_url' ) {
		helpMessage = __( 'Enter a valid Substack newsletter URL, like example.substack.com.' );
	} else if ( isError ) {
		helpMessage = __(
			"We couldn't find a Substack newsletter at that address. Check the URL or try one like example.substack.com."
		);
	} else {
		helpMessage = __(
			"Enter your Substack newsletter URL, like example.substack.com. We'll link you to your export settings."
		);
	}

	return (
		<Card className="select-newsletter-form">
			<FormTextInputWithAction
				onAction={ handleAction }
				onChange={ handleChange }
				placeholder="https://example.substack.com"
				action={ __( 'Continue' ) }
				isError={ hasError }
				defaultValue={ value }
			/>
			<p className={ clsx( 'select-newsletter-form__help', { 'is-error': hasError } ) }>
				{ helpMessage }
			</p>
		</Card>
	);
}
