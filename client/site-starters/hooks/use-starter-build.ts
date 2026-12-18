import { __ } from '@wordpress/i18n';
import { useEffect, useState } from 'react';
import { getBuildWowApiOverride } from 'calypso/landing/stepper/declarative-flow/internals/steps-repository/site-generation/poller';
import { requestStarterBuild } from 'calypso/landing/stepper/utils/build-wow';
import { getBuildQuestionTitle } from 'calypso/site-starters/lib/build-questions';
import type { SiteStarterQuestion } from '@automattic/api-core';
import type { StarterAnswers } from 'calypso/site-starters/components/starter-questions';

const COPY_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_RETRY_AFTER_SECONDS = 5;

/**
 * In development, a build from the replay server to follow instead of starting a real one:
 * `?build_wow_api=http://calypso.localhost:4001/api/calypso&siteId=replay-…`.
 */
export function getReplaySiteId(): string | null {
	if ( typeof window === 'undefined' || ! getBuildWowApiOverride() ) {
		return null;
	}
	return new URLSearchParams( window.location.search ).get( 'siteId' );
}

/**
 * Copies the starter to a new site and queues the build from the visitor's answers, the same
 * request the setup flow makes. Gives the new site's ID once the build is queued.
 */
export function useStarterBuild( {
	slug,
	questions,
	answers,
	isStarted,
}: {
	slug: string;
	questions: SiteStarterQuestion[];
	answers: StarterAnswers;
	isStarted: boolean;
} ) {
	const [ siteId, setSiteId ] = useState< string | null >( null );
	const [ error, setError ] = useState< string | null >( null );

	useEffect( () => {
		if ( ! isStarted ) {
			return;
		}
		const replaySiteId = getReplaySiteId();
		if ( replaySiteId ) {
			setSiteId( replaySiteId );
			return;
		}

		let isCancelled = false;
		const deadline = Date.now() + COPY_TIMEOUT_MS;
		const starterAnswers = questions
			.map( ( question ) => ( {
				title: getBuildQuestionTitle( question ),
				answer: ( answers[ question.id ] ?? '' ).trim(),
			} ) )
			.filter( ( { answer } ) => answer );

		const run = async () => {
			let copyId: number | null = null;
			try {
				while ( ! isCancelled ) {
					const response = await requestStarterBuild( {
						starter: slug,
						answers: starterAnswers,
						prompt: '',
						siteId: copyId,
					} );
					copyId = response.blog_id;
					if ( response.state === 'building' ) {
						if ( ! isCancelled ) {
							setSiteId( String( response.blog_id ) );
						}
						return;
					}
					if ( Date.now() > deadline ) {
						throw new Error( 'Copying the starter timed out' );
					}
					const delay = ( response.retry_after_seconds ?? DEFAULT_RETRY_AFTER_SECONDS ) * 1000;
					await new Promise( ( resolve ) => setTimeout( resolve, delay ) );
				}
			} catch ( caught ) {
				if ( ! isCancelled ) {
					// The server's own message is for developers (such as the list of every starter it can
					// build), so the visitor sees a short one and the console keeps the real one.
					// eslint-disable-next-line no-console
					console.error( 'Starter build failed to start', caught );
					setError( __( 'Something went wrong starting your site. Try again in a moment.' ) );
				}
			}
		};
		run();

		return () => {
			isCancelled = true;
		};
		// The build starts once, when the visitor asks for it.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ isStarted ] );

	return { siteId, error };
}
