import { isAutomatticianQuery, siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	Button,
	SelectControl,
	TextControl,
	TextareaControl,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { SiteStartersNotFound } from 'calypso/site-starters/components/not-found';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import {
	getBuildQuestions,
	getBuildQuestionTitle,
} from 'calypso/site-starters/lib/build-questions';
import { getResizedImageUrl } from 'calypso/site-starters/lib/get-resized-image-url';
import { getStarterBuildPath } from 'calypso/site-starters/paths';

import './style.scss';

const PREVIEW_IMAGE_WIDTH = 800;

type CustomQuestion = { id: number; title: string };

function BuildForm() {
	const { locale } = useSiteStartersContext();
	const { data: list, isError } = useQuery( siteStartersQuery( locale ) );
	const [ chosenSlug, setChosenSlug ] = useState( '' );
	const [ customQuestions, setCustomQuestions ] = useState< CustomQuestion[] >( [] );
	const [ nextId, setNextId ] = useState( 1 );

	const starters = list?.starters ?? [];
	const summary = starters.find( ( { slug } ) => slug === chosenSlug ) ?? starters[ 0 ];
	const { data: starter } = useQuery( {
		...siteStarterQuery( locale, summary?.slug ?? '' ),
		enabled: !! summary,
	} );

	if ( isError ) {
		return <p role="alert">The starters could not be loaded.</p>;
	}

	if ( ! summary ) {
		return <p>Loading starters…</p>;
	}

	const questions = getBuildQuestions( starter?.questions ?? [] );

	return (
		<form method="post" action={ getStarterBuildPath( 'starters-build' ) }>
			<VStack spacing={ 6 }>
				<SelectControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label="Starter"
					name="starter"
					value={ summary.slug }
					options={ starters.map( ( { slug, title } ) => ( { value: slug, label: title } ) ) }
					onChange={ setChosenSlug }
					help={ summary.excerpt }
				/>
				{ summary.image && (
					<img
						className="site-starters-build-form__image"
						src={ getResizedImageUrl( summary.image.url, PREVIEW_IMAGE_WIDTH ) ?? undefined }
						alt=""
					/>
				) }

				{ questions.map( ( question, index ) => {
					const { id, required, type } = question;
					const title = getBuildQuestionTitle( question );
					const key =
						id === 'site_name' || id === 'site_description' ? id : `${ summary.slug }-${ id }`;
					return (
						<div key={ key }>
							<input type="hidden" name={ `answers[${ index }][title]` } value={ title } />
							<AnswerField
								label={ title }
								name={ `answers[${ index }][answer]` }
								required={ required }
								multiline={ type === 'textarea' }
							/>
						</div>
					);
				} ) }

				{ customQuestions.map( ( { id, title }, index ) => {
					const name = `answers[${ questions.length + index }]`;
					return (
						<fieldset key={ id } className="site-starters-build-form__question">
							<VStack spacing={ 3 }>
								<HStack alignment="bottom">
									<TextControl
										__next40pxDefaultSize
										__nextHasNoMarginBottom
										className="site-starters-build-form__title"
										label="Question"
										name={ `${ name }[title]` }
										value={ title }
										onChange={ ( value ) =>
											setCustomQuestions( ( current ) =>
												current.map( ( row ) => ( row.id === id ? { ...row, title: value } : row ) )
											)
										}
										required
									/>
									<Button
										__next40pxDefaultSize
										variant="tertiary"
										isDestructive
										onClick={ () =>
											setCustomQuestions( ( current ) =>
												current.filter( ( row ) => row.id !== id )
											)
										}
									>
										Remove
									</Button>
								</HStack>
								<AnswerField label="Answer" name={ `${ name }[answer]` } required multiline />
							</VStack>
						</fieldset>
					);
				} ) }

				<HStack justify="flex-start">
					<Button
						__next40pxDefaultSize
						variant="secondary"
						onClick={ () => {
							setCustomQuestions( ( current ) => [ ...current, { id: nextId, title: '' } ] );
							setNextId( nextId + 1 );
						} }
					>
						Add a question
					</Button>
				</HStack>

				<AnswerField label="Prompt (optional)" name="prompt" multiline />

				<HStack justify="flex-start">
					<Button __next40pxDefaultSize variant="primary" type="submit">
						Build this site
					</Button>
				</HStack>
			</VStack>
		</form>
	);
}

function AnswerField( {
	label,
	name,
	required,
	multiline,
}: {
	label: string;
	name: string;
	required?: boolean;
	multiline?: boolean;
} ) {
	const [ value, setValue ] = useState( '' );
	const props = {
		__nextHasNoMarginBottom: true as const,
		label,
		name,
		required,
		value,
		onChange: setValue,
	};

	return multiline ? (
		<TextareaControl { ...props } />
	) : (
		<TextControl __next40pxDefaultSize { ...props } />
	);
}

/**
 * A temporary page for Automatticians that builds a site from any starter. Not translated.
 */
export function StarterBuildForm() {
	const { data: isAutomattician = false, isPending } = useQuery( isAutomatticianQuery() );

	if ( isPending ) {
		return null;
	}

	if ( ! isAutomattician ) {
		return <SiteStartersNotFound />;
	}

	return (
		<div className="site-starters-build-form">
			<DocumentHead title="Build from a starter" />
			<h1 className="site-starters-build-form__heading">Build from a starter</h1>
			<p>
				For Automatticians only. This makes a new preview site, rewrites the starter from your
				answers, and deletes the site after a week without edits.
			</p>
			<BuildForm />
		</div>
	);
}
