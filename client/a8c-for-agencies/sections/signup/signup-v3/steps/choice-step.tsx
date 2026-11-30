/**
 * Step 3 of signup-v3: one multi-select question as a list, ending with an
 * "Other" option that expands into a text field.
 */
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import Form from 'calypso/a8c-for-agencies/components/form';
import FormFooter from 'calypso/a8c-for-agencies/components/form/footer';
import ChoiceCards from '../components/choice-cards';
import type { ChoiceOption } from '../lib/options';
import type { MutableRefObject, ReactNode } from 'react';

export type ChoiceStepAnswer = {
	value: string[];
	otherText: string;
};

type Props = {
	title: string;
	description: string;
	options: ChoiceOption[];
	initialValue: string[];
	initialOtherText: string;
	otherPlaceholder?: string;
	ctaLabel: string;
	// Small text shown above the buttons.
	footerNote?: string;
	// Shown above the footer note (the internal flags on the last step).
	beforeFooter?: ReactNode;
	// Selected options keep click order and show their rank.
	ranked?: boolean;
	// Blocks Continue until at least one option is selected.
	required?: boolean;
	onContinue: ( answer: ChoiceStepAnswer ) => void;
	// While the answers are being submitted.
	isBusy?: boolean;
	// Filled in with this step's current answer, so going back to an earlier
	// step (from the step header) keeps it.
	draftRef: MutableRefObject< ( () => ChoiceStepAnswer ) | null >;
};

export default function ChoiceStep( {
	title,
	description,
	options,
	initialValue,
	initialOtherText,
	otherPlaceholder,
	ctaLabel,
	footerNote,
	beforeFooter,
	ranked,
	required = false,
	onContinue,
	isBusy = false,
	draftRef,
}: Props ) {
	const translate = useTranslate();
	const [ value, setValue ] = useState< string[] >( initialValue );
	const [ otherText, setOtherText ] = useState( initialOtherText );
	const [ showRequiredError, setShowRequiredError ] = useState( false );

	const answer = (): ChoiceStepAnswer => ( {
		value,
		// Only keep the free text while "Other" is selected.
		otherText: value.includes( 'other' ) ? otherText : '',
	} );
	draftRef.current = answer;

	const handleContinue = () => {
		if ( required && value.length === 0 ) {
			setShowRequiredError( true );
			return;
		}
		onContinue( answer() );
	};

	return (
		<Form className="a4a-signup-v3-step" title={ title } description={ description }>
			<ChoiceCards
				label={ title }
				options={ options }
				value={ value }
				onChange={ ( next ) => {
					setValue( next );
					setShowRequiredError( false );
				} }
				otherText={ otherText }
				onOtherTextChange={ setOtherText }
				otherPlaceholder={ otherPlaceholder }
				ranked={ ranked }
			/>

			{ showRequiredError && (
				<p className="a4a-form__error a4a-signup-v3-step-error" role="alert">
					{ translate( 'Select at least one goal to continue.' ) }
				</p>
			) }

			{ beforeFooter }

			{ footerNote && <p className="a4a-signup-v3-step-note">{ footerNote }</p> }

			<FormFooter>
				<div className="a4a-signup-v3-step-actions">
					<Button
						__next40pxDefaultSize
						variant="primary"
						onClick={ handleContinue }
						// Busy but never disabled, as in signup-v2: a failed submit only shows
						// a notice, so clicking again has to retry.
						isBusy={ isBusy }
					>
						{ ctaLabel }
					</Button>
				</div>
			</FormFooter>
		</Form>
	);
}
