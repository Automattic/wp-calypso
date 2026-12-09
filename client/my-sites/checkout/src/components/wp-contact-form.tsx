import { FormStatus, useFormStatus, useIsStepActive } from '@automattic/composite-checkout';
import { css } from '@emotion/react';
import styled from '@emotion/styled';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import { usePrefillCheckoutContactForm } from '../hooks/use-prefill-checkout-contact-form';
import { useContactDetails } from '../lib/checkout-stores';
import ContactDetailsContainer from './contact-details-container';
import type { CountryListItem, ContactDetailsType } from '@automattic/wpcom-checkout';

interface BillingFormFieldsProps {
	isLoading: boolean;
}

const BillingFormFields = styled.div< BillingFormFieldsProps >`
	margin-bottom: 16px;

	& input,
	input[type='text'].form-text-input,
	input[type='textarea'].form-textarea-input,
	input[type='url'].form-text-input,
	input[type='password'].form-text-input,
	input[type='email'].form-text-input,
	input[type='tel'].form-text-input,
	input[type='number'].form-text-input,
	input[type='search'].form-text-input,
	.form-select,
	.form-fieldset.contact-details-form-fields select {
		border-radius: 2px;
		color: ${ ( props ) => props.theme.colors.textColorDark };
	}

	/* Align focus indicator with the VAT field — single solid outline,
	   instead of the default form-field border-color change + halo. */
	& input:focus:not( .is-valid ):not( .is-error ),
	& .form-select:focus,
	& select:focus {
		border-color: var( --color-neutral-10 );
		box-shadow: none;
		outline: 2px solid var( --studio-wordpress-blue-30 );
	}

	& .form-input-validation {
		padding: 6px 6px 11px 0;
	}

	& .form-input-validation .gridicon,
	& .form-input-validation svg {
		float: none;
		margin-left: 0;
		margin-right: 2px;
		width: 18px;
		vertical-align: text-top;
		height: 18px;

		.rtl & {
			margin-left: 2px;
			margin-right: 0;
		}
	}

	${ ( props ) =>
		props.isLoading &&
		css`
			&,
			& + button {
				display: none;
			}
		` }
`;

const LoadingText = styled.p`
	font-size: 14px;
	color: ${ ( props ) => props.theme.colors.textColor };
`;

export default function WPContactForm( {
	countriesList,
	shouldShowContactDetailsValidationErrors,
	contactDetailsType,
	isLoggedOutCart,
	setShouldShowContactDetailsValidationErrors,
	setIsPrefillPending,
	stayEditableWhileCartUpdates = false,
}: {
	countriesList: CountryListItem[];
	shouldShowContactDetailsValidationErrors: boolean;
	contactDetailsType: Exclude< ContactDetailsType, 'none' >;
	isLoggedOutCart: boolean;
	setShouldShowContactDetailsValidationErrors: ( allowed: boolean ) => void;
	setIsPrefillPending?: ( isPending: boolean ) => void;
	/**
	 * Keep the fields editable while the cart updates (VALIDATING). The details
	 * only reach the cart when the step completes, and Pay already waits for
	 * READY, so only loading and submitting need to lock them.
	 */
	stayEditableWhileCartUpdates?: boolean;
} ) {
	const translate = useTranslate();
	const contactInfo = useContactDetails();
	const { formStatus } = useFormStatus();
	const isStepActive = useIsStepActive();
	const isBusy = stayEditableWhileCartUpdates
		? formStatus === FormStatus.LOADING || formStatus === FormStatus.SUBMITTING
		: formStatus !== FormStatus.READY;
	const isDisabled = ! isStepActive || isBusy;

	const hasCompleted = usePrefillCheckoutContactForm( {
		setShouldShowContactDetailsValidationErrors,
		isLoggedOut: isLoggedOutCart,
	} );

	useEffect( () => {
		setIsPrefillPending?.( ! hasCompleted );
	}, [ hasCompleted, setIsPrefillPending ] );
	useEffect( () => () => setIsPrefillPending?.( false ), [ setIsPrefillPending ] );

	return (
		<>
			{ ! hasCompleted && (
				<LoadingText>{ translate( 'Retrieving contact details…' ) }</LoadingText>
			) }
			<BillingFormFields isLoading={ ! hasCompleted }>
				<ContactDetailsContainer
					contactDetailsType={ contactDetailsType }
					contactInfo={ contactInfo }
					countriesList={ countriesList }
					shouldShowContactDetailsValidationErrors={ shouldShowContactDetailsValidationErrors }
					isDisabled={ isDisabled }
					isLoggedOutCart={ isLoggedOutCart }
				/>
			</BillingFormFields>
		</>
	);
}
