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

function validateNewsletterUrl( input: string ): ValidationError | null {
	if ( EMAIL_PATTERN.test( input ) ) {
		return 'email';
	}

	if ( ! isValidUrl( input ) ) {
		return 'invalid_url';
	}

	const parsedUrl = parseUrl( input );
	if ( parsedUrl.username || parsedUrl.password || /^\d+(?:\.\d+)*$/.test( parsedUrl.hostname ) ) {
		return 'invalid_url';
	}

	return null;
}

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
		const error = validateNewsletterUrl( trimmed );
		if ( error ) {
			setValidationError( error );
			return;
		}

		onContinue( trimmed );
	};

	const handleChange = () => {
		if ( validationError ) {
			setValidationError( null );
		}
		onChange?.();
	};

	const hasError = Boolean( validationError ) || isError;

	const getHelpMessage = () => {
		if ( validationError === 'email' ) {
			return __(
				'That looks like an email address. Enter your Substack newsletter URL, like example.substack.com.'
			);
		}

		if ( validationError === 'invalid_url' ) {
			return __( 'Enter a valid Substack newsletter URL, like example.substack.com.' );
		}

		if ( isError ) {
			return __(
				"We couldn't find a Substack newsletter at that address. Check the URL and try again."
			);
		}

		return __(
			"Enter your Substack newsletter URL, like example.substack.com. We'll link you to your export settings."
		);
	};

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
				{ getHelpMessage() }
			</p>
		</Card>
	);
}
