import { isEnabled } from '@automattic/calypso-config';
import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';
import { useState } from 'react';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import {
	AiHandoff,
	getStarterPrompt,
	usePromptCopy,
	type StarterPromptSource,
} from 'calypso/site-starters/components/starter-prompt';
import { StarterQuestions } from 'calypso/site-starters/components/starter-questions';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getBuildQuestionTitle } from 'calypso/site-starters/lib/build-questions';
import { getStarterBuildPath } from 'calypso/site-starters/paths';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import type { SiteStarterQuestion } from '@automattic/api-core';
import type { StarterAnswers } from 'calypso/site-starters/components/starter-questions';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';

import './style.scss';

const BASIC_IDS = [ 'site_name', 'site_description' ];

type MoreDetailsModalProps = {
	slug: string;
	formId?: string;
	promptSource?: StarterPromptSource;
	questions: SiteStarterQuestion[];
	answers: StarterAnswers;
	onChange: ( id: string, value: string ) => void;
	onClose: () => void;
};

/**
 * The starter's own questions, which can run long, in the same dialog as Build with AI.
 */
function MoreDetailsModal( {
	slug,
	formId,
	promptSource,
	questions,
	answers,
	onChange,
	onClose,
}: MoreDetailsModalProps ) {
	const prompt = promptSource
		? getStarterPrompt( promptSource.slug, promptSource.questions, {
				answered: promptSource.answered,
			} )
		: '';
	const { status, copyPrompt } = usePromptCopy( prompt );

	return (
		<Modal
			className="site-starter-prompt-modal site-starter-customize__modal"
			overlayClassName="site-starter-prompt-modal__overlay"
			__experimentalHideHeader
			contentLabel={ __( 'Make it yours' ) }
			onRequestClose={ onClose }
		>
			<div className="site-starter-prompt-modal__header">
				<h2>{ __( 'Make it yours' ) }</h2>
				<Button
					className="site-starter-prompt-modal__close"
					__next40pxDefaultSize
					size="compact"
					icon={ close }
					label={ __( 'Close' ) }
					onClick={ onClose }
				/>
			</div>
			<div className="site-starter-customize__layout">
				<div className="site-starter-customize__details">
					<p className="site-starter-prompt-modal__intro">
						{ __(
							'Answer any you like, and skip the rest. Whichever way you build, your site starts with these.'
						) }
					</p>
					<StarterQuestions
						questions={ questions }
						answers={ answers }
						onChange={ onChange }
						legend={ __( 'Tell us about your site' ) }
						submitted={ false }
					/>
				</div>
				<div className="site-starter-customize__ways">
					{ promptSource && (
						<section aria-labelledby="site-starter-customize-ai">
							<h3 id="site-starter-customize-ai">{ __( 'Build with AI' ) }</h3>
							<AiHandoff
								{ ...promptSource }
								prompt={ prompt }
								status={ status }
								onCopy={ copyPrompt }
								intro={ __( 'Your answers are already in the prompt.' ) }
							/>
						</section>
					) }
					<section aria-labelledby="site-starter-customize-wpcom">
						<h3 id="site-starter-customize-wpcom">{ __( 'Build on WordPress.com' ) }</h3>
						<p className="site-starter-prompt-modal__intro">
							{ __( 'We’ll set up this design with your answers.' ) }
						</p>
						{ /* Submits the page's form from outside it. */ }
						<StarterActions
							className="site-starter-customize__start"
							slug={ slug }
							formId={ formId }
						/>
					</section>
				</div>
			</div>
		</Modal>
	);
}

type StarterCustomizeProps = {
	slug: string;
	customization: StarterCustomizationState;
	promptSource?: StarterPromptSource;
};

/**
 * The visitor's own details for their copy of the starter: the site's name and description, with the
 * starter's own questions in a dialog behind "More details".
 */
export function StarterCustomize( { slug, customization, promptSource }: StarterCustomizeProps ) {
	const { formId, questions, answers, updateAnswer } = customization;
	const { locale } = useSiteStartersContext();
	const isLoggedIn = useSelector( isUserLoggedIn );
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ isMoreOpen, setIsMoreOpen ] = useState( false );

	const basics = questions.filter( ( { id } ) => BASIC_IDS.includes( id ) );
	const extras = questions.filter( ( { id } ) => ! BASIC_IDS.includes( id ) );
	// Without a name or description to lead with, the starter's questions stay on the page.
	const leading = basics.length ? basics : extras;
	// The starter's own questions are mainly for the AI prompt, which asks them either way. Behind a
	// flag until testing shows whether visitors fill them in on the page.
	const more = basics.length && isEnabled( 'site-starters/more-details' ) ? extras : [];

	const fields = (
		<>
			<StarterQuestions
				questions={ leading }
				answers={ answers }
				onChange={ updateAnswer }
				legendAction={
					more.length > 0 && (
						<Button
							className="site-starter-customize__more"
							variant="link"
							aria-haspopup="dialog"
							onClick={ () => {
								recordSiteStartersEvent( 'calypso_site_starters_customize_more' );
								setIsMoreOpen( true );
							} }
						>
							{ __( 'More details' ) }
						</Button>
					)
				}
			/>
			{ /* The dialog's fields sit outside the form, so it posts their answers from here. */ }
			{ more.map( ( question, position ) => {
				const index = leading.length + position;
				return (
					<div key={ question.id } hidden>
						<input
							type="hidden"
							name={ `answers[${ index }][title]` }
							value={ getBuildQuestionTitle( question ) }
						/>
						<input
							type="hidden"
							name={ `answers[${ index }][answer]` }
							value={ answers[ question.id ] ?? '' }
						/>
					</div>
				);
			} ) }
			{ isMoreOpen && (
				<MoreDetailsModal
					slug={ slug }
					formId={ formId }
					promptSource={ promptSource }
					questions={ questions }
					answers={ answers }
					onChange={ updateAnswer }
					onClose={ () => setIsMoreOpen( false ) }
				/>
			) }
		</>
	);

	if ( ! formId ) {
		return <div className="site-starter-customize">{ fields }</div>;
	}

	return (
		<form
			id={ formId }
			className="site-starter-customize"
			method="post"
			action={ getStarterBuildPath( 'starters', isLoggedIn ? undefined : locale ) }
			onSubmit={ () => recordSiteStartersEvent( 'calypso_site_starters_start_click' ) }
		>
			<input type="hidden" name="starter" value={ slug } />
			{ fields }
		</form>
	);
}
