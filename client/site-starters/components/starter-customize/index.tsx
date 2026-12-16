import { Button, TextControl, TextareaControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import clsx from 'clsx';
import { useState } from 'react';
import { StarterQuestions } from 'calypso/site-starters/components/starter-questions';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';

import './style.scss';

type StarterCustomizeProps = {
	customization: StarterCustomizationState;
	className?: string;
};

/**
 * The visitor's own details for their copy of the starter.
 */
export function StarterCustomize( { customization, className }: StarterCustomizeProps ) {
	const { values, update, questions, answers, updateAnswer } = customization;
	const [ isDetailsOpen, setIsDetailsOpen ] = useState( !! values.details );

	return (
		<div className={ clsx( 'site-starter-customize', className ) }>
			<TextControl
				__next40pxDefaultSize
				label={ __( 'Site title' ) }
				value={ values.siteTitle }
				onChange={ ( siteTitle ) => update( { siteTitle } ) }
			/>
			<TextControl
				__next40pxDefaultSize
				label={ __( 'Heading' ) }
				value={ values.heading }
				onChange={ ( heading ) => update( { heading } ) }
			/>

			<StarterQuestions questions={ questions } answers={ answers } onChange={ updateAnswer } />

			{ isDetailsOpen ? (
				<TextareaControl
					label={ __( 'More details' ) }
					value={ values.details }
					onChange={ ( details ) => update( { details } ) }
					rows={ 7 }
					placeholder={ __(
						'Who is the site for? What should visitors do first? Any pages you need beyond the basics? How should it feel? For example: a small bakery taking weekend pre-orders, warm and simple, with a menu page.'
					) }
				/>
			) : (
				<Button
					className="site-starter-customize__add-details"
					variant="link"
					icon={ plus }
					onClick={ () => setIsDetailsOpen( true ) }
				>
					{ __( 'Add more details' ) }
				</Button>
			) }
		</div>
	);
}
