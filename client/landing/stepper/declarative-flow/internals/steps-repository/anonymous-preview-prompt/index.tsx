import {
	anonymousPreviewAgentPromptQuery,
	previewSiteAnonCreateMutation,
} from '@automattic/api-queries';
import { Step } from '@automattic/onboarding';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
	Button,
	Card,
	CardBody,
	Notice,
	TextareaControl,
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useCopyToClipboard } from '@wordpress/compose';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { memo, useMemo, useState, type FormEvent } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import {
	PREVIEW_LIFETIME_DAYS,
	getAnonymousPreviewErrorReason,
	toAnonymousPreview,
} from 'calypso/landing/stepper/utils/anonymous-preview';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import type { Step as StepType } from '../../types';
import type {
	AnonymousPreview,
	AnonymousPreviewError,
} from 'calypso/landing/stepper/utils/anonymous-preview';

import './style.scss';

export type AnonymousPreviewPromptSubmits = { preview: AnonymousPreview; prompt: string };

/** Longest prompt the box takes; the server keeps it on the preview and titles the site from it. */
const MAX_PROMPT_LENGTH = 2000;

function useStarters() {
	const { __ } = useI18n();
	return useMemo(
		() => [
			{
				label: __( 'Portfolio' ),
				prompt: __(
					'A portfolio to show my work, with a page about me and a way to get in touch.'
				),
			},
			{
				label: __( 'Restaurant' ),
				prompt: __(
					'A website for my restaurant. Show our menu, opening hours and where to find us.'
				),
			},
			{
				label: __( 'Online store' ),
				prompt: __( 'An online store for my handmade products, with a page for each product.' ),
			},
			{
				label: __( 'Blog' ),
				prompt: __( 'A blog where I write about travel, with my latest posts on the home page.' ),
			},
		],
		[ __ ]
	);
}

const CopyAgentPrompt = memo( function CopyAgentPrompt() {
	const { __ } = useI18n();
	const { data } = useQuery( anonymousPreviewAgentPromptQuery() );
	const agentPrompt = data?.prompt?.trim();
	const [ hasCopied, setHasCopied ] = useState( false );
	const copyRef = useCopyToClipboard( agentPrompt ?? '', () => {
		setHasCopied( true );
		recordTracksEvent( 'calypso_anonymous_preview_agent_prompt_copied' );
	} );

	// The prompt only works once the anonymous MCP endpoint it names is live.
	if ( ! agentPrompt ) {
		return null;
	}

	return (
		<Card className="anonymous-preview-prompt__agent">
			<CardBody>
				<HStack wrap justify="space-between" spacing={ 4 }>
					<VStack spacing={ 1 } className="anonymous-preview-prompt__agent-text">
						<Text weight={ 600 }>{ __( 'Rather use your own AI assistant?' ) }</Text>
						<Text variant="muted">
							{ __(
								'Copy this prompt into Claude or ChatGPT. It builds the same preview, no account needed.'
							) }
						</Text>
					</VStack>
					<Button __next40pxDefaultSize variant="secondary" ref={ copyRef }>
						{ hasCopied ? __( 'Copied' ) : __( 'Copy prompt' ) }
					</Button>
				</HStack>
			</CardBody>
		</Card>
	);
} );

function ErrorNotice( { reason }: { reason: AnonymousPreviewError } ) {
	const { __ } = useI18n();
	const messages: Record< AnonymousPreviewError, string > = {
		rate_limited: __( 'You’ve made a lot of previews from here today. Please try again later.' ),
		unavailable: __( 'Previews without an account aren’t available right now.' ),
		failed: __( 'We couldn’t build your preview. Please try again.' ),
	};
	return (
		<Notice status="error" isDismissible={ false }>
			{ messages[ reason ] }
		</Notice>
	);
}

/**
 * Screen 1 of the anonymous preview flow: a prompt box that makes a blank preview site, no account
 * needed. The site is titled from the prompt, which the server also keeps for a later AI build.
 */
const AnonymousPreviewPromptStep: StepType< {
	submits: AnonymousPreviewPromptSubmits;
} > = function AnonymousPreviewPromptStep( { navigation } ) {
	const { __, _n } = useI18n();
	const starters = useStarters();
	const [ prompt, setPrompt ] = useState( '' );
	const [ error, setError ] = useState< AnonymousPreviewError | null >( null );
	const create = useMutation( previewSiteAnonCreateMutation() );
	// Stays busy after a success too, while the flow moves on to the preview.
	const isBuilding = create.isPending || create.isSuccess;

	const trimmed = prompt.trim();

	const fail = ( reason: AnonymousPreviewError ) => {
		recordTracksEvent( 'calypso_anonymous_preview_create_error', { reason } );
		setError( reason );
		create.reset();
	};

	const build = ( event: FormEvent ) => {
		event.preventDefault();
		if ( ! trimmed || isBuilding ) {
			return;
		}
		setError( null );
		recordTracksEvent( 'calypso_anonymous_preview_build_click', {
			prompt_length: trimmed.length,
		} );
		create.mutate( trimmed, {
			onSuccess: ( site ) => {
				const preview = toAnonymousPreview( site );
				if ( ! preview ) {
					fail( 'failed' );
					return;
				}
				recordTracksEvent( 'calypso_anonymous_preview_created', {
					blog_id: preview.blogId,
					status: preview.status,
				} );
				navigation.submit?.( { preview, prompt: trimmed } );
			},
			onError: ( caught ) => fail( getAnonymousPreviewErrorReason( caught ) ),
		} );
	};

	return (
		<>
			<DocumentHead title={ __( 'Describe your site' ) } />
			<Step.CenteredColumnLayout
				columnWidth={ 8 }
				className="anonymous-preview-prompt"
				topBar={ <Step.TopBar /> }
				heading={
					<Step.Heading
						text={ __( 'Describe your site. See it built.' ) }
						subText={ __( 'No account needed to try it. Keep the site only if you like it.' ) }
					/>
				}
			>
				<VStack spacing={ 6 }>
					<form onSubmit={ build }>
						<Card className="anonymous-preview-prompt__box">
							<CardBody>
								<VStack spacing={ 4 }>
									<TextareaControl
										__nextHasNoMarginBottom
										label={ __( 'What is your site about?' ) }
										value={ prompt }
										onChange={ setPrompt }
										maxLength={ MAX_PROMPT_LENGTH }
										rows={ 4 }
										disabled={ isBuilding }
									/>
									<HStack wrap justify="space-between" spacing={ 3 }>
										<HStack wrap justify="flex-start" spacing={ 2 } expanded={ false }>
											{ starters.map( ( starter ) => (
												<Button
													key={ starter.label }
													__next40pxDefaultSize
													size="compact"
													variant="secondary"
													disabled={ isBuilding }
													onClick={ () => setPrompt( starter.prompt ) }
												>
													{ starter.label }
												</Button>
											) ) }
										</HStack>
										<Step.PrimaryButton
											type="submit"
											isBusy={ isBuilding }
											disabled={ ! trimmed || isBuilding }
										>
											{ isBuilding ? __( 'Building your site…' ) : __( 'Build my site' ) }
										</Step.PrimaryButton>
									</HStack>
								</VStack>
							</CardBody>
						</Card>
					</form>
					{ error && <ErrorNotice reason={ error } /> }
					<CopyAgentPrompt />
					<Text variant="muted" align="center">
						{ sprintf(
							/* translators: %d: a number of days. */
							_n(
								'Your preview stays up for %d day. Nothing is published until you choose a plan.',
								'Your preview stays up for %d days. Nothing is published until you choose a plan.',
								PREVIEW_LIFETIME_DAYS
							),
							PREVIEW_LIFETIME_DAYS
						) }
					</Text>
				</VStack>
			</Step.CenteredColumnLayout>
		</>
	);
};

export default AnonymousPreviewPromptStep;
