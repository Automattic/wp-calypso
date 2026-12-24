import { recordTracksEvent } from '@automattic/calypso-analytics';
import { Button, FormLabel } from '@automattic/components';
import { NextButton } from '@automattic/onboarding';
import { createElement, createInterpolateElement } from '@wordpress/element';
import { Icon, info } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import React, { ChangeEvent, FormEvent, useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import FormFieldset from 'calypso/components/forms/form-fieldset';
import FormSettingExplanation from 'calypso/components/forms/form-setting-explanation';
import FormTextInput from 'calypso/components/forms/form-text-input';
import { getUrlValidationError, getValidationMessage } from './url-validation-message-helper';
import WordPressComPageMessage from './wordpress-com-page-message';
import type { OnInputChange, OnInputEnter } from './types';
import type { UrlValidationErrorReason } from './url-validation-message-helper';
import type { FunctionComponent, ReactNode } from 'react';

interface Props {
	dontHaveSiteAddressLabel?: string;
	hasError?: boolean;
	isBusy?: boolean;
	hideImporterListLink?: boolean;
	initialUrl?: string;
	label?: ReactNode;
	nextLabelText?: string;
	onDontHaveSiteAddressClick?: ( url?: string ) => void;
	onInputChange?: OnInputChange;
	onInputEnter: OnInputEnter;
	placeholder?: string;
	/** Shown after the importer list link. */
	secondaryLink?: ReactNode;
	skipInitialChecking?: boolean;
}
const CaptureInput: FunctionComponent< Props > = ( props ) => {
	const {
		onInputEnter,
		onInputChange,
		onDontHaveSiteAddressClick,
		hasError,
		isBusy,
		skipInitialChecking,
		label,
		placeholder = 'artfulbaker.blog',
		dontHaveSiteAddressLabel,
		hideImporterListLink = false,
		initialUrl,
		nextLabelText,
		secondaryLink,
	} = props;

	const translate = useTranslate();
	const [ urlValue, setUrlValue ] = useState( '' );
	const [ isValid, setIsValid ] = useState( false );
	const [ submitted, setSubmitted ] = useState( false );
	const [ validationError, setValidationError ] = useState< UrlValidationErrorReason | null >(
		null
	);
	const lastInvalidValue = useRef< string | undefined >( undefined );
	const showValidationMsg = hasError || ( submitted && ! isValid );
	const { search } = useLocation();

	useEffect( () => checkInitSubmissionState(), [] );

	function checkInitSubmissionState() {
		const urlValue = initialUrl ?? new URLSearchParams( search ).get( 'from' ) ?? '';
		if ( skipInitialChecking ) {
			setUrlValue( urlValue );
			if ( urlValue && validateUrl( urlValue ) === 'wordpress_com_page' ) {
				setSubmitted( true );
			}
			return;
		}

		if ( urlValue ) {
			const error = getUrlValidationError( urlValue );
			if ( ! error && ! hasError ) {
				onInputEnter( urlValue );
				setSubmitted( true );
			} else {
				setUrlValue( urlValue );
				if ( error && validateUrl( urlValue ) === 'wordpress_com_page' ) {
					setSubmitted( true );
				}
			}
		}
	}

	function validateUrl( url: string ) {
		const error = getUrlValidationError( url );
		setIsValid( ! error );
		setValidationError( error );
		return error;
	}

	function onChange( e: ChangeEvent< HTMLInputElement > ) {
		const trimmedValue = e.target.value.trim();
		setSubmitted( false );
		setUrlValue( trimmedValue );
		validateUrl( trimmedValue );
		onInputChange?.( trimmedValue );
	}

	function onFormSubmit( e: FormEvent< HTMLFormElement > ) {
		e.preventDefault();
		if ( isBusy ) {
			return;
		}
		if ( isValid ) {
			onInputEnter( urlValue );
		}
		setSubmitted( true );

		const error = urlValue ? getUrlValidationError( urlValue ) : null;
		if ( error && urlValue.length > 4 && urlValue !== lastInvalidValue.current ) {
			lastInvalidValue.current = urlValue;
			// Recorded on submit, once per distinct invalid value.
			recordTracksEvent( 'calypso_importer_capture_input_invalid', { error_code: error } );
		}
	}

	function renderValidationMessage() {
		if ( validationError === 'wordpress_com_page' ) {
			return <WordPressComPageMessage />;
		}

		return validationError
			? getValidationMessage( validationError, translate )
			: translate( 'Please enter a valid website address. You can copy and paste.' );
	}

	return (
		<form className="import__capture" onSubmit={ onFormSubmit }>
			<FormFieldset>
				<FormLabel htmlFor="capture-site-url">
					{ label ?? translate( 'Enter the URL of the site:' ) }
				</FormLabel>
				<FormTextInput
					id="capture-site-url"
					type="text"
					className={ clsx( { 'is-error': showValidationMsg } ) }
					// eslint-disable-next-line jsx-a11y/no-autofocus
					autoFocus
					autoComplete="off"
					autoCorrect="off"
					spellCheck="false"
					readOnly={ isBusy }
					value={ urlValue }
					placeholder={ placeholder }
					onChange={ onChange }
				/>

				<FormSettingExplanation>
					<span className={ clsx( { 'is-error': showValidationMsg } ) }>
						{ showValidationMsg && (
							<>
								<Icon icon={ info } size={ 20 } /> { renderValidationMessage() }
							</>
						) }
					</span>
				</FormSettingExplanation>
			</FormFieldset>

			<NextButton type="submit" isBusy={ isBusy } aria-disabled={ isBusy }>
				{ nextLabelText ?? translate( 'Continue' ) }
			</NextButton>

			<div className="action-buttons__importer-list">
				{ ! hideImporterListLink &&
					onDontHaveSiteAddressClick &&
					createInterpolateElement(
						dontHaveSiteAddressLabel ??
							translate( 'Or <button>choose a content platform</button>' ),
						{
							button: createElement( Button, {
								borderless: true,
								'aria-disabled': isBusy,
								onClick: () => {
									if ( ! isBusy ) {
										onDontHaveSiteAddressClick( isValid ? urlValue : undefined );
									}
								},
							} ),
						}
					) }
				{ secondaryLink }
			</div>
		</form>
	);
};

export default CaptureInput;
