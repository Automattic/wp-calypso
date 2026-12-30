import { FormStatus, useFormStatus, useIsStepActive } from '@automattic/composite-checkout';
import { formatNumber } from '@automattic/number-formatters';
import { Field } from '@automattic/wpcom-checkout';
import styled from '@emotion/styled';
import { useTranslate } from 'i18n-calypso';
import { useEffect } from 'react';
import { useCheckoutUser } from '../hooks/use-checkout-host';
import {
	updateWpcomGiftDetails,
	useWpcomGiftDetails,
	wpcomGiftDetailsStore,
	type WpcomGiftDetails,
} from '../lib/checkout-stores';
import {
	WPCOM_GIFT_MESSAGE_MAX_LENGTH,
	getWpcomGiftDetailsErrors,
} from '../lib/wpcom-gift-details';
import { Label, LabelText } from '../payment-methods/credit-card/form-layout-components';
import { SummaryDetails, SummaryLine } from './summary-details';

const GiftDetailsIntro = styled.p`
	color: ${ ( props ) => props.theme.colors.textColor };
	font-size: 14px;
	margin: 0 0 24px;
`;

const GiftDetailsSection = styled.fieldset`
	border: 0;
	margin: 0 0 24px;
	padding: 0;
`;

const GiftDetailsSectionTitle = styled.legend`
	color: ${ ( props ) => props.theme.colors.textColorLight };
	font-size: 12px;
	font-weight: ${ ( props ) => props.theme.weights.bold };
	letter-spacing: 0.5px;
	text-transform: uppercase;
	margin-bottom: 12px;
	padding: 0;
`;

const GiftDetailsRow = styled.div`
	display: grid;
	grid-template-columns: 1fr;
	gap: 16px;

	@media ( ${ ( props ) => props.theme.breakpoints.bigPhoneUp } ) {
		grid-template-columns: 1fr 1fr;
	}

	& + & {
		margin-block-start: 16px;
	}
`;

const GiftMessageSection = styled.div`
	margin-bottom: 16px;
`;

const GiftMessageOptional = styled.span`
	color: ${ ( props ) => props.theme.colors.textColorLight };
	font-weight: ${ ( props ) => props.theme.weights.normal };
`;

const GiftMessageTextarea = styled.textarea< { isError: boolean } >`
	display: block;
	box-sizing: border-box;
	width: 100%;
	min-height: 96px;
	border: 1px solid
		${ ( props ) => ( props.isError ? props.theme.colors.error : props.theme.colors.borderColor ) };
	border-radius: 3px;
	font-size: 14px;
	line-height: 1.5;
	padding: 7px 14px;
	resize: vertical;

	:disabled {
		background: ${ ( props ) => props.theme.colors.disabledField };
		color: var( --studio-gray-20 );
	}
`;

const GiftMessageDescription = styled.p< { isError: boolean } >`
	margin: 8px 0 0;
	color: ${ ( props ) =>
		props.isError ? props.theme.colors.error : props.theme.colors.textColorLight };
	font-size: 14px;
`;

const GiftMessageCounter = styled.span`
	display: block;
	margin-block-start: 4px;
	text-align: end;
	color: ${ ( props ) => props.theme.colors.textColorLight };
	font-size: 12px;
`;

export function WpcomGiftDetailsForm( { shouldShowErrors }: { shouldShowErrors: boolean } ) {
	const translate = useTranslate();
	const user = useCheckoutUser();
	const details = useWpcomGiftDetails();
	const { formStatus } = useFormStatus();
	const isStepActive = useIsStepActive();
	const isDisabled = ! isStepActive || formStatus !== FormStatus.READY;
	const errors = shouldShowErrors ? getWpcomGiftDetailsErrors( details, translate ) : {};
	const charactersLeft = WPCOM_GIFT_MESSAGE_MAX_LENGTH - details.message.length;

	useEffect( () => {
		const { buyerName, buyerEmail } = wpcomGiftDetailsStore.get();
		if ( user && ! buyerName && ! buyerEmail ) {
			updateWpcomGiftDetails( {
				buyerName: user.display_name ?? '',
				buyerEmail: user.email ?? '',
			} );
		}
	}, [ user ] );

	const renderField = (
		name: Exclude< keyof WpcomGiftDetails, 'message' >,
		label: string,
		autoComplete = 'off'
	) => (
		<Field
			id={ `gift-${ name }` }
			type={ name.includes( 'Email' ) ? 'email' : 'text' }
			label={ label }
			value={ details[ name ] }
			onChange={ ( value ) => updateWpcomGiftDetails( { [ name ]: value } ) }
			autoComplete={ autoComplete }
			disabled={ isDisabled }
			isError={ Boolean( errors[ name ] ) }
			errorMessage={ errors[ name ] }
		/>
	);

	return (
		<>
			<GiftDetailsIntro>
				{ translate( 'Tell us who the gift is for. We email it to them right after you pay.' ) }
			</GiftDetailsIntro>
			<GiftDetailsSection>
				<GiftDetailsSectionTitle>{ translate( 'From you' ) }</GiftDetailsSectionTitle>
				<GiftDetailsRow>
					{ renderField( 'buyerName', String( translate( 'Your name' ) ), 'name' ) }
					{ renderField( 'buyerEmail', String( translate( 'Your email' ) ), 'email' ) }
				</GiftDetailsRow>
			</GiftDetailsSection>
			<GiftDetailsSection>
				<GiftDetailsSectionTitle>{ translate( 'To them' ) }</GiftDetailsSectionTitle>
				<GiftDetailsRow>
					{ renderField( 'recipientName', String( translate( 'Their name' ) ) ) }
				</GiftDetailsRow>
				<GiftDetailsRow>
					{ renderField( 'recipientEmail', String( translate( 'Their email' ) ) ) }
					{ renderField(
						'recipientEmailConfirmation',
						String( translate( 'Confirm their email' ) )
					) }
				</GiftDetailsRow>
			</GiftDetailsSection>
			<GiftMessageSection>
				<Label htmlFor="gift-message">
					<LabelText>
						{ translate( 'Personal message {{optional}}(optional){{/optional}}', {
							components: { optional: <GiftMessageOptional /> },
						} ) }
					</LabelText>
				</Label>
				<GiftMessageTextarea
					id="gift-message"
					value={ details.message }
					maxLength={ WPCOM_GIFT_MESSAGE_MAX_LENGTH }
					disabled={ isDisabled }
					isError={ Boolean( errors.message ) }
					aria-describedby="gift-message-description"
					onChange={ ( event ) => updateWpcomGiftDetails( { message: event.target.value } ) }
				/>
				<GiftMessageCounter>
					{ translate( '%(charactersLeft)s character left', '%(charactersLeft)s characters left', {
						count: charactersLeft,
						args: { charactersLeft: formatNumber( charactersLeft ) },
					} ) }
				</GiftMessageCounter>
				<GiftMessageDescription id="gift-message-description" isError={ Boolean( errors.message ) }>
					{ errors.message ??
						translate( 'Your message opens the gift email. They see it before anything else.' ) }
				</GiftMessageDescription>
			</GiftMessageSection>
		</>
	);
}

export function WpcomGiftDetailsSummary() {
	const translate = useTranslate();
	const { buyerName, buyerEmail, recipientName, recipientEmail } = useWpcomGiftDetails();

	return (
		<SummaryDetails>
			<SummaryLine>
				{ translate( 'From: %(name)s (%(email)s)', {
					args: { name: buyerName.trim(), email: buyerEmail.trim() },
				} ) }
			</SummaryLine>
			<SummaryLine>
				{ translate( 'To: %(name)s (%(email)s)', {
					args: { name: recipientName.trim(), email: recipientEmail.trim() },
				} ) }
			</SummaryLine>
		</SummaryDetails>
	);
}
