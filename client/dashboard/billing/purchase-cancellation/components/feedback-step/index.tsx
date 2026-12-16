import { RadioControl, TextareaControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Notice } from '../../../../components/notice';
import { getCancellationReasons } from '../../utils/cancellation-reasons';
import { toSelectOption } from '../../utils/to-select-options';
import type { CancelIntent } from '../../../../utils/purchase';
import type { PlanProduct, Purchase } from '@automattic/api-core';

type ChangeCallback = ( value: string ) => void;
type DetailsChangeCallback = ( value: string, details?: string ) => void;

type CancellationReasonProps = {
	purchase: Purchase;
	reasonCodes: string[];
	onChange: ChangeCallback;
	plans: PlanProduct[];
	onDetailsChange: DetailsChangeCallback;
	intent?: CancelIntent;
};

function CancellationReason( {
	purchase,
	reasonCodes,
	onChange,
	plans,
	intent,
	...props
}: CancellationReasonProps ) {
	const [ value, setValue ] = useState( '' );
	const [ details, setDetails ] = useState( '' );
	const [ feedbackValue, setFeedbackValue ] = useState( '' );
	const reasons = getCancellationReasons( reasonCodes );
	const selectedReason = reasons.find( ( reason ) => reason.value === value );
	const selectedSubOption = selectedReason?.selectOptions?.find(
		( option ) => option.value === details
	);

	const onDetailsChange = ( val: string ) => {
		setDetails( val );
		setFeedbackValue( '' );
		props.onDetailsChange( val );
	};

	const onTextAreaChange = ( val: string ) => {
		setFeedbackValue( val );
		props.onDetailsChange( val, details );
	};

	const renderHelpMessage = () => {
		if ( ! selectedReason || ! selectedReason?.helpMessage ) {
			return null;
		}

		return (
			<p>
				<Notice variant="warning">
					<span>{ selectedReason.helpMessage }</span>
				</Notice>
			</p>
		);
	};

	const getReasonLabel = () => {
		if ( intent === 'remove' ) {
			return __( 'Why would you like to remove?' );
		}
		if ( intent === 'auto-renew' ) {
			return __( 'Why would you like to turn off auto-renew?' );
		}
		return __( 'Why would you like to cancel?' );
	};

	return (
		<Stack direction="column" gap="xl">
			<RadioControl
				label={ getReasonLabel() }
				selected={ value }
				options={ reasons.map( toSelectOption ) }
				onChange={ ( val ) => {
					onDetailsChange( '' );
					setValue( val );
					onChange( val );
				} }
			/>

			{ renderHelpMessage() }

			{ selectedReason?.textPlaceholder && (
				<TextareaControl
					label={ __( 'Can you please specify?' ) }
					placeholder={ String( selectedReason.textPlaceholder ) }
					value={ details }
					onChange={ onDetailsChange }
				/>
			) }
			{ ! selectedReason?.textPlaceholder && selectedReason?.selectOptions && (
				<RadioControl
					label={ __( 'Why is that?' ) }
					selected={ details }
					options={ selectedReason.selectOptions.map( toSelectOption ) }
					onChange={ onDetailsChange }
				/>
			) }
			{ selectedSubOption?.textPlaceholder && (
				<TextareaControl
					label={ __( 'Can you please specify?' ) }
					placeholder={ String( selectedSubOption.textPlaceholder ) }
					value={ feedbackValue }
					onChange={ onTextAreaChange }
				/>
			) }
		</Stack>
	);
}

function ImportQuestion( { onChange }: { onChange?: ChangeCallback } ) {
	const [ value, setValue ] = useState( '' );
	const answers = [
		{
			value: 'happy',
			label: __( 'I was happy.' ),
		},
		{
			value: 'look',
			label: __(
				'Most of my content was imported, but it was too hard to get things looking right.'
			),
		},
		{
			value: 'content',
			label: __( 'Not enough of my content was imported.' ),
		},
		{
			value: 'functionality',
			label: __( "I didn't have the functionality I have on my existing site." ),
		},
	];
	const options = answers.map( ( answer ) => ( { ...answer, disabled: ! answer.value } ) );

	return (
		<div className="cancel-purchase-form__feedback-question">
			<RadioControl
				label={ __( 'You imported from another site. How did the import go?' ) }
				selected={ value }
				options={ options }
				onChange={ ( value ) => {
					setValue( value );
					onChange?.( value );
				} }
			/>
		</div>
	);
}

// Must stay in sync with the survey step routing in cancel-purchase/index.tsx.
export function shouldShowCancellationReason( purchase: Purchase ): boolean {
	return (
		purchase.is_plan || purchase.is_google_workspace_product || purchase.is_domain_registration
	);
}

type FeedbackStepProps = {
	purchase: Purchase;
	plans: PlanProduct[];
	isImport: boolean;
	cancellationReasonCodes: string[];
	onChangeCancellationReason: ChangeCallback;
	onChangeCancellationReasonDetails: ChangeCallback;
	onChangeImportFeedback: ChangeCallback;
	intent?: CancelIntent;
};

export default function FeedbackStep( {
	purchase,
	plans,
	isImport,
	intent,
	cancellationReasonCodes,
	onChangeCancellationReason,
	onChangeCancellationReasonDetails,
	onChangeImportFeedback,
}: FeedbackStepProps ) {
	const showCancellationReason = shouldShowCancellationReason( purchase );

	return (
		<Stack direction="column" gap="xl">
			{ showCancellationReason && (
				<CancellationReason
					plans={ plans }
					purchase={ purchase }
					reasonCodes={ cancellationReasonCodes ?? [] }
					onChange={ onChangeCancellationReason }
					onDetailsChange={ onChangeCancellationReasonDetails }
					intent={ intent }
				/>
			) }
			{ showCancellationReason && isImport && (
				<ImportQuestion onChange={ onChangeImportFeedback } />
			) }
		</Stack>
	);
}
