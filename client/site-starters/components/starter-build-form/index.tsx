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
import { getResizedImageUrl } from 'calypso/site-starters/lib/get-resized-image-url';
import type { SiteStarter } from '@automattic/api-core';

import './style.scss';

const BUILD_URL = '/setup/ai-site-builder-spec/site-spec?ref=starters-build';
const PREVIEW_IMAGE_WIDTH = 800;

type StarterWithQuestions = SiteStarter & {
	questions?: { id: string; label: string; required: boolean }[];
};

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

	const questions = ( starter as StarterWithQuestions | undefined )?.questions ?? [];

	return (
		<form method="post" action={ BUILD_URL }>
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

				<input type="hidden" name="answers[0][title]" value="Site name" />
				<AnswerField label="Site name" name="answers[0][answer]" required />

				{ questions.map( ( { id, label, required }, index ) => (
					<div key={ `${ summary.slug }-${ id }` }>
						<input type="hidden" name={ `answers[${ index + 1 }][title]` } value={ label } />
						<AnswerField
							label={ label }
							name={ `answers[${ index + 1 }][answer]` }
							required={ required }
						/>
					</div>
				) ) }

				{ customQuestions.map( ( { id, title }, index ) => {
					const name = `answers[${ questions.length + index + 1 }]`;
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
